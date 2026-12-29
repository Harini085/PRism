# Deployment guide — upgrade of the existing PRism portfolio

PRism 1.2 maintains the three existing services: Vercel (React + Node proxy),
Render Express API, Render Python analyzer, and MongoDB Atlas. The source package
does not deploy to any account. Confirm your existing free-tier eligibility and
limits; do not enable paid usage. Node/Python dependency versions are preserved.

## 1. Apply the update

1. Back up your existing local repo and check `git status --short`. Commit or stash any unrelated changes.
2. Extract the updated ZIP **into the existing Git repository root** (the folder
   containing `client`, `server`, and `analyzer`). It contains no actual `.env`,
   `.git`, node_modules, or Python virtual environment. Preserve your own local
   environment files and make sure Git ignores them.
3. Check `git diff --stat` and run the tests in README. Do not commit secrets.

## 2. Configure the existing Render services before deploying the new code

On the Python service (`https://prism-54cd.onrender.com` in the original deployment):
keep `ANALYZER_API_KEY`, `GROQ_API_KEY`, `GROQ_MODEL`, and `PYTHON_VERSION` unchanged.
Root `analyzer`, build `pip install -r requirements.txt`, start
`uvicorn main:app --host 0.0.0.0 --port $PORT`, health path `/health`.

On the Express service (`https://prism-api1.onrender.com` in the original deployment):

| Key | Value |
|---|---|
| NODE_ENV | production |
| NODE_VERSION | Keep your current compatible Node version |
| MONGODB_URI | Keep your Atlas URI |
| GITHUB_TOKEN | Keep your limited read-only GitHub token |
| ANALYZER_URL | https://prism-54cd.onrender.com |
| ANALYZER_API_KEY | Exact existing Python analyzer key |
| APP_ACCESS_KEY | Keep the existing strong random key (at least 32 characters) |
| SESSION_SECRET | Keep the existing different, strong random key (at least 32 characters) |
| SESSION_TTL_HOURS | 24 |

Generate each random secret separately with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.
Copy the output privately to the appropriate environment field. Do not share it.
If upgrading from 1.1, retain existing keys. For an older version that exposed the application key in browser sessionStorage, rotate it and coordinate the replacement on Vercel and Render. No new environment variables are needed for account authentication. Mongoose initializes the User and AccountSession collections and new report indexes at startup.
Keep the Render root `server`, build command `npm ci`, start command `npm start`,
health path `/api/health`. The old CLIENT_URL and TRUST_PROXY variables are no
longer used; the browser communicates with a same-origin proxy.

## 3. Vercel configuration

In the existing project (stable domain `https://prism1-delta.vercel.app`):

- Root directory: `client`
- Framework preset: Vite; build: `npm run build`; output: `dist`
- Add two **server-side** environment variables in Production:
  - `BACKEND_URL=https://prism-api1.onrender.com` (no `/api` suffix)
  - `APP_ACCESS_KEY` = exact same key set on Express
- Remove obsolete `VITE_API_URL` (the new frontend does not read it).
- Do not add MONGODB_URI, GITHUB_TOKEN, SESSION_SECRET, ANALYZER_API_KEY or
  GROQ_API_KEY to Vercel. Do not prefix any private variable with VITE_.
- Confirm the project is attached to the Git repository you actually push
  (the original `Harini085/PRism`, not a stale imported clone). Enable Fluid
  compute; the proxy is configured for a maximum duration of 300 seconds.
  See https://vercel.com/docs/functions/configuring-functions/duration.

Save variables and push the upgraded code to the linked Git repository. For a 1.1 upgrade, Python is unchanged. Deploy Express first, frontend last. If the services auto-deploy together,
wait until all three are ready. Use the latest deployment in each service.
A temporary error during staggered deployment or free-tier wake-up is possible.

## 4. Test on the stable domain

1. Confirm `https://prism-54cd.onrender.com/health` and
   `https://prism-api1.onrender.com/api/health` return OK (MongoDB storage).
2. Open the Vercel production domain. Settings/access-key popup should be gone.
3. Run the demo. Reload its report: same session remains accessible.
4. Open a **new incognito browser context**. Dashboard and History start empty;
   the report's URL from the first browser returns not found.
5. In New Analysis, enter a public repository URL and select its default or
   another available branch. Run analysis. Verify file coverage and findings.
6. Switch to Pull request mode and analyze a known public PR.
7. Register a test account, run a demo, sign out and sign in again; verify the saved report returns. Register a different account in a separate browser context and confirm it cannot see the first account’s report.
8. Verify Groq output if configured and check Atlas/Render/Vercel usage.

## Data and capacity behavior

The signed, HttpOnly, Secure, SameSite=Strict cookie has no persistent expiry
attribute; the server rejects it after 24 hours by default even if the browser
restores its previous session. Same-browser tabs intentionally share a session,
while different browser profiles do not. Guest MongoDB reports are scoped to a hashed anonymous session ID and expire with the session. Account reports are instead scoped to the authenticated account ID and remain available after logout and re-login. Account login sessions expire after 24 hours by default and can be revoked at logout. TTL indexes perform eventual deletion of guest reports and expired login records. Guest history is not migrated to accounts. Unscoped legacy
reports remain in the database but are not accessible through the new app.
They can be separately archived or removed by the database owner if desired.

Public anonymous access shares your free GitHub, Groq and hosting quotas. The
backend has process-local per-session/global request budgets, a daily analysis
budget and a 3-analysis concurrency cap. These counters reset when Render
restarts and are not a distributed billing or production abuse-control system.
Review usage and restrict public access if needed. Avoid artificial keep-alives.
