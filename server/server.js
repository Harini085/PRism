import "dotenv/config";
import express from "express";
import cors from "cors";
import helmet from "helmet";
import rateLimit from "express-rate-limit";
import {timingSafeEqual} from "node:crypto";
import {fetchPR,ApiError} from "./services/githubService.js";
import {demoPR} from "./services/demo.js";
import {analyzeFiles} from "./services/analyzerService.js";
import {initializeStore,storageMode,saveReport,listReports,getReport,deleteReport} from "./services/store.js";

const app=express();
app.disable("x-powered-by");
if(process.env.TRUST_PROXY==="1")app.set("trust proxy",1);
app.use(helmet());
app.use(cors({origin:(process.env.CLIENT_URL||"http://localhost:5173").split(",").map(s=>s.trim()),methods:["GET","POST","DELETE"],allowedHeaders:["Content-Type","X-App-Key"]}));
app.use(express.json({limit:"12kb"}));
app.get("/api/health",(_,res)=>res.json({status:"ok",storage:storageMode}));
app.use("/api",(req,res,next)=>{
  const key=process.env.APP_ACCESS_KEY;
  if(!key)return next();
  const provided=req.get("X-App-Key")||"";
  const a=Buffer.from(key),b=Buffer.from(provided);
  if(a.length!==b.length||!timingSafeEqual(a,b))return res.status(401).json({error:"Enter your access key in Settings."});
  next();
});
const limiter=rateLimit({windowMs:60000,limit:5,standardHeaders:"draft-7",legacyHeaders:false,message:{error:"Too many analysis requests. Try again in a minute."}});
app.post("/api/analyze",limiter,async(req,res)=>{
  const body=req.body||{};
  const pr=body.demo===true?demoPR():await fetchPR(body.repositoryUrl,body.pullRequestNumber);
  const report=await saveReport(await analyzeFiles(pr));
  res.status(201).json(report);
});
app.get("/api/analyses",async(_,res)=>res.json(await listReports()));
app.get("/api/stats",async(_,res)=>{
  const list=await listReports();
  const distribution={Low:0,Medium:0,High:0,Critical:0};
  for(const x of list)distribution[x.riskLevel]=(distribution[x.riskLevel]||0)+1;
  res.json({total:list.length,averageRisk:list.length?Math.round(list.reduce((a,x)=>a+x.riskScore,0)/list.length):0,highRisk:distribution.High+distribution.Critical,totalFindings:list.reduce((a,x)=>a+(x.totalFindings||0),0),distribution,recent:list.slice(0,6)});
});
function validateId(id){if(!/^[a-f0-9]{24}$/i.test(id))throw new ApiError(400,"Invalid analysis ID.");}
app.get("/api/analyses/:id",async(req,res)=>{validateId(req.params.id);const result=await getReport(req.params.id);if(!result)throw new ApiError(404,"Report not found.");res.json(result);});
app.delete("/api/analyses/:id",async(req,res)=>{validateId(req.params.id);if(!await deleteReport(req.params.id))throw new ApiError(404,"Report not found.");res.status(204).end();});
app.use((_,res)=>res.status(404).json({error:"Route not found."}));
app.use((err,req,res,next)=>{
  const status=Number.isInteger(err.status)&&err.status>=400&&err.status<600?err.status:500;
  if(status===500)console.error(err.name||"Server error");
  res.status(status).json({error:status===500?"Unexpected server error. Check server logs.":err.message});
});
if(process.env.NODE_ENV==="production"&&(!process.env.APP_ACCESS_KEY||!process.env.MONGODB_URI)){console.error("Production requires APP_ACCESS_KEY and MONGODB_URI.");process.exit(1);}
if(!process.env.ANALYZER_API_KEY){console.error("Set ANALYZER_API_KEY in server/.env");process.exit(1);}
try{
  await initializeStore();
  app.listen(process.env.PORT||5000,()=>console.log("PR Sentinel API listening on "+(process.env.PORT||5000)+" ("+storageMode+")"));
}catch(e){console.error("Could not initialize storage:",e.name);process.exit(1);}
