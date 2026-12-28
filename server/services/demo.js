export function demoPR() {
  const source=[
    "from requests import get",
    "",
    "# Synthetic fixture; not real credentials.",
    "api_key = 'FAKE_DEMO_TOKEN_12345'",
    "",
    "def read_url(url):",
    "    try:",
    "        result = get(url, verify=False)",
    "        return eval(result.text)",
    "    except:",
    "        print('failed')",
    "        return None"
  ].join("\n");
  const patch="@@ -0,0 +1,12 @@\n"+source.split("\n").map(s=>"+"+s).join("\n");
  const js="export function handleInput(input) {\n  const password = 'FAKE_PASSWORD_123';\n  try { eval(input) } catch (error) {}\n}\n";
  return {repository:"sentinel-demo/example",repositoryUrl:null,pullRequestNumber:1,pullRequestTitle:"Add request parsing and authentication",headSha:"demo-v1",author:"demo",prUrl:null,additions:16,deletions:0,changedFiles:2,testFilesChanged:false,metadataComplete:true,isDemo:true,files:[
    {filename:"src/client.py",status:"added",additions:12,deletions:0,patch,source},
    {filename:"src/handler.js",status:"added",additions:4,deletions:0,patch:"@@ -0,0 +1,4 @@\n"+js.trimEnd().split("\n").map(s=>"+"+s).join("\n"),source:js}
  ]};
}
