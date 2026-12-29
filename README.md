# PRism

**AI-assisted branch and pull request risk analysis — review source before merging.**

A portfolio-grade local-first MVP combining a React dashboard, Express REST API, optional MongoDB persistence, Python FastAPI microservice, Tree-sitter syntax analysis and optional Groq recommendations.

## Features

- Submit a public GitHub repository URL; automatically select the default branch or choose another. Pull request analysis remains optional.
- Register, sign in, sign out or continue as a guest. Each account has private persistent report history with MongoDB; guests have isolated temporary workspaces without an access-key popup.
- Fetch PR metadata, paginated changed files, available unified patches and bounded full source.
- Identify potential security defects, unsafe calls, bare exception handlers, empty catch blocks and debug output on added lines.
- Analyze changed Python and JavaScript functions using Tree-sitter.
- Generate a reproducible, five-factor heuristic score.
- Generate optional Groq explanations from trusted rule metadata (no raw repository code or credential values transmitted).
- View saved reports, search/filter history, export JSON and delete reports.
- Run a synthetic no-account demo through the same real analysis pipeline.
- Store reports in MongoDB Atlas when configured, otherwise use bounded in-memory storage for development.

## Architecture

```mermaid
flowchart LR
    A[React / Vite] --> P[Same-origin Node proxy]
    P --> B[Express session gateway]
    B --> C[GitHub REST API]
    B --> D[FastAPI analyzer]
    D --> E[Diff rules]
    D --> F[Tree-sitter]
    E --> G[Risk engine]
    F --> G
    G --> H[Optional Groq guidance]
    H --> B
    B --> I[(MongoDB users, account sessions and scoped reports)]
```

## Quick start on Windows (VS Code)

Prerequisites: Node.js 24 (matches the existing deployment), npm, Python 3.11 or 3.12, and Git if you want to publish the code. No cloud credentials required for the local demo. Install from official websites if needed.

1. Extract the ZIP and open the project folder in VS Code.
2. Open a PowerShell terminal inside that folder.
3. Run:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\setup.ps1
powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1
```

The execution policy override applies to the launched process only. The scripts create missing local .env files, install pinned dependencies, configure a matching analyzer key, and start three separate terminal windows. If setup fails, the manual steps below let you identify the affected service.

4. Open **http://localhost:5173**.
5. Choose **New analysis → Run demo analysis**.
6. A real synthetic review should return **60/100 High risk, eight findings** with the provided fixture and rule version. AI guidance is optional, and does not change the score.

Close the three terminal windows when done.

### Manual setup

Create files from the three `.env.example` templates. The `ANALYZER_API_KEY` must be identical in the Express and analyzer environments. Use a random key rather than the example.

**Terminal 1 — Python** (PowerShell):

```powershell
cd analyzer
Copy-Item .env.example .env    # only if .env doesn't already exist
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8000
```

**Terminal 2 — Express** (from project root):

```powershell
cd server
Copy-Item .env.example .env    # only if .env doesn't already exist
npm.cmd ci
npm.cmd start
```

**Terminal 3 — Frontend** (from project root):

```powershell
cd client
Copy-Item .env.example .env    # only if .env doesn't already exist
npm.cmd ci
npm.cmd run dev
```

Linux/macOS: use `cp .env.example .env`, `python3 -m venv .venv`, `.venv/bin/python`, and `npm ci` without the Windows suffix.

## Optional external integrations

| Location | Variable | Purpose |
|---|---|---|
| server/.env | GITHUB_TOKEN | Optional read-only token for higher API quota. The API rejects private repositories. |
| server/.env | MONGODB_URI | MongoDB connection string. If blank, reports use a temporary in-memory development store. |
| server/.env | ANALYZER_URL | FastAPI URL, normally http://localhost:8000. |
| both backend and analyzer | ANALYZER_API_KEY | Shared internal key, never expose in frontend. |
| analyzer/.env | GROQ_API_KEY | Optional Groq key. |
| analyzer/.env | GROQ_MODEL | Select an available model from your account. Default is configurable. |
| server/.env and client/.env (Node-only) | APP_ACCESS_KEY | Matching server-to-server key. Blank allowed locally; production requires a strong random value. |
| server/.env | SESSION_SECRET | Separate random signing key; required in production. Blank locally generates a fresh key on restart. |
| server/.env | SESSION_TTL_HOURS | Sign-in session and guest report expiry (default 24 hours). |
| client/.env (Node-only) | BACKEND_URL | Backend base URL, normally http://127.0.0.1:5000; no /api suffix. |

Restart affected services after changing configuration. The frontend uses the same-origin Vite or Vercel Node proxy. No access key is entered into or sent to browser JavaScript. Visitors automatically receive a temporary HttpOnly guest cookie. Register or sign in to save personal reports across visits; registered reports do not expire with the session. Guest reports expire after 24 hours by default, and are not transferred when signing in. Sign-out revokes the account session and creates a fresh guest workspace. Only the non-sensitive color-theme preference is stored in localStorage. For cloud setup, see [deployment guide](docs/deployment.md).

Never include credentials in screenshots, Git commits, public issues, chat messages or frontend Vite variables.

## Risk score

All factors are normalized to 0–100. Rule findings contribute Critical=100, High=55, Medium=25, Low=8 points per category, capped at 100.

`score = round(0.35 × security + 0.25 × defects + 0.15 × complexity + 0.15 × changeSize + 0.10 × testIndicators)`

- Change size: bounded score based on additions, deletions and file count.
- Testing indicator: absence of visible changed test files increases risk only when file metadata is complete and supported source has changed. Unknown indicators contribute zero and are identified, so the result may underestimate risk.
- Low 0–25; Medium 26–50; High 51–75; Critical 76–100.

Branch analysis instead uses `round(0.45 × security + 0.35 × defects + 0.20 × complexity)`; it scans supported files at a pinned commit, not PR changes. Branch and PR scores use different methodologies.

This is a transparent heuristic, not a learned model, probability estimate or guarantee of security. No real test coverage, runtime behavior or whole-repository dependency graph is measured.

## Tests

```powershell
cd server
npm.cmd test
cd ../analyzer
.\.venv\Scripts\python.exe -m unittest discover -s tests -v
cd ../client
npm.cmd run build
```

With all three local services running (including Vite port 5173), run from the root:

```powershell
py -3 scripts/smoke_test.py
```

The smoke test creates a synthetic report, verifies report/storage/stats endpoints, checks another session cannot see or delete it, then removes that report only.

## Documentation

- [Architecture and data flow](docs/architecture.md)
- [API contracts](docs/api.md)
- [Free-tier deployment guide](docs/deployment.md)
- [Validation report](docs/validation.md)
- [Project state](PROJECT_STATE.md)

## Screenshots

Earlier-version sample dashboard (synthetic report; before anonymous sessions and branch selection):

![Dashboard](docs/screenshots/dashboard.png)

[Updated branch selection (local fixture)](docs/screenshots/branch-selection.png) · [Updated branch report (local fixture)](docs/screenshots/branch-report-fixture.png) · [Earlier new analysis](docs/screenshots/new-analysis.png) · [Report](docs/screenshots/report.png) · [History](docs/screenshots/history.png) · [Mobile dashboard](docs/screenshots/mobile.png)

## Known limitations

- Python and JavaScript only; line rules are conservative heuristics and can generate false positives. No arbitrary repository code is executed.
- Up to 300 file metadata entries, 30 files forwarded for scan, 12 full source files, bounded individual patch/source lengths; reports show partial or unsupported coverage. Removed lines are not analyzed. Tree-sitter is used only for valid complete sources.
- GitHub may omit patches or limit API requests. Large changes can return partial findings.
- AI is advisory; Groq receives rule descriptions, not repository source code, and may be disabled or unavailable.
- In-memory storage is for single-process development; MongoDB is required for production. Sessions and guest reports expire; account reports remain in MongoDB until deleted. Dashboard summarizes at most 500 reports in the current workspace.
- Authentication uses a normalized email (not verified), 15–128-character passwords with individually salted scrypt hashes, and revocable server-side account sessions. Email verification, password reset and account deletion are not implemented in this MVP. Rate/concurrency limits are per process and reset on restart.
- Branch scans are bounded to 12 files (600 KB total); unsupported or excluded paths are not scanned. There is no whole-repository guarantee.
- OAuth, private repositories, webhook-triggered reviews, historical ML training, dependency CVEs and automated merge checks are future work.
- Public deployment requires your accounts, own credentials and plan limits; no cloud service is provisioned by the source package.

## Resume-ready description (only claim after testing your deployed integrations)

**PRism — AI-Assisted Repository and Pull Request Risk Analyzer**  
React, Express, MongoDB, Python, FastAPI, Tree-sitter, Groq, GitHub REST API

- Built an explainable pull-request review pipeline combining GitHub REST data, static analysis and weighted code-risk scoring.
- Developed Python analysis and Node.js API services, integrating optional generative AI for actionable remediation guidance.
- Designed a responsive React dashboard with report history, severity filters, coverage indicators and JSON exports.

Check the repository license before redistributing.
