// Shared fixed-window counters so serverless instances cannot each reset the rate limit.
import {createHash} from "node:crypto";
export async function createMongoRateStoreFactory(db, clock = Date.now) {
  const collection = db.collection("prism_rate_limits");
  await collection.createIndex({expiresAt:1},{expireAfterSeconds:0});
  return namespace => {
    let windowMs;
    function bucket(key) {
      const resetTime = new Date((Math.floor(clock()/windowMs)+1)*windowMs);
      const _id = createHash("sha256").update(JSON.stringify([namespace,key,resetTime.getTime()])).digest("hex");
      return {_id,resetTime};
    }
    return {
      localKeys:false,
      prefix:namespace,
      init(options) { windowMs=options.windowMs; },
      async increment(key) {
        const {_id,resetTime}=bucket(key);
        const update={$inc:{totalHits:1},$setOnInsert:{expiresAt:resetTime}};
        let result;
        try {
          result=await collection.findOneAndUpdate({_id},update,{upsert:true,returnDocument:"after"});
        } catch(err) {
          if (err.code!==11000) throw err;
          result=await collection.findOneAndUpdate({_id},update,{returnDocument:"after"});
        }
        if (!result) throw new Error("Rate limit counter unavailable");
        return {totalHits:result.totalHits,resetTime};
      },
      async decrement(key) {
        const {_id}=bucket(key);
        await collection.updateOne({_id,totalHits:{$gt:0}},{$inc:{totalHits:-1}});
      },
      async resetKey(key) {
        await collection.deleteOne({_id:bucket(key)._id});
      }
    };
  };
}
