# Deployment guide — personal portfolio, no paid services

The repository is deployment-ready configuration, not an existing deployed service. Use only your accounts and confirm the selected plans, current account eligibility, quotas and any payment requirements before proceeding. Free tiers may change. Do not enable paid usage.

## 1. GitHub

Initialize a repository from the project root; check that .env files, node_modules, data and virtual environments are ignored. Push to a new repository in your GitHub account. Do not upload tokens or DB credentials.

## 2. MongoDB Atlas

Create a Free (M0) cluster, limited database user and appropriate network access entry. Get the connection URI and save it directly in the Render Express environment. Never use the local JSON fallback in a cloud service where restarts erase local files. See https://www.mongodb.com/docs/atlas/tutorial/deploy-free-tier-cluster/

## 3. Render Python service

Create a Web Service from the repo. Root directory: analyzer. Runtime: Python. Build command: `pip install -r requirements.txt`. Start command: `uvicorn main:app --host 0.0.0.0 --port $PORT`. Select Free instance if available. Use a supported Python version matching the requirements (3.11 or 3.12 recommended); set PYTHON_VERSION appropriately for your chosen runtime.

Set ANALYZER_API_KEY (random long value), GROQ_API_KEY (optional), GROQ_MODEL (available model). Confirm /health returns a successful JSON response. Save the service HTTPS base URL.

## 4. Render Express API

Create another Web Service from the same repo. Root directory: server. Runtime: Node. Build command: `npm ci`. Start command: `npm start`. Select Free instance. Set:

- ANALYZER_URL = Python service HTTPS base URL.
- ANALYZER_API_KEY = exact same analyzer key.
- MONGODB_URI = Atlas connection URI.
- GITHUB_TOKEN = optional limited read-only token.
- APP_ACCESS_KEY = a different random long access key (required).
- CLIENT_URL = your eventual Vercel HTTPS origin. Update it after frontend creation.
- TRUST_PROXY = 1 only if a single trusted reverse proxy is in front (verify hosting behavior before enabling).

Confirm /api/health shows storage mongodb. Free Render web services can sleep and cold starts can delay requests; the two services share workspace limits. Avoid keeping them artificially awake. Render's free filesystem is ephemeral, so cloud history requires Atlas. See https://render.com/docs/free

## 5. Vercel frontend

Import GitHub repo into a personal Hobby project (for personal/noncommercial portfolio use). Root directory client. Select Vite. Build command npm run build, output directory dist. Set VITE_API_URL to Express HTTPS URL followed by /api. Deploy. Update Express CLIENT_URL to the exact frontend origin. Open the site, use Settings to enter APP_ACCESS_KEY, then run the demo.

See https://vercel.com/legal/terms

## 6. Optional Groq

Create an API key on your own Groq account if eligible for free usage. Enter it only in the Python service environment. Check the current model catalog and free quota, then choose an available chat model that supports JSON output. Do not enable paid usage. See https://console.groq.com/docs/rate-limits

If Groq is unavailable, static analysis still functions and the report states that AI is unavailable. Do not claim live AI integration until your own API-key test passes.

## Verification

- Browser loads dashboard.
- API health confirms MongoDB storage.
- Analyzer health confirms both Tree-sitter languages.
- Enter app key through Settings.
- Run sample demo and verify score and findings.
- Analyze an actual public PR that you are authorized to inspect.
- Verify report history survives a backend restart.
- If using optional Groq, confirm AI review summary is marked generated.
- Check billing and usage dashboards. Do not add payment methods or use paid plans without explicit intent.

Free-tier deployments are not appropriate for production availability or an unrestricted public multi-user service.
