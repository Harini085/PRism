# Project state: PR Sentinel MVP 1.0

## Completed
- Monorepo, lockfiles, environment templates and Windows helper scripts.
- GitHub public API integration and bounded pagination/source retrieval.
- Diff parser, eight line rules, Tree-sitter AST checks and five-factor deterministic score.
- Optional Groq AI integration, configurable supported model, restricted inputs and output validation, robust static fallback.
- Express orchestration, MongoDB model, local JSON development persistence, health and CRUD/statistics APIs.
- Responsive React dashboard, new analysis, report, history, settings, JSON export.
- Unit/API, synthetic integration, live public PR and browser-flow validation.
- Documentation, screenshots, architecture, deployment guide.

## API contract
POST /api/analyze accepts {repositoryUrl, pullRequestNumber} or {demo:true}.
GET /api/stats, /api/analyses, /api/analyses/:id and DELETE /api/analyses/:id.
The server never stores changed source/patches. Optional APP_ACCESS_KEY gates API routes.
FastAPI POST /analyze is internal, requires matching X-Analyzer-Key.
See docs/api.md.

## Remaining (account-dependent)
- Test MongoDB Atlas connection using user's cluster and credentials.
- Test live Groq using user's free API key; verify generated status.
- Push repository and deploy under user's GitHub/Vercel/Render accounts, then verify live URLs and cross-service configuration.
- Windows scripts must be exercised on user's machine.
- Future enhancements: OAuth, webhooks, dependency analysis, cross-file context, CI merge checks, multi-user access.

## Design decisions
- Use local JSON when MongoDB is not configured, keeping the no-account demo functional.
- Do not expose public API without auth and durable storage in NODE_ENV=production.
- GitHub API and source scanning are bounded to protect free quota.
- Current Groq default is openai/gpt-oss-20b because legacy Llama model is no longer available to free/developer users; actual model availability depends on the user's account.
- Coverage warnings prevent missing or unsupported source from being treated as a complete review.
