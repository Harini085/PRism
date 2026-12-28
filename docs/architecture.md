# Architecture and data flow

## Services

- **client**: React Router pages, REST API client, Recharts distribution, responsive CSS/Tailwind.
- **server**: Express API, request validation, GitHub fetches, shared-key gateway, report storage.
- **analyzer**: FastAPI, structured Pydantic inputs, unified diff location mapping, line rules, Tree-sitter AST metrics, weighted score, Groq optional summary.
- **storage**: Mongoose Analysis model; local JSON fallback for zero-account development.

## Analysis sequence

1. User submits a repository URL and PR number or requests the synthetic fixture.
2. Express validates the public repository; uses the fixed GitHub API host and encodes path components.
3. Express retrieves metadata and up to three pages of files. It prioritizes supported changed source and caps analysis to 30 files, fetching full source for up to 12.
4. FastAPI authenticates the internal request and extracts only added lines with destination-side line numbers.
5. Pattern checks emit rule ID, category, severity, file and line, plus trusted remediation text. For complete valid source, Tree-sitter checks functions touched by additions.
6. The deterministic scoring engine combines five capped factors. No LLM output can set the risk score.
7. Optional Groq call receives only unique trusted rule descriptors and computed risk, never repository identifiers, source, raw patches or sensitive match contents. The model output is parsed and restricted to known rule IDs.
8. Express persists metadata, findings, score, coverage and recommendation text — not raw code. React retrieves reports on demand.

## Coverage and security model

Unsupported languages, absent/truncated patches, skipped full source, removed files, metadata limits and finding limits are disclosed. A finding is a potential issue, not proof of exploitability. Use conventional code review and dedicated security testing before trusting a PR.

Public server access should use APP_ACCESS_KEY. The internal analyzer requires ANALYZER_API_KEY; do not place either secret in a build-time Vite environment variable. CORS is not authentication. Rate limiting is basic, in-memory and per-IP; this is not a production multi-tenant system.
