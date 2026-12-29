import os, secrets
from dotenv import load_dotenv
from fastapi import FastAPI, Header, HTTPException
from schemas import AnalysisRequest
from diff import added_lines
from rules import scan_lines, language_for
from syntax_analysis import ast_scan, PARSERS
from risk_engine import calculate, calculate_branch
from ai_service import recommendations

load_dotenv()
app = FastAPI(title="PRism Analyzer", version="1.1.0", docs_url=None, redoc_url=None, openapi_url=None)

@app.get("/health")
def health():
    return {"status":"ok","treeSitterLanguages":list(PARSERS),"aiConfigured":bool(os.getenv("GROQ_API_KEY"))}

@app.post("/analyze")
async def analyze(request: AnalysisRequest, x_analyzer_key: str = Header(default="")):
    expected = os.getenv("ANALYZER_API_KEY", "")
    if not expected or not secrets.compare_digest(expected, x_analyzer_key):
        raise HTTPException(status_code=401, detail="Unauthorized analysis request")
    snapshot = request.analysisMode == "branch"
    findings = []
    scanned = ast_count = unsupported_changed = removed_changed = 0
    incomplete = []
    missing_source = []
    source_changed = False
    for file in request.files:
        lang = language_for(file.filename)
        if not lang:
            if snapshot:
                missing_source.append(file.filename)
            else:
                unsupported_changed += int(file.additions > 0 or file.deletions > 0)
            continue
        if snapshot:
            if file.source is None:
                missing_source.append(file.filename)
                continue
            # All lines in the pinned source snapshot; no artificial diff or change counts.
            lines = list(enumerate(file.source.split("\n"), start=1))
            scanned += 1
            findings.extend(scan_lines(file.filename, lines))
            results, covered = ast_scan(file.filename, lang, file.source, None)
            findings.extend(results)
            ast_count += int(covered)
            continue
        if file.status == "removed":
            removed_changed += 1
            continue
        if file.additions or file.deletions:
            source_changed = True
        lines = added_lines(file.patch)
        if file.additions and len(lines) < file.additions:
            incomplete.append(file.filename)
        if lines:
            scanned += 1
            findings.extend(scan_lines(file.filename, lines))
            results, covered = ast_scan(file.filename, lang, file.source, {n for n, _ in lines})
            findings.extend(results)
            ast_count += int(covered)
    if snapshot and not scanned:
        raise HTTPException(status_code=422, detail="No supported branch source could be scanned")
    order = {"Critical":0,"High":1,"Medium":2,"Low":3}
    findings.sort(key=lambda f: (order[f["severity"]], f["file"], f["line"], f["ruleId"]))
    if snapshot:
        score, level, breakdown = calculate_branch(findings)
        partial = (not request.metadataComplete or scanned < request.branchEligibleFiles
                   or ast_count < scanned or bool(missing_source) or len(findings) > 250)
    else:
        score, level, breakdown = calculate(findings, request.additions, request.deletions, request.changedFiles,
                   request.testFilesChanged, source_changed, request.metadataComplete)
        partial = bool(incomplete or not request.metadataComplete or len(request.files) < request.changedFiles
                       or ast_count < scanned or unsupported_changed or removed_changed or len(findings) > 250)
    ai = await recommendations(findings, score, level)
    return {"riskScore":score,"riskLevel":level,"riskBreakdown":breakdown,
            "findings":findings[:250],"totalFindings":len(findings),
            "analysisCoverage":{
                "filesReceived":len(request.files), "filesScanned":scanned, "astFilesScanned":ast_count,
                "incompletePatchFiles":incomplete, "missingSourceFiles":missing_source,
                "metadataComplete":request.metadataComplete, "supportedLanguages":["Python","JavaScript"],
                "testIndicatorKnown":not snapshot and request.testFilesChanged is not None,
                "unsupportedChangedFiles":unsupported_changed, "removedFiles":removed_changed,
                "partial":partial
            }, **ai}
