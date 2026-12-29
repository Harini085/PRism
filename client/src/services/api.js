// The shared backend key and the signed session cookie remain outside browser JavaScript.
const BASE = "/api/proxy?route=";
let sessionReady = null;
let generation = 0;

async function request(path, options = {}) {
  const response = await fetch(BASE + encodeURIComponent(path), {
    ...options, credentials:"same-origin", cache:"no-store",
    headers:{"Content-Type":"application/json"}
  });
  if(response.status===204) return null;
  let json;
  try {json=await response.json();} catch {throw new Error("The API returned an invalid response. Try again.");}
  if(!response.ok) {
    const err=new Error(json.error || "Request failed.");
    err.code=json.code;
    throw err;
  }
  return json;
}
export function getSession(refresh=false) {
  if(refresh) sessionReady=null;
  if(!sessionReady) {
    const pending=request("/session",{method:"POST",body:"{}"}).catch(err=>{
      if(sessionReady===pending) sessionReady=null;
      throw err;
    });
    sessionReady=pending;
  }
  return sessionReady;
}
export function invalidateWorkspace() {
  generation++;
  sessionReady=null;
}
export async function changeAccount(action,body={}) {
  await getSession();
  const result=await request("/auth/"+action,{method:"POST",body:JSON.stringify(body)});
  generation++;
  sessionReady=Promise.resolve(result);
  return result;
}
export async function api(path,options={}) {
  const version=generation;
  await getSession();
  if(version!==generation) throw new Error("Your workspace changed. Please retry.");
  try {
    const result=await request(path,options);
    if(version!==generation) throw new Error("Your workspace changed. Please retry.");
    return result;
  } catch(err) {
    if(err.code==="SESSION_EXPIRED" && version===generation) {
      invalidateWorkspace();
      window.dispatchEvent(new Event("prism-session-expired"));
    }
    throw err;
  }
}
