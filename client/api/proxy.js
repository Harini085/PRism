import {createProxyHandler} from "../server/proxy.js";


export default function handler(req, res) {
  return createProxyHandler({
    backendUrl: process.env.BACKEND_URL,
    appKey: process.env.APP_ACCESS_KEY,
    production: true
  })(req, res);
}
