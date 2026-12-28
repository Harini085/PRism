export class ApiError extends Error {
  constructor(status, message) { super(message); this.status=status; }
}

export const MAX_FILES=30;
export function parseRepo(input, pr) {
  let u;
  try { u=new URL(String(input).trim()); } catch { throw new ApiError(400,"Enter a valid GitHub repository URL."); }
  if(u.protocol!=="https:" || u.hostname!=="github.com" || u.port || u.username || u.password || u.search || u.hash) throw new ApiError(400,"Use a public https://github.com/owner/repository URL.");
  const parts=u.pathname.replace(/\/$/,"").slice(1).split("/");
  if(parts.length!==2 || !parts.every(p=>/^[a-zA-Z0-9_.-]{1,100}$/.test(p)&&p!=="."&&p!=="..")) throw new ApiError(400,"Use a repository URL without extra path segments.");
  const repo=parts[1].replace(/\.git$/,"");
  if(!repo) throw new ApiError(400,"Invalid repository name.");
  if(!Number.isSafeInteger(pr)||pr<1||pr>1000000000) throw new ApiError(400,"Pull request number must be a positive integer.");
  return {owner:parts[0],repo,pr};
}
const encode=encodeURIComponent;
const origin="https://api.github.com";
function publicRepoPath(owner,repo) { return "/repos/"+encode(owner)+"/"+encode(repo); }

export async function githubGet(path) {
  let response;
  try {
    response=await fetch(origin+path,{headers:{
      Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","User-Agent":"PR-Sentinel/1.0",
      ...(process.env.GITHUB_TOKEN?{Authorization:"Bearer "+process.env.GITHUB_TOKEN}:{})
    },signal:AbortSignal.timeout(18000),redirect:"error"});
  } catch { throw new ApiError(502,"GitHub could not be reached. Try again later."); }
  if(response.status===404) throw new ApiError(404,"Repository or pull request not found.");
  if(response.status===403||response.status===429) throw new ApiError(429,"GitHub access or rate limit reached. Try again later or configure a token.");
  if(!response.ok) throw new ApiError(502,"GitHub returned an unexpected response ("+response.status+").");
  return response.json();
}
export function isTestFile(name) {
  const path=name.toLowerCase(), base=path.split("/").at(-1);
  return /(^|\/)(tests?|__tests__)\//.test(path)||base.startsWith("test_")||base.endsWith("_test.py")||/\.(spec|test)\.[a-z]+$/.test(base);
}
function supported(file) { return /\.(py|js|jsx|mjs|cjs)$/i.test(file); }
async function getSource(base, file, sha, get) {
  try {
    if(!/^[a-f0-9]{40}$/i.test(sha)) return null;
    const path=file.split("/").map(encode).join("/");
    const data=await get(base+"/contents/"+path+"?ref="+encode(sha));
    if(data.type!=="file"||data.encoding!=="base64"||data.size>180000||typeof data.content!=="string")return null;
    const source=Buffer.from(data.content,"base64").toString("utf8");
    return source.length<=180000?source:null;
  } catch { return null; } // Missing full source is reported in coverage.
}

export async function fetchPR(input, number, get=githubGet) {
  const {owner,repo,pr}=parseRepo(input,number);
  const base=publicRepoPath(owner,repo);
  const repoMeta=await get(base);
  if(repoMeta.private!==false) throw new ApiError(403,"Only public repositories are supported.");
  const meta=await get(base+"/pulls/"+pr);
  // Bound pagination to 300 metadata entries and clearly report partial coverage.
  const all=[];
  for(let page=1;page<=3;page++){
    const batch=await get(base+"/pulls/"+pr+"/files?per_page=100&page="+page);
    if(!Array.isArray(batch)) throw new ApiError(502,"Invalid file response from GitHub.");
    all.push(...batch);
    if(batch.length<100||all.length>=meta.changed_files)break;
  }
  const metadataComplete=Number.isInteger(meta.changed_files) && all.length>=meta.changed_files;
  // Prefer supported source changes, while still counting all metadata.
  const sorted=[...all].sort((a,b)=>Number(supported(b.filename)&&b.status!=="removed")-Number(supported(a.filename)&&a.status!=="removed"));
  const selected=sorted.slice(0,MAX_FILES);
  const head=meta.head?.sha||"";
  const headRepo=meta.head?.repo;
  let headBase=base;
  if(headRepo?.private===false && /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/.test(headRepo.full_name||"")) {
    headBase=publicRepoPath(...headRepo.full_name.split("/"));
  }
  // Limit requests: fetch full sources for at most 12 eligible files in batches of 4.
  let sourceBudget=12;
  const files=[];
  for(let i=0;i<selected.length;i+=4) {
    const chunk=await Promise.all(selected.slice(i,i+4).map(async f=>{
      const item={filename:f.filename,status:f.status,additions:f.additions||0,deletions:f.deletions||0,patch:typeof f.patch==="string"&&f.patch.length<=160000?f.patch:null,source:null};
      if(supported(f.filename)&&f.status!=="removed"&&item.patch&&item.additions>0&&sourceBudget>0) {
        sourceBudget--;
        item.source=await getSource(headBase,f.filename,head,get);
      }
      return item;
    }));
    files.push(...chunk);
  }
  return {
    repository:owner+"/"+repo,repositoryUrl:"https://github.com/"+owner+"/"+repo,
    pullRequestNumber:pr,pullRequestTitle:meta.title||"Untitled pull request",headSha:head,
    author:meta.user?.login||"unknown",prUrl:"https://github.com/"+owner+"/"+repo+"/pull/"+pr,
    additions:meta.additions||0,deletions:meta.deletions||0,changedFiles:meta.changed_files||0,
    testFilesChanged:all.some(f=>isTestFile(f.filename)&&f.status!=="removed")?true:metadataComplete?false:null,
    metadataComplete,files
  };
}
