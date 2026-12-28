"""Conservative pattern hints. Never executes or saves repository source."""
import re
from pathlib import PurePosixPath

RULES = [
    ("SEC001", "Security", "Critical", "Potential hardcoded credential",
     r"""(?i)\b(?:api[_-]?key|access[_-]?token|client[_-]?secret|password|secret[_-]?key)\b\s*[:=]\s*['"][^'"\n]{5,}['"]""",
     "Move credentials to a secret store or environment variables; rotate if exposed."),
    ("SEC002", "Security", "High", "Dynamic code execution",
     r"\b(?:eval|exec)\s*\(", "Avoid evaluating untrusted input. Use a constrained parser or explicit dispatch."),
    ("SEC003", "Security", "High", "Potential SQL string interpolation",
     r"(?i)(?:f['\"]\s*(?:SELECT|INSERT|UPDATE|DELETE)\b|\`\s*(?:SELECT|INSERT|UPDATE|DELETE)\b[^\`]*\$\{|(?:execute|query)\s*\([^\n]*\+)",
     "Use parameterized queries and validate untrusted input."),
    ("SEC004", "Security", "High", "TLS certificate verification disabled",
     r"(?i)(?:verify\s*=\s*False|rejectUnauthorized\s*:\s*false|NODE_TLS_REJECT_UNAUTHORIZED\s*=\s*['\"]0)",
     "Keep TLS certificate verification enabled; configure trusted certificates."),
    ("SEC005", "Security", "High", "Potential shell command injection",
     r"\b(?:os\.system\s*\(|shell\s*=\s*True|child_process\.exec\s*\()", 
     "Use argument arrays and avoid passing user-controlled values to a shell."),
    ("DEF001", "Defect", "Medium", "Bare exception handler",
     r"^\s*except\s*:", "Catch expected exception types and handle or log them explicitly."),
    ("DEF002", "Defect", "Medium", "Empty catch block",
     r"\bcatch\s*\([^)]*\)\s*\{\s*\}", "Handle the error or propagate it with useful context."),
    ("DEF003", "Defect", "Low", "Debug output",
     r"\b(?:console\.log|print)\s*\(", "Remove unnecessary debugging output, or use structured logging."),
]
COMPILED = [(r[0],r[1],r[2],r[3],re.compile(r[4]),r[5]) for r in RULES]

def language_for(filename):
    suffix = PurePosixPath(filename.lower()).suffix
    return {".py":"python", ".js":"javascript", ".jsx":"javascript", ".mjs":"javascript", ".cjs":"javascript"}.get(suffix)

def is_test_file(filename):
    path = filename.lower()
    name = PurePosixPath(path).name
    return bool(re.search(r"(^|/)(tests?|__tests__)/", path) or name.startswith("test_") or name.endswith("_test.py") or re.search(r"\.(spec|test)\.[a-z]+$", name))

def finding(rule, category, severity, title, file, line, recommendation):
    # Deliberately omit source snippet: it may contain credentials.
    return {"ruleId":rule, "category":category, "severity":severity, "title":title,
            "file":file, "line":line, "recommendation":recommendation}

def scan_lines(filename, lines):
    results = []
    for number, line in lines:
        if line.lstrip().startswith(("#","//","/*","*")):
            continue
        for rule, category, severity, title, pattern, recommendation in COMPILED:
            if pattern.search(line):
                results.append(finding(rule, category, severity, title, filename, number, recommendation))
    return results
