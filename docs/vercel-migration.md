# PRism → Vercel migration

Retain the same repository and current frontend Vercel project/domain. Create two additional Hobby projects from the same repository: Python (root `analyzer`), then Express (root `server`). Keep Render running until production acceptance is complete. No secrets in Git or browser-visible VITE_ variables.

## 1. Prepare the repository
Apply the migration patch from the root of the existing repo; check that the working tree is clean first. Run `git apply --check PRism-vercel-migration.patch`, then `git apply PRism-vercel-migration.patch`. Run the tests and push the patch to GitHub. The frontend files are not modified.

## 2. Deploy the analyzer first
Vercel → Add New → Project → import Harini085/PRism. Set a distinct project name such as prism-analyzer-v2, root directory analyzer, framework FastAPI (auto detection), default build and install settings. Python 3.12 is pinned via .python-version. Enable Fluid compute if necessary; use Hobby only.
Production environment variables (copy their existing Render Python values privately):
- ANALYZER_API_KEY
- GROQ_API_KEY (if configured)
- GROQ_MODEL (if configured)

Deploy, then visit the actual public production URL followed by /health. Require status ok, both parser languages and aiConfigured true if Groq was configured. Health does not validate the Groq key; a subsequent demo verifies AI output.

## 3. Deploy Express
Add a second project from the same repo. Suggested name prism-api-v2, root server, Express framework (auto detect). Default install/build; do not set a persistent start command. The exported Express app initializes MongoDB and account models once per warm instance and shares Mongo rate-limit buckets across instances. The original npm start remains for local/Render usage.
Set these Production environment variables:
- MONGODB_URI: existing Atlas URI
- GITHUB_TOKEN: existing optional restricted token
- ANALYZER_URL: actual analyzer Vercel production origin, no /health or /analyze suffix
- ANALYZER_API_KEY: exact existing analyzer key
- APP_ACCESS_KEY: exact existing Vercel frontend proxy key, minimum 32 characters
- SESSION_SECRET: exact existing Render secret, distinct from APP_ACCESS_KEY (preserves sessions)
- SESSION_TTL_HOURS: existing value (normally 24)

Use the existing Atlas DB; it must allow the Vercel connection. Check project networking and Atlas allowlist if the health request returns 503; do not expose credentials or weaken database restrictions blindly. The MongoDB user needs permission to create the rate-limit collection and TTL index.

Enable Fluid compute and use the Hobby function limit (300 seconds). Deploy and require /api/health returns {"status":"ok","storage":"mongodb"}. The new production endpoint must be reachable by the frontend proxy; check deployment protection if applicable. The protected application routes still require the app key.

## 4. Switch frontend
Only after both new health checks work, open existing prism1 Vercel project → Settings → Environment Variables. Change Production BACKEND_URL to the actual new Express production origin (no /api suffix). Keep APP_ACCESS_KEY unchanged. Redeploy latest commit to Production. Check that the stable domain remains https://prism1-delta.vercel.app/.
Do not change the client Root Directory (client), Vite preset, or proxy routes.

## 5. Verify
Test /api/proxy?route=%2Fhealth on the stable frontend, guest dashboard, synthetic demo (expected 60/100 High risk, eight findings), History, actual public branch + PR, registered account sign-in and report persistence, tenant isolation across a separate browser session, Groq output when configured. Check Vercel usage limits; do not enable paid usage. Existing process-local concurrency counters are still per-instance; Mongo fixed-window request counters are shared, but they are not a hard spending cap. Vercel can still cold-start and quotas may cause delays. Keep request payloads within function limits.

## 6. Retire old services only after acceptance
Keep Render services until all acceptance checks pass. If the new backend fails, restore previous frontend BACKEND_URL=https://prism-api1.onrender.com and redeploy. Restore no secrets from chat. Once verified, suspend or remove Render services only if you no longer need rollback.
