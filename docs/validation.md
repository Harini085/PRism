# Validation — PRism 1.1

Validated from the user-provided commit 25c4b2e source archive. Package and lockfile
versions were preserved byte for byte.

| Check | Result |
|---|---|
| Node unit/integration tests | 9 passed (including real Express + proxy with separate cookies, cross-session read/delete denial, branch pagination, pinned commit, file caps) |
| Python unittest | 10 passed (existing diff/AST/AI fallback tests plus branch line mapping, scoring and absent-source validation) |
| React production build | Passed with the uploaded Vite version |
| Server-only secret canaries | Absent from built browser assets |
| Client npm audit | 0 known vulnerabilities at validation time |
| Server npm audit | 0 known vulnerabilities at validation time |
| Python pip-audit against requirements.txt | 0 known vulnerabilities at validation time |
| Local headless browser | Passed: actual frontend, Vite proxy, Express and FastAPI, fixture branch metadata/source; default branch selection, alternate branch analysis, full report, refresh, private history, cross-session denial, PR-mode selection, actual demo analysis, HttpOnly cookie, no sessionStorage |
| Live public GitHub REST API (no token) + real local Python analyzer | Passed: Harini085/PRism default main, 12 files scanned / 12 AST, 3 findings, score 20, partial coverage; expressjs/express PR #7665, 3 files scanned, 6 findings, score 17. These results reflect the tested commit/PR state, not permanent expected scores. |
| Real MongoDB Atlas, Groq credentials, live Vercel and Render | Not retested in this package; require the owner's deployed environment |

Browser test used a mocked public-repository lookup with synthetic code. A
separate integration test used the live public GitHub REST API and real analyzer. The underlying Python analyzer and UI were real. The branch
screenshots in docs/screenshots/branch-selection.png and
docs/screenshots/branch-report-fixture.png show the synthetic local test.
Earlier-version screenshots are retained as historical reference. A successful
dependency audit does not prove the application secure or free of defects.

Session-scoping integration tests used the development in-memory store. In
production the same scoped store functions use MongoDB filters and a TTL index.
Confirm actual Atlas operations after deploying. No real keys or database URI
were used in local validation. The free-tier rate counters are in process and
reset when the service restarts.

The installed Starlette test client emitted a deprecation warning about httpx;
all tests still passed and pinned dependencies were not changed.

## PRism 1.2 account upgrade

- Node tests: 12 passed, including salted password hashes, signed account-token
  marker validation, registration, invalid/duplicate account input, account vs
  guest separation, cross-account read/delete denial, revoked-cookie rejection,
  logout and re-login with saved history through the actual proxy and Express.
- Python: 10 tests passed, with the existing Starlette test-client deprecation
  warning. The analyzer source and dependency pins were unchanged.
- Vite production build passed.
- A separate local end-to-end API integration used actual Express, same-origin
  proxy and real FastAPI analyzer: registered an account, analyzed the built-in
  demo (8 findings, score 60), logged out, observed empty guest history, signed
  in again and retrieved the saved report.
- Account tests used development in-memory storage. Real Atlas account persistence
  across server restarts, live cloud deployment and browser rendering of the new
  screens were not verified in this release. Previous 1.1 browser validation and
  audit results above are historical, not repeated claims for 1.2.
