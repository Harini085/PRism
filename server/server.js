import "dotenv/config";
import express from "express";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import {timingSafeEqual,createHash} from "node:crypto";
import {pathToFileURL} from "node:url";
import {fetchPR, fetchBranch, listBranches, ApiError} from "./services/githubService.js";
import {demoPR} from "./services/demo.js";
import {analyzeFiles} from "./services/analyzerService.js";
import {createSessionManager} from "./services/session.js";
import {initializeStore, storageMode, saveReport, listReports, getReport, deleteReport} from "./services/store.js";

import {createMongoRateStoreFactory} from "./services/rateStore.js";
import {accounts as defaultAccounts} from "./services/accounts.js";

const defaultStore = {saveReport, listReports, getReport, deleteReport};
function validateId(id) {
  if (!/^[a-f0-9]{24}$/i.test(id)) throw new ApiError(400, "Invalid analysis ID.");
}

export function createApp({
  appKey = process.env.APP_ACCESS_KEY || "",
  production = process.env.NODE_ENV === "production",
  sessionSecret = process.env.SESSION_SECRET,
  ttlHours = process.env.SESSION_TTL_HOURS || 24,
  store = defaultStore, accounts = defaultAccounts, rateStoreFactory,
  analyze = analyzeFiles, fetchPull = fetchPR, fetchSnapshot = fetchBranch, branches = listBranches
} = {}) {
  if (production && (!appKey || appKey.length < 32)) {
    throw new Error("Production requires a random APP_ACCESS_KEY of at least 32 characters.");
  }
  if (production && sessionSecret === appKey) throw new Error("SESSION_SECRET must differ from APP_ACCESS_KEY.");
  const sessions = createSessionManager({secret: sessionSecret, production, ttlHours});
  const app = express();
  app.disable("x-powered-by");
  // Same-origin clients use the Vercel/Vite proxy; no browser CORS exception is required.
  app.use(helmet());
  app.use("/api", (_, res, next) => {
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    next();
  });
  app.get("/api/health", (_, res) => res.json({status: "ok", storage: storageMode}));
  app.use("/api", (req, res, next) => {
    if (!appKey) return next();
    const a = Buffer.from(appKey), b = Buffer.from(req.get("X-App-Key") || "");
    if (a.length !== b.length || !timingSafeEqual(a, b)) {
      return res.status(401).json({error: "Backend access is not configured correctly."});
    }
    next();
  });
  app.use(express.json({limit: "12kb"}));

  const limited = (limit, keyGenerator, message, windowMs = 60000) => rateLimit({
    limit, windowMs, keyGenerator, standardHeaders: "draft-7", legacyHeaders: false,
    message: {error: message},
    ...(rateStoreFactory ? {store: rateStoreFactory(message)} : {})
  });
  const globalSessionLimit = limited(100, () => "session-global", "Too many new sessions. Try again shortly.");
  const ownerKey = req => req.session.accountId || req.session.id;
  const sessionLimit = limited(60, ownerKey, "Too many requests. Try again in a minute.");
  const branchesLimit = limited(40, () => "branch-global", "Branch lookup is busy. Try again in a minute.");
  const analysisGlobal = limited(15, () => "analysis-global", "Analysis capacity reached. Try again shortly.");
  const analysisSession = limited(5, ownerKey, "Too many analyses. Try again in a minute.");
  // Also bound sustained free-tier usage and concurrency. Counters are per running instance.
  const analysisDaily = limited(100, () => "analysis-day", "Daily analysis capacity reached. Please try again later.", 86400000);
  const branchDaily = limited(250, () => "branch-day", "Daily branch lookup capacity reached. Please try again later.", 86400000);
  const active = new Set();

  async function identify(req) {
    const session = sessions.read(req.headers.cookie);
    if (!session) return null;
    if (session.kind !== "account") return {session,user:null};
    const user = await accounts.resolve(session);
    return user ? {session:{...session,accountId:user.id},user} : null;
  }
  function guest(res) {
    res.setHeader("Set-Cookie",sessions.issue().cookie);
    return res.json({status:"ok",user:null});
  }
  app.post("/api/session", async (req,res,next) => {
    const identity=await identify(req);
    if (identity) return res.json({status:"ok",user:identity.user});
    next();
  }, globalSessionLimit, (_,res)=>guest(res));
  app.use("/api", async (req,res,next) => {
    const identity=await identify(req);
    if (!identity) return res.status(401).json({code:"SESSION_EXPIRED",error:"Your session has expired or cookies are disabled. Refresh to continue."});
    req.session=identity.session;
    req.user=identity.user;
    next();
  }, sessionLimit);

  const authGlobal=limited(30,()=>"auth-global","Authentication is busy. Try again shortly.");
  const authDaily=limited(100,()=>"auth-daily","Daily account creation capacity reached.",86400000);
  const authIdentity=limited(8,req=>createHash("sha256").update(typeof req.body?.email==="string"?req.body.email.trim().toLowerCase():"").digest("hex"),"Too many attempts. Wait before trying again.",600000);
  let authenticating=0;
  function authenticate(action) {
    return async (req,res) => {
      if (req.user) throw new ApiError(409,"Sign out before switching accounts.");
      if (authenticating>=2) throw new ApiError(429,"Authentication is busy. Try again shortly.");
      authenticating++;
      try {
        const user=await accounts[action](req.body);
        const issued=sessions.issue("account");
        await accounts.saveSession(issued.session,user);
        res.setHeader("Set-Cookie",issued.cookie);
        res.status(action==="register"?201:200).json({status:"ok",user});
      } finally {authenticating--;}
    };
  }
  app.post("/api/auth/register",authGlobal,authDaily,authIdentity,authenticate("register"));
  app.post("/api/auth/login",authGlobal,authIdentity,authenticate("login"));
  app.post("/api/auth/logout",async (req,res)=>{
    if(req.user) await accounts.revoke(req.session);
    return guest(res);
  });
  app.post("/api/branches", branchesLimit, branchDaily, async (req, res) => {
    res.json(await branches(req.body?.repositoryUrl));
  });
  app.post("/api/analyze", analysisGlobal, analysisSession, analysisDaily, async (req, res) => {
    if (active.size >= 3 || active.has(ownerKey(req))) {
      return res.status(429).json({error: "An analysis is already running or PRism is busy. Try again shortly."});
    }
    active.add(ownerKey(req));
    try {
      const body = req.body || {};
      let input;
      if (body.demo === true) input = {...demoPR(), analysisMode: "pr"};
      else if (body.analysisMode === "branch") input = await fetchSnapshot(body.repositoryUrl, body.branch);
      else if (body.analysisMode === "pr" || body.analysisMode === undefined) input = {...await fetchPull(body.repositoryUrl, body.pullRequestNumber), analysisMode: "pr"};
      else throw new ApiError(400, "Choose branch or pull request analysis.");
      const report = await store.saveReport(req.session, await analyze(input));
      res.status(201).json(report);
    } finally {
      active.delete(ownerKey(req));
    }
  });
  app.get("/api/analyses", async (req, res) => res.json(await store.listReports(req.session)));
  app.get("/api/stats", async (req, res) => {
    const list = await store.listReports(req.session);
    const distribution = {Low: 0, Medium: 0, High: 0, Critical: 0};
    for (const x of list) distribution[x.riskLevel] = (distribution[x.riskLevel] || 0) + 1;
    res.json({total: list.length, averageRisk: list.length ? Math.round(list.reduce((a, x) => a + x.riskScore, 0) / list.length) : 0,
      highRisk: distribution.High + distribution.Critical, totalFindings: list.reduce((a, x) => a + (x.totalFindings || 0), 0),
      distribution, recent: list.slice(0, 6)});
  });
  app.get("/api/analyses/:id", async (req, res) => {
    validateId(req.params.id);
    const report = await store.getReport(req.session, req.params.id);
    if (!report) throw new ApiError(404, "Report not found in this workspace.");
    res.json(report);
  });
  app.delete("/api/analyses/:id", async (req, res) => {
    validateId(req.params.id);
    if (!await store.deleteReport(req.session, req.params.id)) throw new ApiError(404, "Report not found in this workspace.");
    res.status(204).end();
  });
  app.use((_, res) => res.status(404).json({error: "Route not found."}));
  app.use((err, req, res, next) => {
    const status = Number.isInteger(err.status) && err.status >= 400 && err.status < 600 ? err.status : 500;
    if (status === 500) console.error(err.name || "Server error");
    res.status(status).json({error: status === 500 ? "Unexpected server error. Check server logs." : err.message});
  });
  return app;
}

// The Vercel runtime imports the app instead of launching a persistent listener.
// A single promise shares initialization across concurrent requests on each warm instance.
export function createHostedApp({initialize = initializeHostedApi} = {}) {
  const hosted = express();
  hosted.disable("x-powered-by");
  let pending;
  hosted.use(async (req, res, next) => {
    try {
      if (!pending) {
        pending = Promise.resolve().then(initialize).catch(err => {
          pending = undefined;
          throw err;
        });
      }
      const app = await pending;
      return app(req, res, next);
    } catch (err) {
      console.error("PRism initialization failed:", err.name);
      res.setHeader("Cache-Control", "private, no-store, max-age=0");
      return res.status(503).json({error:"Backend initialization failed. Check service configuration and retry."});
    }
  });
  return hosted;
}
async function initializeHostedApi() {
  if (!process.env.MONGODB_URI) throw new Error("Production requires MONGODB_URI.");
  if (!process.env.ANALYZER_API_KEY) throw new Error("Production requires ANALYZER_API_KEY.");
  // Initialize the DB and indexes before any requests (including /api/health).
  await initializeStore();
  await defaultAccounts.initialize();
  const mongoose = (await import("mongoose")).default;
  const rateStoreFactory = await createMongoRateStoreFactory(mongoose.connection.db);
  return createApp({production:true, rateStoreFactory});
}
export default createHostedApp();

if (!process.env.VERCEL && process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  let app;
  try {
    if (process.env.NODE_ENV === "production" && !process.env.MONGODB_URI) throw new Error("Production requires MONGODB_URI.");
    if (!process.env.ANALYZER_API_KEY) throw new Error("Set ANALYZER_API_KEY in server/.env.");
    app = createApp();
  } catch (err) {
    // Only configuration checks above throw readable, non-secret messages.
    console.error("PRism configuration error:", err.message);
    process.exit(1);
  }
  try {
    await initializeStore();
    await defaultAccounts.initialize();
    app.listen(process.env.PORT || 5000, () => console.log("PRism API listening on " + (process.env.PORT || 5000) + " (" + storageMode + ")"));
  } catch (err) {
    console.error("Could not initialize storage:", err.name);
    process.exit(1);
  }
}
