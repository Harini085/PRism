"""Run against the development Vite proxy, Express and FastAPI, with cookies."""
import json
import http.cookiejar
import urllib.parse
import urllib.request
import urllib.error

BASE = "http://localhost:5173/api/proxy?route="
def new_visitor():
    opener = urllib.request.build_opener(urllib.request.HTTPCookieProcessor(http.cookiejar.CookieJar()))
    def call(path, method="GET", body=None):
        req = urllib.request.Request(BASE + urllib.parse.quote(path, safe=""), method=method,
            data=json.dumps(body).encode() if body is not None else None,
            headers={"Content-Type":"application/json"})
        try:
            with opener.open(req, timeout=280) as resp:
                return resp.status, json.loads(resp.read()) if resp.status != 204 else None
        except urllib.error.HTTPError as err:
            return err.code, json.loads(err.read())
    assert call("/session","POST",{})[0] == 200
    return call

a, b = new_visitor(), new_visitor()
assert a("/stats")[1]["total"] == 0 and b("/stats")[1]["total"] == 0
status, report = a("/analyze","POST",{"demo":True})
assert status == 201, report
report_id = report["_id"]
try:
    assert report["totalFindings"] >= 5
    assert report["analysisCoverage"]["astFilesScanned"] == 2
    assert "FAKE_DEMO_TOKEN" not in json.dumps(report)
    assert "sessionId" not in report and "expiresAt" not in report
    assert a("/analyses/"+report_id)[1]["_id"] == report_id
    assert a("/stats")[1]["total"] == 1
    assert b("/stats")[1]["total"] == 0
    assert b("/analyses/"+report_id)[0] == 404
    assert b("/analyses/"+report_id,"DELETE")[0] == 404
    assert len(a("/analyses")[1]) == 1 and b("/analyses")[1] == []
    print("Analysis:", report["riskScore"], report["riskLevel"], "findings:", report["totalFindings"])
finally:
    assert a("/analyses/"+report_id,"DELETE")[0] == 204
print("PASS: actual analyzer, storage, proxy, isolated stats/history, read and delete.")
