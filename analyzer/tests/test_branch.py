import os
import unittest
from unittest.mock import patch
from fastapi.testclient import TestClient
from main import app
from risk_engine import calculate_branch
from syntax_analysis import PARSERS

class TestBranch(unittest.TestCase):
    @patch.dict(os.environ, {"ANALYZER_API_KEY":"test-key","GROQ_API_KEY":""})
    def test_branch_snapshot_lines_and_coverage(self):
        payload = {"analysisMode":"branch","files":[
            {"filename":"src/a.py","source":"# comment\n\npassword = 'FAKE_BRANCH_SECRET'\nprint('debug')\n"},
            {"filename":"src/b.js","source":None}
        ], "branchFileCount":6,"branchEligibleFiles":4,"branchExcludedFiles":2,"metadataComplete":True}
        response = TestClient(app).post("/analyze", json=payload, headers={"X-Analyzer-Key":"test-key"})
        self.assertEqual(response.status_code,200,response.text)
        result = response.json()
        self.assertTrue(any(f["ruleId"]=="SEC001" and f["line"]==3 for f in result["findings"]))
        self.assertNotIn("FAKE_BRANCH_SECRET",str(result))
        self.assertIsNone(result["riskBreakdown"]["changeSize"])
        self.assertIsNone(result["riskBreakdown"]["testIndicators"])
        coverage = result["analysisCoverage"]
        self.assertTrue(coverage["partial"])
        self.assertEqual(coverage["filesScanned"],1)
        self.assertEqual(coverage["astFilesScanned"],int("python" in PARSERS))
        self.assertEqual(coverage["missingSourceFiles"],["src/b.js"])
        self.assertFalse(coverage["testIndicatorKnown"])

    @patch.dict(os.environ, {"ANALYZER_API_KEY":"test-key","GROQ_API_KEY":""})
    def test_rejects_missing_source_and_fabricated_pr_metrics(self):
        client = TestClient(app)
        payload = {"analysisMode":"branch","files":[{"filename":"x.py","source":None}],
                   "branchFileCount":1,"branchEligibleFiles":1,"branchExcludedFiles":0}
        headers = {"X-Analyzer-Key":"test-key"}
        self.assertEqual(client.post("/analyze",json=payload,headers=headers).status_code,422)
        payload["files"][0]["source"] = "x = 1"
        payload["additions"] = 1
        self.assertEqual(client.post("/analyze",json=payload,headers=headers).status_code,422)

    def test_snapshot_risk_is_normalized_to_100(self):
        findings = [{"category":category,"severity":"Critical"} for category in ["Security","Defect","Complexity"]]
        self.assertEqual(calculate_branch(findings)[:2],(100,"Critical"))
        self.assertEqual(calculate_branch([])[:2],(0,"Low"))

if __name__ == "__main__":
    unittest.main()
