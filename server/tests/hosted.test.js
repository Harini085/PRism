import test from "node:test";
import assert from "node:assert/strict";
import {once} from "node:events";
import {createHostedApp,createApp} from "../server.js";
import {createMongoRateStoreFactory} from "../services/rateStore.js";
test("serverless app lazily shares initialization across concurrent requests",async t=>{
  let calls=0;
  const app=createHostedApp({initialize:async()=>{
    calls++;
    await new Promise(r=>setTimeout(r,20));
    return createApp({production:false});
  }});
  const server=app.listen(0,"127.0.0.1");
  await once(server,"listening");
  t.after(()=>server.close());
  const url="http://127.0.0.1:"+server.address().port+"/api/health";
  assert.equal(calls,0);
  const results=await Promise.all([fetch(url),fetch(url),fetch(url)]);
  assert.deepEqual(results.map(r=>r.status),[200,200,200]);
  assert.equal(calls,1);
});
test("initialization failure returns 503, then retries successfully",async t=>{
  let calls=0;
  const app=createHostedApp({initialize:async()=>{
    if(++calls===1) throw new Error("test failure");
    return createApp({production:false});
  }});
  const server=app.listen(0,"127.0.0.1");
  await once(server,"listening");
  t.after(()=>server.close());
  const url="http://127.0.0.1:"+server.address().port+"/api/health";
  assert.equal((await fetch(url)).status,503);
  assert.equal((await fetch(url)).status,200);
  assert.equal(calls,2);
});
test("fixed-window counters share quotas across instances and reset at window boundaries",async()=>{
  let now=1000;
  const rows=new Map();
  const collection={
    createIndex:async()=>{},
    findOneAndUpdate:async ({_id},update)=>{
      const row=rows.get(_id)||{totalHits:0,expiresAt:update.$setOnInsert.expiresAt};
      row.totalHits+=update.$inc.totalHits; rows.set(_id,row); return row;
    },
    updateOne:async ({_id},update)=>{rows.get(_id).totalHits+=update.$inc.totalHits;},
    deleteOne:async ({_id})=>rows.delete(_id)
  };
  const db={collection:()=>collection};
  const f1=await createMongoRateStoreFactory(db,()=>now);
  const f2=await createMongoRateStoreFactory(db,()=>now);
  const a=f1("analysis-daily"),b=f2("analysis-daily"),c=f2("auth-daily");
  for(const store of [a,b,c])store.init({windowMs:60000});
  assert.equal((await a.increment("global")).totalHits,1);
  assert.equal((await b.increment("global")).totalHits,2);
  assert.equal((await c.increment("global")).totalHits,1);
  now=60000;
  assert.equal((await b.increment("global")).totalHits,1);
});
