import os
import json
import httpx
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from diff import added_lines
from rules import scan_lines
from risk_engine import calculate
from syntax_analysis import PARSERS, ast_scan
from main import app
from ai_service import recommendations

class TestAnalyzer(unittest.TestCase):
    def test_diff_line_mapping(self):
        self.assertEqual(added_lines("@@ -3,3 +4,4 @@\n same\n-old\n+new\n+extra\n next\n@@ -30 +32 @@\n-x\n+y"),[(5,"new"),(6,"extra"),(32,"y")])
    def test_detects_and_redacts(self):
        findings=scan_lines("x.py",[(7,"password = 'FAKE_SECRET_TEST'"),(8,"eval(data)"),(9,"# eval(comment)")])
        self.assertEqual(len(findings),2)
        self.assertNotIn("FAKE_SECRET_TEST",str(findings))
        self.assertEqual(findings[0]["line"],7)
    def test_risk_boundaries(self):
        self.assertEqual(calculate([],0,0,0,True,False)[:2],(0,"Low"))
        all_findings=[{"category":category,"severity":"Critical"} for category in ["Security","Defect","Complexity"]]
        self.assertEqual(calculate(all_findings,1000,0,10,False,True)[:2],(100,"Critical"))
        self.assertIsNone(calculate([],0,0,1,None,True,False)[2]["testIndicators"])
    @unittest.skipUnless("python" in PARSERS,"Tree-sitter dependencies not installed")
    def test_ast_scan(self):
        source="def f():\n"+"\n".join("    x = 1" for _ in range(65))
        findings,ran=ast_scan("x.py","python",source,{10})
        self.assertTrue(ran)
        self.assertEqual(findings[0]["ruleId"],"CMP001")
        self.assertEqual(findings[0]["line"],10)
    @patch.dict(os.environ,{"ANALYZER_API_KEY":"test-key","GROQ_API_KEY":""})
    def test_api(self):
        client=TestClient(app)
        payload={"files":[{"filename":"a.py","additions":1,"patch":"@@ -0,0 +1 @@\n+eval(value)","source":"eval(value)"}],"additions":1,"deletions":0,"changedFiles":1,"testFilesChanged":False}
        self.assertEqual(client.post("/analyze",json=payload).status_code,401)
        response=client.post("/analyze",json=payload,headers={"X-Analyzer-Key":"test-key"})
        self.assertEqual(response.status_code,200)
        result=response.json()
        self.assertEqual(result["findings"][0]["ruleId"],"SEC002")
        self.assertEqual(result["aiStatus"],"not_configured")
        self.assertEqual(result["analysisCoverage"]["astFilesScanned"],int("python" in PARSERS))


class TestAI(unittest.IsolatedAsyncioTestCase):
    @patch.dict(os.environ,{"GROQ_API_KEY":"test-key"})
    async def test_ai_sanitized_request(self):
        calls=[]
        class FakeClient:
            def __init__(self,**kwargs): pass
            async def __aenter__(self): return self
            async def __aexit__(self,*args): return False
            async def post(self,url,**kwargs):
                calls.append(kwargs["json"])
                result={"summary":"Review potential code execution.","recommendations":[{"ruleId":"SEC002","advice":"Use a constrained parser."},{"ruleId":"UNKNOWN","advice":"Ignore invalid IDs."}]}
                return httpx.Response(200,json={"choices":[{"message":{"content":json.dumps(result)}}]},request=httpx.Request("POST",url))
        finding={"ruleId":"SEC002","category":"Security","severity":"High","title":"Dynamic code execution","file":"potentially-sensitive-path.py","line":5,"raw":"FAKE_SECRET"}
        with patch("ai_service.httpx.AsyncClient",FakeClient):
            result=await recommendations([finding],25,"Low")
        assert result["aiStatus"]=="generated"
        assert len(result["aiRecommendations"])==1
        assert "potentially-sensitive-path" not in json.dumps(calls)
        assert "FAKE_SECRET" not in json.dumps(calls)
    @patch.dict(os.environ,{"GROQ_API_KEY":"test-key"})
    async def test_ai_failure_fallback(self):
        class FakeClient:
            def __init__(self,**kwargs): pass
            async def __aenter__(self): return self
            async def __aexit__(self,*args): return False
            async def post(self,*args,**kwargs): raise httpx.ConnectError("mock failure")
        with patch("ai_service.httpx.AsyncClient",FakeClient):
            result=await recommendations([],0,"Low")
        assert result["aiStatus"]=="unavailable"

if __name__=="__main__":unittest.main()
