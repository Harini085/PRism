import {defineConfig, loadEnv} from "vite";
import react from "@vitejs/plugin-react";
import {createProxyHandler} from "./server/proxy.js";

export default defineConfig(({mode}) => {
  // These names are intentionally not VITE_*: they stay outside the browser build.
  const env = loadEnv(mode, process.cwd(), "");
  const handler = createProxyHandler({
    backendUrl: env.BACKEND_URL || "http://127.0.0.1:5000",
    appKey: env.APP_ACCESS_KEY || "",
    production: false
  });
  const proxyPlugin = {
    name: "prism-local-api",
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split("?")[0] === "/api/proxy") return handler(req, res);
        next();
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        if (req.url?.split("?")[0] === "/api/proxy") return handler(req, res);
        next();
      });
    }
  };
  return {plugins: [react(), proxyPlugin],
    build: {rollupOptions: {output: {manualChunks: {
      charts: ["recharts"], react: ["react", "react-dom", "react-router-dom"]
    }}}}};
});
