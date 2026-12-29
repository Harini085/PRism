import {setTimeout as delay} from "node:timers/promises";

// Shared Node-only proxy. This module is never imported into src/ or the browser bundle.
const COOKIE = "prism_session";
const routes = new Map([
  ["/health", "GET"], ["/session", "POST"], ["/stats", "GET"],
  ["/auth/register","POST"], ["/auth/login","POST"], ["/auth/logout","POST"],
  ["/analyses", "GET"], ["/branches", "POST"], ["/analyze", "POST"]
]);
const MAX_BODY = 12 * 1024;

function allowed(route, method) {
  return routes.get(route) === method ||
    (/^\/analyses\/[a-f0-9]{24}$/i.test(route) && ["GET", "DELETE"].includes(method));
}
function onlySessionCookie(header) {
  const matches = String(header || "").split(";").map(v => v.trim())
    .filter(v => v.startsWith(COOKIE + "="));
  return matches.length === 1 && /^prism_session=[a-f0-9]{64}\.[0-9]{1,12}(?:\.a)?\.[a-f0-9]{64}$/.test(matches[0])
    ? matches[0] : "";
}
function cookieForBrowser(value, production) {
  if (!value || !/^prism_session=[a-f0-9]{64}\.[0-9]{1,12}(?:\.a)?\.[a-f0-9]{64}(?:;|$)/.test(value)) return null;
  // Rebuild attributes rather than blindly forwarding upstream cookies.
  return value.split(";")[0] + "; Path=/api; HttpOnly; SameSite=Strict" + (production ? "; Secure" : "");
}
async function readJson(req) {
  if (!/^application\/json(?:\s*;|$)/i.test(req.headers["content-type"] || "")) {
    const error = new Error("Use application/json."); error.status = 415; throw error;
  }
  let body = req.body;
  if (body === undefined) {
    const chunks = [];
    let length = 0;
    for await (const chunk of req) {
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      length += buffer.length;
      if (length > MAX_BODY) {const error = new Error("Request is too large."); error.status = 413; throw error;}
      chunks.push(buffer);
    }
    body = Buffer.concat(chunks).toString("utf8");
  }
  if (Buffer.isBuffer(body)) body = body.toString("utf8");
  if (typeof body === "string") {
    if (Buffer.byteLength(body) > MAX_BODY) {const error = new Error("Request is too large."); error.status = 413; throw error;}
    try {body = JSON.parse(body || "{}");} catch {const error = new Error("Invalid JSON."); error.status = 400; throw error;}
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    const error = new Error("Expected a JSON object."); error.status = 400; throw error;
  }
  const json = JSON.stringify(body);
  if (Buffer.byteLength(json) > MAX_BODY) {const error = new Error("Request is too large."); error.status = 413; throw error;}
  return json;
}

async function waitForBackend(origin, fetchImpl) {
  const deadline = Date.now() + 80000;
  let backoff = 1000;
  while (Date.now() < deadline) {
    try {
      const response = await fetchImpl(origin + "/api/health", {
        redirect: "error", signal: AbortSignal.timeout(Math.max(1, Math.min(25000, deadline-Date.now())))
      });
      if (response.ok) {
        const health = await response.json().catch(() => null);
        if (health?.status === "ok") return true;
      } else {
        await response.body?.cancel().catch(() => {});
        if (![502,503,504].includes(response.status)) return false;
      }
    } catch {}
    const remaining = deadline-Date.now();
    if (remaining <= 0) break;
    await delay(Math.min(remaining,backoff));
    backoff=Math.min(backoff*2,5000);
  }
  return false;
}

export function createProxyHandler({backendUrl, appKey, production = false, fetchImpl = fetch} = {}) {
  return async function proxy(req, res) {
    res.setHeader("Cache-Control", "private, no-store, max-age=0");
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.setHeader("X-Content-Type-Options", "nosniff");
    const fail = (status, error) => {res.statusCode = status; res.end(JSON.stringify({error}));};

    let route;
    try {
      const query = new URL(req.url, "http://localhost").searchParams.getAll("route");
      if (query.length !== 1) return fail(404, "Route not found.");
      route = query[0];
    } catch {return fail(400, "Invalid request URL.");}
    const method = req.method;
    if (!allowed(route, method)) return fail(404, "Route not found.");
    // The session cookie is same-site, and browser requests must also be same-origin.
    const origin = req.headers.origin;
    if (req.headers["sec-fetch-site"] === "cross-site" ||
        (origin && origin !== (production ? "https://" : "http://") + req.headers.host)) {
      return fail(403, "Cross-origin requests are not allowed.");
    }
    let target;
    try {
      target = new URL(backendUrl || (production ? "" : "http://127.0.0.1:5000"));
      if (target.username || target.password || target.search || target.hash || target.pathname !== "/" ||
          (production ? target.protocol !== "https:" : !["http:", "https:"].includes(target.protocol))) throw Error();
      if (production && (!appKey || appKey.length < 32)) throw Error();
    } catch {return fail(503, "Server-side PRism proxy is not configured.");}

    let body;
    if (method === "POST") {
      try {body = await readJson(req);} catch (err) {return fail(err.status || 400, err.message);}
    }
    const sessionCookie = onlySessionCookie(req.headers.cookie);
    const headers = {Accept: "application/json", ...(appKey ? {"X-App-Key": appKey} : {}),
      ...(sessionCookie ? {Cookie: sessionCookie} : {}), ...(body !== undefined ? {"Content-Type":"application/json"} : {})};
    let upstream;
    try {
      // Wake a sleeping Render instance without replaying a session-creation POST.
      if (route === "/session" && !await waitForBackend(target.origin, fetchImpl)) {
        return fail(503, "The backend is still starting. Please retry shortly.");
      }
      upstream = await fetchImpl(target.origin + "/api" + route, {
        method, headers, ...(body !== undefined ? {body} : {}), redirect: "error",
        signal: AbortSignal.timeout(route === "/session" ? 35000 : 275000)
      });
      const cookie = cookieForBrowser(upstream.headers.get("set-cookie"), production);
      if (cookie && ["/session","/auth/register","/auth/login","/auth/logout"].includes(route) && upstream.ok) res.setHeader("Set-Cookie", cookie);
      const retryAfter = upstream.headers.get("retry-after");
      if (retryAfter && /^\d+$/.test(retryAfter)) res.setHeader("Retry-After", retryAfter);
      if (upstream.status === 204) {res.statusCode = 204; return res.end();}
      if (!upstream.headers.get("content-type")?.includes("application/json")) {
        await upstream.body?.cancel().catch(() => {});
        return fail(503, "The backend is starting or temporarily unavailable. Please try again shortly.");
      }
      const data = await upstream.json();
      res.statusCode = upstream.status;
      return res.end(JSON.stringify(data));
    } catch {
      return fail(503, "The backend did not respond in time. Please try again shortly.");
    }
  };
}
