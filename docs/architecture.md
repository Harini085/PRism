# Architecture and data flow

```mermaid
flowchart LR
    U[Visitor browser] --> A[React / Vite: same-origin API]
    A --> P[Vercel Node proxy / Vite development proxy]
    P -->|Server-only APP_ACCESS_KEY| B[Express session gateway]
    B --> C[GitHub public REST API]
    B -->|ANALYZER_API_KEY| D[FastAPI analyzer]
    D --> E[PR diff rules or branch full-file rules]
    D --> F[Tree-sitter]
    E --> G[Mode-specific risk score]
    F --> G
    G --> H[Optional Groq guidance]
    H --> B
    B --> I[(MongoDB users, account sessions and scoped reports)]
```

## Guest and account tenant boundary

The frontend bootstraps `POST /session` once per page load. A new visitor
receives an opaque, HMAC-signed session cookie containing a random identifier
and server-side expiration. A valid cookie is reused on refresh. Cookie
attributes are HttpOnly, SameSite=Strict, host-only with path /api, Secure in
production, and no persistent expiration attribute. The browser never receives
APP_ACCESS_KEY, SESSION_SECRET or upstream credentials. A non-sensitive theme
preference remains in localStorage; the old saved manual key is removed.

The proxy has an explicit method/path allowlist, a JSON body limit, same-origin
browser checks and fixed configured HTTPS upstream in production. It forwards
only the PRism cookie and server-controlled access key. Express verifies the
shared service key, then validates the session, before authorizing resources.

Guest reports store a hashed session ID and expiry; queries filter on both.
Account reports store the authenticated account ID without a guest expiry.
Ownership is determined on the server, not accepted from request JSON.
Separate compound indexes support account and guest queries, while a TTL
index cleans up guest reports. Existing legacy unscoped reports remain hidden.

Registration stores only a salted scrypt password hash (N=32768, r=8, p=3).
The signed account cookie includes a signed account marker and identifies an
expiring, revocable AccountSession record. Login and registration create a
new session identifier; logout deletes that record. A revoked account token
cannot be interpreted as a guest token. Account sessions have their own TTL
index. Email is a login identifier; verification, reset and account deletion
are not included. Guest reports do not migrate to accounts. Only account
reports persist across sign-ins when MongoDB is configured.

Same-browser tabs share credentials; BroadcastChannel refreshes the workspace
after account changes in another tab. Browser-restored pages recheck identity.
Development without Atlas uses bounded report memory and temporary account
memory; all such data is lost when the process restarts.

## Analysis modes

- **Pull request:** existing metadata, added diff lines, full-source AST checks
  when available, five-factor 35/25/15/15/10 score and unchanged test indicator.
  Up to three pages, 30 changed files and 12 full source files.
- **Branch snapshot:** default branch discovered from repository metadata;
  up to three branch-list pages. The selected branch is resolved to an immutable
  commit and Git tree. Only regular, supported source blobs are considered;
  common generated/dependency paths are excluded. Up to 12 files, 180 KB per
  file and 600 KB total are scanned, in deterministic path order prioritizing
  non-test code. GitHub tree truncation, omitted source and AST limitations
  are reported. Scans real source lines without a synthetic diff. Score:
  45% security, 35% defects, 20% complexity. No change-size or test-change risk.
  An entirely unavailable source scan fails rather than returning a low score.

Neither mode executes repository code or downloads dependencies. Both produce
bounded findings and optional Groq guidance from trusted rule descriptors
only. Raw patches, source and detected secret values are not persisted or sent
to Groq. Scores are review hints, not proof that code is safe; scores from
different modes use different methodologies.

## Operational limits

GitHub fetches and analyzer warm-up are bounded. Proxy health bootstrap wakes
Render without retrying mutations. Session, branch and analysis budgets are
in-process, not durable distributed quotas; maximum three concurrent analyses
and one per account/guest workspace. Free-tier hosting cannot guarantee production availability.
