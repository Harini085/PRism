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
