export class ApiError extends Error {
  constructor(status, message) { super(message); this.status=status; }
}

export const MAX_FILES=30;
export function parseRepository(input) {
  let u;
  try { u=new URL(String(input).trim()); } catch { throw new ApiError(400,"Enter a valid GitHub repository URL."); }
  if(u.protocol!=="https:" || u.hostname!=="github.com" || u.port || u.username || u.password || u.search || u.hash) throw new ApiError(400,"Use a public https://github.com/owner/repository URL.");
  const parts=u.pathname.replace(/\/$/,"").slice(1).split("/");
  if(parts.length!==2 || !parts.every(p=>/^[a-zA-Z0-9_.-]{1,100}$/.test(p)&&p!=="."&&p!=="..")) throw new ApiError(400,"Use a repository URL without extra path segments.");
  const repo=parts[1].replace(/\.git$/,"");
  if(!repo) throw new ApiError(400,"Invalid repository name.");
  if (repo === "." || repo === "..") throw new ApiError(400,"Invalid repository name.");
  return {owner:parts[0],repo};
}
export function parseRepo(input, pr) {
  const repository = parseRepository(input);
  if(!Number.isSafeInteger(pr)||pr<1||pr>1000000000) throw new ApiError(400,"Pull request number must be a positive integer.");
  return {...repository,pr};
}
const encode=encodeURIComponent;
const origin="https://api.github.com";
function publicRepoPath(owner,repo) { return "/repos/"+encode(owner)+"/"+encode(repo); }

export async function githubGet(path, timeoutMs = 18000) {
  let response;
  try {
    response=await fetch(origin+path,{headers:{
      Accept:"application/vnd.github+json","X-GitHub-Api-Version":"2022-11-28","User-Agent":"PR-Sentinel/1.0",
      ...(process.env.GITHUB_TOKEN?{Authorization:"Bearer "+process.env.GITHUB_TOKEN}:{})
    },signal:AbortSignal.timeout(timeoutMs),redirect:"error"});
  } catch { throw new ApiError(502,"GitHub could not be reached. Try again later."); }
  if(response.status===404) throw new ApiError(404,"Repository, branch or pull request not found.");
  if(response.status===403||response.status===429) throw new ApiError(429,"GitHub access or rate limit reached. Try again later or configure a token.");
  if(!response.ok) throw new ApiError(502,"GitHub returned an unexpected response ("+response.status+").");
  return response.json();
}
export function isTestFile(name) {
  const path=name.toLowerCase(), base=path.split("/").at(-1);
  return /(^|\/)(tests?|__tests__)\//.test(path)||base.startsWith("test_")||base.endsWith("_test.py")||/\.(spec|test)\.[a-z]+$/.test(base);
}
function safePath(file) { return typeof file === "string" && file.length <= 400 && !/[\x00-\x1f\x7f\\]/.test(file) && file.split("/").every(p => p && p !== "." && p !== ".."); }
function supported(file) { return /\.(py|js|jsx|mjs|cjs)$/i.test(file); }
async function getSource(base, file, sha, get) {
  try {
    if(!/^[a-f0-9]{40}$/i.test(sha) || !safePath(file)) return null;
    const path=file.split("/").map(encode).join("/");
    const data=await get(base+"/contents/"+path+"?ref="+encode(sha));
    if(data.type!=="file"||data.encoding!=="base64"||data.size>180000||typeof data.content!=="string")return null;
    const buffer=Buffer.from(data.content,"base64");
    if (buffer.length > 180000 || buffer.includes(0)) return null;
    const source = new TextDecoder("utf-8", {fatal:true}).decode(buffer);
    return source.length<=180000?source:null;
  } catch { return null; } // Missing full source is reported in coverage.
}

export async function fetchPR(input, number, get=githubGet) {
  const {owner,repo,pr}=parseRepo(input,number);
  get = boundedGetter(get, 75000);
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
    analysisMode:"pr",repository:owner+"/"+repo,repositoryUrl:"https://github.com/"+owner+"/"+repo,
    pullRequestNumber:pr,pullRequestTitle:meta.title||"Untitled pull request",headSha:head,
    author:meta.user?.login||"unknown",prUrl:"https://github.com/"+owner+"/"+repo+"/pull/"+pr,
    additions:meta.additions||0,deletions:meta.deletions||0,changedFiles:meta.changed_files||0,
    testFilesChanged:all.some(f=>isTestFile(f.filename)&&f.status!=="removed")?true:metadataComplete?false:null,
    metadataComplete,files
  };
}

// A single bounded GitHub budget protects the deployment from slow or huge repositories.
function boundedGetter(get, budgetMs) {
  const deadline = Date.now() + budgetMs;
  return async path => {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new ApiError(503, "GitHub request budget expired. Try again.");
    return get(path, Math.min(18000, remaining));
  };
}
function sha(value) {
  return typeof value === "string" && /^[a-f0-9]{40}$/i.test(value);
}
function validBranch(name) {
  return typeof name === "string" && name.length > 0 && name.length <= 240 &&
    !/[\x00-\x20\x7f~^:?*\[\\]/.test(name) && !name.includes("..") && !name.includes("@{") &&
    !name.startsWith("/") && !name.endsWith("/") && !name.includes("//") &&
    !name.split("/").some(s => s.startsWith(".") || s.endsWith(".lock"));
}
async function publicMetadata(input, get) {
  const {owner, repo} = parseRepository(input);
  const base = publicRepoPath(owner, repo);
  const meta = await get(base);
  if (meta.private !== false) throw new ApiError(403, "Only public repositories are supported.");
  if (!validBranch(meta.default_branch)) throw new ApiError(422, "The repository has no usable default branch.");
  return {owner, repo, base, defaultBranch: meta.default_branch};
}
export async function listBranches(input, get = githubGet) {
  get = boundedGetter(get, 70000);
  const {base, defaultBranch} = await publicMetadata(input, get);
  const names = new Set([defaultBranch]);
  let complete = false;
  for (let page = 1; page <= 3; page++) {
    const batch = await get(base + "/branches?per_page=100&page=" + page);
    if (!Array.isArray(batch)) throw new ApiError(502, "Invalid branch list returned by GitHub.");
    for (const item of batch) if (validBranch(item.name)) names.add(item.name);
    if (batch.length < 100) { complete = true; break; }
  }
  return {defaultBranch, branches: [...names], complete};
}

const SNAPSHOT_MAX_FILES = 12;
const SNAPSHOT_MAX_FILE_BYTES = 180000;
const SNAPSHOT_MAX_BYTES = 600000;
const ignored = /(^|\/)(node_modules|vendor|dist|build|coverage|\.venv|__pycache__|\.git)(\/|$)|\.min\.js$/i;

function eligible(entry) {
  return safePath(entry.path) &&
    supported(entry.path) && !ignored.test(entry.path);
}

export async function fetchBranch(input, selectedBranch, get = githubGet) {
  get = boundedGetter(get, 75000);
  const {owner, repo, base, defaultBranch} = await publicMetadata(input, get);
  const branch = selectedBranch === undefined || selectedBranch === null || selectedBranch === "" ? defaultBranch : selectedBranch;
  if (!validBranch(branch)) throw new ApiError(400, "Choose a valid branch.");
  // Resolve a mutable branch name once; all subsequent source reads are pinned to this commit.
  const branchMeta = await get(base + "/branches/" + encode(branch));
  const head = branchMeta.commit?.sha;
  let treeSha = branchMeta.commit?.commit?.tree?.sha;
  if (!sha(head)) throw new ApiError(502, "GitHub returned an invalid commit identifier.");
  if (!sha(treeSha)) {
    const commit = await get(base + "/git/commits/" + encode(head));
    treeSha = commit.tree?.sha;
  }
  if (!sha(treeSha)) throw new ApiError(502, "GitHub returned an invalid tree identifier.");
  const tree = await get(base + "/git/trees/" + encode(treeSha) + "?recursive=1");
  if (!Array.isArray(tree.tree)) throw new ApiError(502, "GitHub returned an invalid file tree.");
  // Never follow symlinks or submodules or execute/clone the repository.
  const blobs = tree.tree.filter(entry => entry.type === "blob" && ["100644","100755"].includes(entry.mode));
  const candidates = blobs.filter(eligible).sort((a,b) =>
    Number(isTestFile(a.path)) - Number(isTestFile(b.path)) || (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  if (!candidates.length) throw new ApiError(422, "No supported Python or JavaScript source files were found in this branch.");
  const selected = [];
  let bytes = 0;
  for (const entry of candidates) {
    if (selected.length >= SNAPSHOT_MAX_FILES) break;
    if (!Number.isSafeInteger(entry.size) || entry.size < 0 ||
        entry.size > SNAPSHOT_MAX_FILE_BYTES || bytes + entry.size > SNAPSHOT_MAX_BYTES) continue;
    bytes += entry.size;
    selected.push(entry);
  }
  if (!selected.length) throw new ApiError(422, "All supported files are outside the branch scan size limits.");
  const files = [];
  for (let i = 0; i < selected.length; i += 4) {
    const chunk = await Promise.all(selected.slice(i, i+4).map(async entry => {
      // The Contents API is called only with a trusted, validated GitHub origin and pinned commit.
      const source = await getSource(base, entry.path, head, get);
      return {filename: entry.path, status: "snapshot", source};
    }));
    files.push(...chunk);
  }
  if (!files.some(file => typeof file.source === "string")) {
    throw new ApiError(503, "No source files could be retrieved for this branch. Try again later.");
  }
  return {
    analysisMode: "branch", repository: owner + "/" + repo,
    repositoryUrl: "https://github.com/" + owner + "/" + repo,
    branch, headSha: head,
    branchUrl: "https://github.com/" + owner + "/" + repo + "/tree/" + encode(head),
    branchFileCount: blobs.length, branchEligibleFiles: candidates.length,
    branchExcludedFiles: blobs.length - candidates.length,
    metadataComplete: tree.truncated === false, files
  };
}
