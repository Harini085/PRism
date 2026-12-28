const BASE=(import.meta.env.VITE_API_URL||"http://localhost:5000/api").replace(/\/$/,"");
export function getAccessKey(){return sessionStorage.getItem("sentinel-access-key")||"";}
export function setAccessKey(key){if(key)sessionStorage.setItem("sentinel-access-key",key);else sessionStorage.removeItem("sentinel-access-key");}
export async function api(path,options={}){
  const response=await fetch(BASE+path,{...options,headers:{"Content-Type":"application/json",...(getAccessKey()?{"X-App-Key":getAccessKey()}:{}),...options.headers}});
  if(response.status===204)return null;
  let json;try{json=await response.json();}catch{throw new Error("The API returned an invalid response.");}
  if(!response.ok)throw new Error(json.error||"Request failed.");
  return json;
}
