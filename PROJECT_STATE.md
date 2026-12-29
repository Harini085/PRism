# Project state: PRism 1.2

## Upgraded
- Optional email/password registration and sign-in with guest mode.
- MongoDB users and revocable login sessions; private persistent account reports.
- Existing guest behavior retained; no new environment variables.
- Glass-themed auth pages and sign-out in header; account changes refresh the workspace.
- No email verification, password reset or account deletion in this MVP.
- Anonymous temporary sessions: signed HttpOnly cookies, fixed 24-hour default
  expiry, session-scoped reports, dashboard and history; no manual access key.
- Same-origin Vercel and Vite Node proxy with server-only application key.
- MongoDB compound session index and TTL index; development memory store.
  Legacy unscoped reports are preserved but hidden from visitors.
- Public repository branch discovery, default selection, search and branch
  snapshot analysis pinned to a commit; PR analysis remains available.
- Separate branch scoring and explicit scan coverage; retained PR risk rules,
  Groq fallback, prism design, theme toggle and analyzer cold-start handling.
- Existing dependency and lockfile versions retained.

## Verification and deployment
See docs/validation.md for this release's local checks and docs/deployment.md for
manual migration of the existing Render, Vercel and Atlas deployment.
No live service or Git remote was changed by this package. Test live GitHub,
Atlas, Groq and hosting with the owner's credentials after deploying.
