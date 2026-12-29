import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {once} from "node:events";
import {createSessionManager} from "../services/session.js";
import {createApp} from "../server.js";
import {createProxyHandler} from "../../client/server/proxy.js";

test("session cookies are HttpOnly, short-lived server-side, signed and not persistent", () => {
  let time = Date.now();
  const manager = createSessionManager({secret:"x".repeat(64),production:true,ttlHours:1,clock:()=>time});
  const issued = manager.issue();
  assert.match(issued.cookie, /HttpOnly/);
  assert.match(issued.cookie, /Secure/);
  assert.match(issued.cookie, /SameSite=Strict/);
  assert.doesNotMatch(issued.cookie, /Max-Age|Expires=/i);
  assert.deepEqual(manager.read(issued.cookie),issued.session);
  const token = issued.cookie.split(";")[0];
  const tampered = token.slice(0,-1)+(token.endsWith("0")?"1":"0");
  assert.equal(manager.read(tampered),null);
  assert.equal(manager.read(token+"; "+token),null);
  assert.notEqual(manager.issue().session.id,issued.session.id);
  time += 3600001;
  assert.equal(manager.read(token),null);
});

test("through the real server and proxy, visitor sessions cannot read or delete each other's reports", async t => {
  const appKey = "secret-not-browser-visible-".repeat(2);
  const reportResult = {riskScore:38,riskLevel:"Medium",totalFindings:1,findings:[],analysisCoverage:{filesScanned:1}};
  const app = createApp({appKey,production:false,sessionSecret:"s".repeat(64),
    analyze:async p=>({repository:p.repository,analysisMode:p.analysisMode,pullRequestNumber:p.pullRequestNumber,
      pullRequestTitle:p.pullRequestTitle,branch:p.branch,...reportResult}),
    fetchSnapshot:async (_url,branch)=>({repository:"o/r",analysisMode:"branch",branch}),
    branches:async()=>({defaultBranch:"develop",branches:["develop","feature/demo"],complete:true})
  });
  const backend = app.listen(0,"127.0.0.1");
  await once(backend,"listening");
  t.after(()=>backend.close());
  const backendUrl = "http://127.0.0.1:"+backend.address().port;
  const proxy = createServer(createProxyHandler({backendUrl,appKey}));
  proxy.listen(0,"127.0.0.1");
  await once(proxy,"listening");
  t.after(()=>proxy.close());
  const root = "http://127.0.0.1:"+proxy.address().port;
  async function call(path,{method="GET",cookie="",body,headers={}}={}) {
    return fetch(root+"/api/proxy?route="+encodeURIComponent(path),{
      method,headers:{"Content-Type":"application/json",...(cookie?{Cookie:cookie}:{}),...headers},
      ...(body===undefined?{}:{body:JSON.stringify(body)})
    });
  }
  const direct = await fetch(backendUrl+"/api/stats");
  assert.equal(direct.status,401);
  assert.equal((await call("/stats")).status,401);
  const setupA=await call("/session",{method:"POST",body:{}});
  assert.equal(setupA.status,200);
  const cookieA=setupA.headers.get("set-cookie").split(";")[0];
  assert.ok(!JSON.stringify(await setupA.json()).includes(appKey));
  const setupB=await call("/session",{method:"POST",body:{}});
  const cookieB=setupB.headers.get("set-cookie").split(";")[0];
  assert.notEqual(cookieA,cookieB);
  assert.equal((await call("/session",{method:"POST",body:{},cookie:cookieA})).headers.get("set-cookie"),null);
  const meta=await call("/branches",{method:"POST",cookie:cookieA,body:{repositoryUrl:"https://github.com/o/r"}});
  assert.equal((await meta.json()).defaultBranch,"develop");
  const resultA=await call("/analyze",{method:"POST",cookie:cookieA,body:{demo:true}});
  assert.equal(resultA.status,201);
  const a=await resultA.json();
  assert.ok(!("sessionId" in a) && !("expiresAt" in a));
  assert.equal((await call("/stats",{cookie:cookieA}).then(r=>r.json())).total,1);
  assert.equal((await call("/stats",{cookie:cookieB}).then(r=>r.json())).total,0);
  assert.deepEqual(await call("/analyses",{cookie:cookieB}).then(r=>r.json()),[]);
  const resultB=await call("/analyze",{method:"POST",cookie:cookieB,body:{analysisMode:"branch",branch:"develop"}});
  assert.equal(resultB.status,201);
  const b=await resultB.json();
  assert.equal(b.branch,"develop");
  const readA=await call("/analyses/"+a._id,{cookie:cookieA});
  assert.equal(readA.status,200);
  assert.match(readA.headers.get("cache-control"),/no-store/);
  assert.equal((await call("/analyses/"+a._id,{cookie:cookieB})).status,404);
  assert.equal((await call("/analyses/"+a._id,{method:"DELETE",cookie:cookieB})).status,404);
  assert.equal((await call("/analyses/"+b._id,{cookie:cookieA})).status,404);
  assert.equal((await call("/analyses/"+a._id,{method:"DELETE",cookie:cookieA})).status,204);
  assert.equal((await call("/stats",{cookie:cookieB}).then(r=>r.json())).total,1);
  assert.equal((await call("/stats",{cookie:cookieA}).then(r=>r.json())).total,0);
  assert.equal((await call("/analyses/"+b._id,{method:"DELETE",cookie:cookieB,headers:{Origin:"https://unrelated.example"}})).status,403);
  assert.equal((await call("/../private",{cookie:cookieA})).status,404);
  assert.equal((await call("/session",{method:"GET",cookie:cookieA})).status,404);
  assert.equal((await call("/stats",{cookie:cookieA+"; "+cookieB})).status,401);
});
