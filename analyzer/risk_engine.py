WEIGHTS = {"security":.35,"defects":.25,"complexity":.15,"changeSize":.15,"testIndicators":.10}
SEVERITY = {"Critical":100,"High":55,"Medium":25,"Low":8}

def calculate(findings, additions, deletions, changed_files, test_changed, source_changed, metadata_complete=True):
    def category(name):
        return min(100, sum(SEVERITY[f["severity"]] for f in findings if f["category"]==name))
    factors = {
        "security": category("Security"),
        "defects": category("Defect"),
        "complexity": category("Complexity"),
        "changeSize": min(100, round((additions+deletions)/10 + changed_files*2)),
        "testIndicators": (100 if source_changed and test_changed is False and metadata_complete else None if source_changed and (test_changed is None or (test_changed is False and not metadata_complete)) else 0)
    }
    # Unknown test indicator contributes zero, while coverage warns score may be incomplete.
    score = round(sum(WEIGHTS[k]*(v or 0) for k,v in factors.items()))
    level = "Low" if score<=25 else "Medium" if score<=50 else "High" if score<=75 else "Critical"
    return score,level,factors

# Branch snapshots lack a diff and do not measure test changes.
BRANCH_WEIGHTS = {"security": .45, "defects": .35, "complexity": .20}

def calculate_branch(findings):
    factors = {key: min(100, sum(SEVERITY[f["severity"]] for f in findings
                   if f["category"] == category))
               for key, category in (("security", "Security"), ("defects", "Defect"), ("complexity", "Complexity"))}
    score = round(sum(BRANCH_WEIGHTS[k] * v for k, v in factors.items()))
    level = "Low" if score <= 25 else "Medium" if score <= 50 else "High" if score <= 75 else "Critical"
    return score, level, {**factors, "changeSize": None, "testIndicators": None}
