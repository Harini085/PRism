# PRism 1.2 — account update (Windows)

1. Stop the three running local services (Ctrl+C in each terminal).
2. Back up your project, then extract the ZIP directly into your existing repository
   root, the folder containing analyzer, client and server. Allow replacement of
   existing source files. Do not overwrite or delete your real .env files.
3. The dependency pins have not changed. If dependencies are already installed
   as in 1.1 you can restart without reinstalling. Otherwise run scripts/setup.ps1
   as described in README.
4. Confirm server/.env still contains MONGODB_URI for persistent accounts,
   SESSION_SECRET, SESSION_TTL_HOURS, APP_ACCESS_KEY, ANALYZER_URL and
   ANALYZER_API_KEY. Keep all values private. client/.env retains BACKEND_URL and
   the same APP_ACCESS_KEY. analyzer/.env retains the existing analyzer and Groq
   configuration. No additional account-service secrets are required.
5. Open a PowerShell terminal at the repository root:
   ```powershell
   powershell -ExecutionPolicy Bypass -File .\scripts\start.ps1
   ```
6. Open http://localhost:5173. The default view is a guest workspace. Click
   Register or Sign in at the top. On mobile, open Sign in, then Create an account.
   Continue as guest returns to the dashboard without registering.
7. Register with a name, email and password of at least 15 characters. Run a demo
   and check History. Sign out: guest history should be empty. Sign in again with
   the same email and password: your account's saved report should reappear.
8. In a separate incognito window, register a second test account and verify
   that it cannot see the first account's reports, even with their direct URLs.
9. Test your public repository's main branch and a real PR. The analyzer is unchanged.
10. Run server npm test, client npm run build and analyzer unittest before committing.
    Verify Git status and never stage actual .env files. Deploy Express first, then
    the existing Vercel client. See docs/deployment.md.

## Expected data behavior

- Guest: temporary reports expire server-side after the session duration (24 hours
  by default). Guest reports do not transfer into account history; export them before
  signing in if you want to keep a copy.
- Registered account: saved reports persist in MongoDB across sign-outs and server
  restarts until deleted. Login sessions expire after the configured duration or
  logout, and account history is accessible after signing in again.
- Without MONGODB_URI, development-only reports and users are in RAM. Restarting
  the server clears them; do not use this mode for deployed accounts.
- User and AccountSession models create their collections/indexes through Mongoose.
  The existing Analysis collection is reused. Older guest reports are not modified
  or copied. Legacy unscoped history stays hidden.
- There is no email verification, recovery/reset, account deletion or enterprise
  identity provider integration in this release. A valid email format is required,
  but ownership of that email address is not verified. Confirm your own production
  database behavior before inviting other users.
