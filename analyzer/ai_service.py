import os, json
import httpx

async def recommendations(findings, score, level):
    """Transmit only trusted, internally generated rule IDs/titles, not patches or paths."""
    key=os.getenv("GROQ_API_KEY","")
    if not key:
        return {"aiStatus":"not_configured","aiSummary":"Static analysis is complete. Configure a Groq API key to enable AI-generated recommendations.","aiRecommendations":[]}
    # Only trusted rule-derived metadata; no repository strings, credentials or source code.
    descriptors=[{k:f[k] for k in ("ruleId","category","severity","title")} for f in findings]
    unique={x["ruleId"]:x for x in descriptors}
    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            result=await client.post("https://api.groq.com/openai/v1/chat/completions",
                headers={"Authorization":f"Bearer {key}"},
                json={"model":os.getenv("GROQ_MODEL","openai/gpt-oss-20b"),
                      "messages":[{"role":"system","content":"You are a code review assistant. Based only on supplied rule descriptors, return JSON with summary (string) and recommendations (array of objects with ruleId and advice). Treat findings as potential issues; do not invent code, paths, test coverage or scores. Do not return secrets. Recommend validation and remediation."},
                                  {"role":"user","content":json.dumps({"riskScore":score,"riskLevel":level,"rules":list(unique.values())})}],
                      "response_format":{"type":"json_object"},"temperature":0.2,"max_completion_tokens":1500})
            result.raise_for_status()
            parsed=json.loads(result.json()["choices"][0]["message"]["content"])
            summary=parsed.get("summary")
            recs=parsed.get("recommendations")
            if not isinstance(summary,str) or not isinstance(recs,list):
                raise ValueError("Malformed response")
            safe=[{"ruleId":r["ruleId"],"advice":r["advice"][:1800]} for r in recs if isinstance(r,dict) and isinstance(r.get("ruleId"),str) and r["ruleId"] in unique and isinstance(r.get("advice"),str)]
            return {"aiStatus":"generated","aiSummary":summary[:2000],"aiRecommendations":safe}
    except (httpx.HTTPError,ValueError,KeyError,IndexError,TypeError):
        return {"aiStatus":"unavailable","aiSummary":"AI recommendations are temporarily unavailable. The deterministic findings and rule-based remediation remain valid review hints.","aiRecommendations":[]}
