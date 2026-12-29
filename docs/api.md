# API reference

Browser: same-origin `/api/proxy?route=<encoded path>`, e.g.
`/api/proxy?route=%2Fstats`. The Node proxy injects the private X-App-Key server-side.
Express base URL: `http://localhost:5000/api` in development. All routes other than
health require X-App-Key when configured; production requires it. No browser
direct cross-origin access is necessary.

| Method | Path | Purpose |
|---|---|---|
| GET | /health | Public service status |
| POST | /session | Establish or validate guest/account HttpOnly cookie; return current user or null |
| POST | /auth/register | Create account with name, email, password; rotate guest cookie |
| POST | /auth/login | Sign in with email and password; rotate guest cookie |
| POST | /auth/logout | Revoke account session and start fresh guest workspace |
| POST | /branches | Discover default branch and up to 300 available branches |
| POST | /analyze | Workspace-scoped new branch/PR analysis or synthetic demo |
| GET | /analyses | Current workspace's up to 500 recent reports |
| GET | /analyses/:id | Current workspace's full report |
| DELETE | /analyses/:id | Delete current session's report |
| GET | /stats | Current workspace's report statistics |

All endpoints except health/session require a valid signed session cookie.
Report IDs alone do not authorize access. Invalid/expired cookies return 401;
someone else's report ID returns 404. The response does not include sessionId, accountId,
expiry metadata, or source files. Proxy and backend responses are not cached.

Branch lookup payload:

```json
{"repositoryUrl":"https://github.com/owner/repository"}
```

Response: `{"defaultBranch":"develop","branches":["develop","feature/demo"],"complete":true}`.
A false complete flag means the discovery limit was reached.

Branch analysis payload (omitting branch lets the backend select the default):
```json
{"analysisMode":"branch","repositoryUrl":"https://github.com/owner/repository","branch":"develop"}
```

PR analysis (existing payload without analysisMode is also supported):
```json
{"analysisMode":"pr","repositoryUrl":"https://github.com/owner/repository","pullRequestNumber":123}
```

Synthetic demo: `{"demo":true}`.

Success: HTTP 201. Branch reports include branch, pinned headSha, branchUrl,
discovered and eligible file counts, findings, numerical heuristic risk, and
coverage; they do not include PR change metrics. PR reports keep previous fields.

Errors: 400 invalid input, 401 missing/expired session or service key, 403
nonpublic or cross-origin request, 404 unavailable resource or session report,
422 no usable branch source, 429 rate/concurrency limit, 502 upstream protocol
error, 503 temporary upstream failure. No retry of mutations is automatic.

Internal Python service: GET /health; POST /analyze with X-Analyzer-Key.
Analysis mode pr uses change counts, patches and optional complete source.
Branch mode uses actual file source, branch file discovery counts and no PR
change metrics. Neither the analyzer key nor the Python endpoint is exposed
as a browser credential.

## Account API

Register with JSON containing name, email and password. Sign in with email and password. Logout uses an empty JSON object. Both sign-in and registration require an existing guest session and return a public user profile (id, name, email), never the password or hash. Account login expiration is separate from persistent report history. Registration requires 15–128 password characters and a valid email identifier; no email verification/reset is implemented. Logout revokes the server-side account session. Guest reports are not transferred.
