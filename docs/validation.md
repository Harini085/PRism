# Validation report

This records actual local checks performed against the source package. Results reflect the development test environment (Node 24, Python 3.12); the Windows helper scripts were authored but not executed on a Windows machine.

| Check | Result |
|---|---|
| Node unit tests | 4/4 passed |
| Python unit/API tests | 7/7 passed (both Tree-sitter dependencies installed) |
| React production build | Passed; chart/react code split |
| Synthetic end-to-end analysis | Passed, 60/100 High, 8 findings, 2 of 2 files scanned by Tree-sitter |
| API report storage, stats, list, read, delete | Passed using local JSON |
| Live GitHub retrieval | Passed |
| Live public PR end-to-end | Passed: expressjs/express PR #7667, 1 file, 1 file scanned with AST, 0 flagged patterns, 10/100 Low at time of test |
| Browser flow | Passed desktop navigation, new analysis, synthetic report, history search and risk filter |
| Responsive flow | Passed at 390px viewport with no document horizontal overflow and functioning mobile navigation |
| Groq sanitized request and failure | Passed with mocked API responses |
| Live Groq | Not tested; needs user's API key |
| MongoDB Atlas connection and cloud persistence | Configured integration, not tested; needs user's URI |
| Vercel and Render deployment | Deployment instructions supplied; not deployed |

Synthetic demo includes deliberately fake credential values; report storage and the Groq request omit them. The demo is clearly labeled inside the application. Actual screenshots are in docs/screenshots/ and use the demo only. A low score or zero findings does not establish that code is safe.

Reproduce Node/Python checks and the local API smoke test using the README. External PR content can change; the live result is a point-in-time observation, not a benchmark.
