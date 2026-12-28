# API reference

Base URL: http://localhost:5000/api

Use Content-Type: application/json. If APP_ACCESS_KEY is configured, all routes except health require X-App-Key.

| Method | Path | Purpose |
|---|---|---|
| GET | /health | API status and storage mode |
| POST | /analyze | Synchronous new analysis |
| GET | /analyses | Up to 500 recent report summaries |
| GET | /analyses/:id | Full stored report |
| DELETE | /analyses/:id | Delete stored report |
| GET | /stats | Aggregate summaries for recent reports |

Analysis request:

```json
{"repositoryUrl":"https://github.com/owner/repository","pullRequestNumber":123}
```

Or synthetic demo:

```json
{"demo":true}
```

Success: HTTP 201, complete persisted report including _id, createdAt, repository, pullRequestNumber, riskScore, riskLevel, riskBreakdown, totalFindings, findings, analysisCoverage, aiStatus, aiSummary and aiRecommendations.

A finding contains ruleId, category, severity, title, file, line, recommendation. Raw snippets are intentionally excluded.

Errors use an object with an error message. Standard statuses: 400 input, 401 key, 403 private/nonpublic repo, 404 missing repo/PR/report, 429 API/rate limit, 502 upstream error, 503 analyzer unavailable.

Internal Python service:
- GET /health (reports available Tree-sitter languages and whether Groq is configured)
- POST /analyze using X-Analyzer-Key. Body: files array (filename, status, additions, deletions, patch, source), additions, deletions, changedFiles, testFilesChanged, metadataComplete. The internal endpoint is not for direct browser access.

**Example PowerShell with local services started:**

```powershell
Invoke-RestMethod -Uri http://localhost:5000/api/analyze -Method Post -ContentType "application/json" -Body '{"demo":true}'
```
