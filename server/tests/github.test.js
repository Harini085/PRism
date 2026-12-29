import test from "node:test";
import assert from "node:assert/strict";
import {parseRepo,fetchPR,isTestFile} from "../services/githubService.js";
test("repository validation allows public-shaped URLs only",()=>{
  assert.deepEqual(parseRepo("https://github.com/owner/repo.git",2),{owner:"owner",repo:"repo",pr:2});
  for(const url of ["https://example.com/o/r","https://github.com/o/r/extra","http://github.com/o/r","https://user@github.com/o/r"])assert.throws(()=>parseRepo(url,2));
  assert.throws(()=>parseRepo("https://github.com/o/r",0));
});
test("test path detection",()=>{assert.equal(isTestFile("src/app.test.js"),true);assert.equal(isTestFile("src/app.js"),false);});
test("fetches mocked public PR",async()=>{
  const mock=async p=>{
    if(p==="/repos/o/r")return {private:false};
    if(p.endsWith("/pulls/1"))return {title:"fixture",head:{sha:"a".repeat(40)},user:{login:"tester"},additions:1,deletions:0,changed_files:1};
    if(p.includes("/files?"))return [{filename:"x.py",status:"added",additions:1,deletions:0,patch:"@@ -0,0 +1 @@\n+print('x')"}];
    if(p.includes("/contents/"))return {type:"file",encoding:"base64",size:10,content:Buffer.from("print('x')").toString("base64")};
    throw Error(p);
  };
  const result=await fetchPR("https://github.com/o/r",1,mock);
  assert.equal(result.files[0].source,"print('x')");
  assert.equal(result.testFilesChanged,false);
  assert.equal(result.metadataComplete,true);
});
test("rejects non-public repository",async()=>assert.rejects(fetchPR("https://github.com/o/r",1,async()=>({private:true})),/Only public/));

test("lists paginated public branches and includes a non-main default", async () => {
  const {listBranches} = await import("../services/githubService.js");
  const requests = [];
  const result = await listBranches("https://github.com/o/r", async p => {
    requests.push(p);
    if (p === "/repos/o/r") return {private:false, default_branch:"develop"};
    if (p.endsWith("page=1")) return Array.from({length:100}, (_,i)=>({name:"feature/"+i}));
    if (p.endsWith("page=2")) return [{name:"release/v2"}];
    throw Error(p);
  });
  assert.equal(result.defaultBranch, "develop");
  assert.equal(result.complete, true);
  assert.equal(result.branches.length, 102);
  assert.ok(result.branches.includes("release/v2"));
  assert.equal(requests.length, 3);
});

test("branch snapshot pins source lookup to a commit, excludes non-source and bounds requests", async () => {
  const {fetchBranch} = await import("../services/githubService.js");
  const commit = "a".repeat(40), tree = "b".repeat(40);
  const source = "print('fixture')\n";
  const requests = [];
  const mock = async p => {
    requests.push(p);
    if (p === "/repos/o/r") return {private:false, default_branch:"develop"};
    if (p.endsWith("/branches/feature%2Fdemo")) return {commit:{sha:commit, commit:{tree:{sha:tree}}}};
    if (p.endsWith("/git/trees/"+tree+"?recursive=1")) return {truncated:true,tree:[
      ...Array.from({length:14},(_,i)=>({path:`src/file${i}.py`,type:"blob",mode:"100644",size:source.length})),
      {path:"README.md",type:"blob",mode:"100644",size:20},
      {path:"src/huge.js",type:"blob",mode:"100644",size:900000},
      {path:"link.py",type:"blob",mode:"120000",size:8},
      {path:"node_modules/pkg.js",type:"blob",mode:"100644",size:10}
    ]};
    if (p.includes("/contents/") && p.endsWith("?ref="+commit)) {
      return {type:"file",encoding:"base64",size:source.length,content:Buffer.from(source).toString("base64")};
    }
    throw Error(p);
  };
  const report = await fetchBranch("https://github.com/o/r","feature/demo",mock);
  assert.equal(report.analysisMode,"branch");
  assert.equal(report.headSha,commit);
  assert.equal(report.branch,"feature/demo");
  assert.equal(report.branchFileCount,17);
  assert.equal(report.branchEligibleFiles,15);
  assert.equal(report.branchExcludedFiles,2);
  assert.equal(report.metadataComplete,false);
  assert.equal(report.files.length,12);
  assert.equal(report.additions,undefined);
  assert.equal(report.pullRequestNumber,undefined);
  assert.equal(requests.filter(p=>p.includes("/contents/")).length,12);
  assert.ok(requests.every(p=>!p.includes("/contents/")||p.endsWith("?ref="+commit)));
});

test("default branch snapshot rejects private, invalid and missing branches", async () => {
  const {fetchBranch, listBranches} = await import("../services/githubService.js");
  await assert.rejects(listBranches("https://github.com/o/r",async()=>({private:true})), /Only public/);
  await assert.rejects(fetchBranch("https://github.com/o/r","../private",async()=>({private:false,default_branch:"develop"})), /valid branch/);
  await assert.rejects(fetchBranch("https://github.com/o/r",undefined,async p=>{
    if(p==="/repos/o/r")return {private:false,default_branch:"develop"};
    assert.ok(p.endsWith("/branches/develop"));
    throw new Error("missing branch");
  }), /missing branch/);
});
