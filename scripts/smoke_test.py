"""Run only against a local development backend with both services started."""
import json
import urllib.request

BASE="http://localhost:5000/api"
def call(path,method="GET",body=None):
    request=urllib.request.Request(BASE+path,method=method,
        data=json.dumps(body).encode() if body is not None else None,
        headers={"Content-Type":"application/json"})
    with urllib.request.urlopen(request,timeout=60) as response:
        return response.status,json.loads(response.read()) if response.status!=204 else None

print("Health:",call("/health")[1])
status,report=call("/analyze","POST",{"demo":True})
report_id=report["_id"]
try:
    assert status==201 and report["totalFindings"]>=5
    assert report["analysisCoverage"]["astFilesScanned"]==2
    assert "FAKE_DEMO_TOKEN" not in json.dumps(report)
    assert call("/analyses/"+report_id)[1]["_id"]==report_id
    assert call("/stats")[1]["total"]>=1
    assert any(x["_id"]==report_id for x in call("/analyses")[1])
    print("Analysis:",report["riskScore"],report["riskLevel"],"findings:",report["totalFindings"])
finally:
    assert call("/analyses/"+report_id,"DELETE")[0]==204
print("PASS: analyzed, persisted, listed, retrieved, scored, removed.")
