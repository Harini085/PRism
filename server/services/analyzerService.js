import {ApiError} from "./githubService.js";
export async function analyzeFiles(pr) {
  const endpoint=(process.env.ANALYZER_URL||"http://localhost:8000").replace(/\/$/,"");
  let response;
  try {
    response=await fetch(endpoint+"/analyze",{method:"POST",headers:{"Content-Type":"application/json","X-Analyzer-Key":process.env.ANALYZER_API_KEY||""},
      body:JSON.stringify({files:pr.files,additions:pr.additions,deletions:pr.deletions,changedFiles:pr.changedFiles,testFilesChanged:pr.testFilesChanged,metadataComplete:pr.metadataComplete}),
      signal:AbortSignal.timeout(40000)});
  } catch {throw new ApiError(503,"Analysis service unavailable. Start FastAPI and try again.");}
  if(!response.ok) throw new ApiError(502,"Analysis service returned an error. Verify shared key and service logs.");
  const data=await response.json();
  if(!Number.isInteger(data.riskScore)||data.riskScore<0||data.riskScore>100||!Array.isArray(data.findings))throw new ApiError(502,"Invalid analysis response.");
  // Never persist the changed source or raw patches.
  const {files,metadataComplete,...metadata}=pr;
  return {...metadata,...data,status:"completed"};
}
