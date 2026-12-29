import test from "node:test";
import assert from "node:assert/strict";
import {createServer} from "node:http";
import {once} from "node:events";
import {createApp} from "../server.js";
import {createAccountStore,hashPassword} from "../services/accounts.js";
import {createSessionManager} from "../services/session.js";
import {createProxyHandler} from "../../client/server/proxy.js";
const password="a long unique test password";
test("password hashes have distinct salts, not plaintext",async()=>{
  const first=await hashPassword(password),second=await hashPassword(password);
  assert.match(first,/^scrypt-v1:[a-f0-9]{32}:[a-f0-9]{128}$/);
  assert.notEqual(first,second);
  assert.ok(!first.includes(password));
});
test("account marker cannot be removed or added without invalidating signature",()=>{
  const manager=createSessionManager({secret:"secret".repeat(12),production:true});
  const token=manager.issue("account");
  assert.equal(manager.read(token.cookie).kind,"account");
  assert.equal(manager.read(token.cookie.replace(".a.",".")),null);
  assert.equal(manager.read(manager.issue().cookie.replace(/\.([a-f0-9]{64});/,".a.$1;")),null);
});
test("guest, registered accounts, logout and re-login through real server and proxy",async t=>{
  const appKey="server-key".repeat(5);
  const accounts=createAccountStore();
  const backend=createApp({appKey,production:false,sessionSecret:"s".repeat(64),accounts,
    analyze:async p=>({repository:p.repository,analysisMode:p.analysisMode,pullRequestTitle:p.pullRequestTitle,riskScore:40,riskLevel:"Medium",totalFindings:0,findings:[]})
  }).listen(0,"127.0.0.1");
  await once(backend,"listening");t.after(()=>backend.close());
  const proxy=createServer(createProxyHandler({backendUrl:"http://127.0.0.1:"+backend.address().port,appKey})).listen(0,"127.0.0.1");
  await once(proxy,"listening");t.after(()=>proxy.close());
  const endpoint="http://127.0.0.1:"+proxy.address().port+"/api/proxy?route=";
  function browser() {
    let cookie="";
    return {get cookie(){return cookie;},set cookie(v){cookie=v;},async call(route,body,method=body===undefined?"GET":"POST"){
      const response=await fetch(endpoint+encodeURIComponent(route),{method,headers:{"Content-Type":"application/json",cookie},...(body===undefined?{}:{body:JSON.stringify(body)})});
      if(response.headers.get("set-cookie")) cookie=response.headers.get("set-cookie").split(";")[0];
      const json=response.status===204?null:await response.json();
      return {status:response.status,json,response};
    }};
  }
  const a=browser(),b=browser(),guest=browser();
  for(const v of [a,b,guest]) assert.equal((await v.call("/session",{})).json.user,null);
  const oldGuest=a.cookie;
  const demo=(await a.call("/analyze",{demo:true})).json;
  assert.equal((await a.call("/stats")).json.total,1);
  assert.equal((await a.call("/auth/register",{name:"A",email:"a@example.test",password:"short"})).status,400);
  let r=await a.call("/auth/register",{name:"Alice",email:"Alice@example.test",password});
  assert.equal(r.status,201);assert.notEqual(a.cookie,oldGuest);
  assert.equal(r.json.user.email,"alice@example.test");
  assert.match(r.response.headers.get("set-cookie"),/HttpOnly; SameSite=Strict/);
  assert.ok(!JSON.stringify(r.json).includes("password"));
  assert.equal((await a.call("/stats")).json.total,0);
  assert.equal((await a.call("/analyses/"+demo._id)).status,404);
  const accountReport=(await a.call("/analyze",{demo:true})).json;
  assert.ok(accountReport._id);
  assert.ok(!("accountId" in accountReport)&&!("sessionId" in accountReport)&&!("expiresAt" in accountReport));
  assert.equal((await a.call("/stats")).json.total,1);
  assert.equal((await b.call("/auth/register",{name:"Alice clone",email:"alice@example.test",password})).status,409);
  assert.equal((await b.call("/auth/register",{name:"Bob",email:"bob@example.test",password})).status,201);
  assert.equal((await b.call("/stats")).json.total,0);
  assert.equal((await b.call("/analyses/"+accountReport._id)).status,404);
  assert.equal((await b.call("/analyses/"+accountReport._id,undefined,"DELETE")).status,404);
  assert.equal((await guest.call("/analyses/"+accountReport._id)).status,404);
  const oldAccount=a.cookie;
  assert.equal((await a.call("/auth/logout",{})).json.user,null);
  assert.notEqual(a.cookie,oldAccount);
  assert.equal((await a.call("/stats")).json.total,0);
  const replay=browser();replay.cookie=oldAccount;
  assert.equal((await replay.call("/stats")).status,401);
  assert.equal((await replay.call("/session",{})).json.user,null);
  assert.equal((await a.call("/auth/login",{email:"alice@example.test",password:"wrong"})).status,401);
  assert.equal((await a.call("/auth/login",{email:"alice@example.test",password})).status,200);
  assert.equal((await a.call("/session",{})).json.user.name,"Alice");
  assert.equal((await a.call("/stats")).json.total,1);
  assert.equal((await a.call("/analyses/"+accountReport._id)).status,200);
  assert.equal((await a.call("/analyses/"+accountReport._id,undefined,"DELETE")).status,204);
  assert.equal((await a.call("/stats")).json.total,0);
});
