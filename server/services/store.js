import {mkdir,readFile,writeFile,rename} from "node:fs/promises";
import {dirname,resolve} from "node:path";
import {randomBytes} from "node:crypto";
import {fileURLToPath} from "node:url";
const root=dirname(fileURLToPath(import.meta.url));
const path=resolve(root,"../data/analyses.json");
let queue=Promise.resolve();
let model=null;
export let storageMode="local-json";
export async function initializeStore() {
  if(process.env.MONGODB_URI) {
    const mongoose=(await import("mongoose")).default;
    await mongoose.connect(process.env.MONGODB_URI,{serverSelectionTimeoutMS:10000});
    model=(await import("../models/Analysis.js")).default;
    storageMode="mongodb";
  }
}
async function readLocal() {
  try {return JSON.parse(await readFile(path,"utf8"));} catch(e){if(e.code==="ENOENT")return [];throw e;}
}
function updateLocal(fn) {
  const job=queue.then(async()=>{
    const items=await readLocal();
    const result=fn(items);
    await mkdir(dirname(path),{recursive:true});
    await writeFile(path+".tmp",JSON.stringify(items.slice(0,500),null,2),{mode:0o600});
    await rename(path+".tmp",path);
    return result;
  });
  queue=job.catch(()=>{});
  return job;
}
export async function saveReport(report) {
  if(model)return (await model.create(report)).toObject();
  return updateLocal(items=>{
    const item={...report,_id:randomBytes(12).toString("hex"),createdAt:new Date().toISOString()};
    items.unshift(item);
    return item;
  });
}
function summary(item) {
  const {_id,repository,pullRequestNumber,pullRequestTitle,riskScore,riskLevel,totalFindings,createdAt,isDemo,aiStatus}=item;
  return {_id,repository,pullRequestNumber,pullRequestTitle,riskScore,riskLevel,totalFindings,createdAt,isDemo,aiStatus};
}
export async function listReports(){
  const items=model?await model.find().sort({createdAt:-1}).limit(500).lean():await readLocal();
  return items.map(summary);
}
export async function getReport(id) {
  return model?await model.findById(id).lean():(await readLocal()).find(x=>x._id===id)||null;
}
export async function deleteReport(id) {
  if(model)return Boolean(await model.findByIdAndDelete(id));
  return updateLocal(items=>{const i=items.findIndex(x=>x._id===id);if(i<0)return false;items.splice(i,1);return true;});
}
