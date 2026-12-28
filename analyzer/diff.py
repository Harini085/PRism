import re

HUNK = re.compile(r"^@@ -\d+(?:,\d+)? \+(\d+)(?:,\d+)? @@")

def added_lines(patch):
    """Return (new-file line number, text) pairs, never removed lines."""
    line = None
    result = []
    for row in (patch or "").splitlines():
        match = HUNK.match(row)
        if match:
            line = int(match.group(1))
        elif line is not None:
            if row.startswith("+"):
                result.append((line, row[1:]))
                line += 1
            elif row.startswith(" "):
                line += 1
            elif row.startswith("-") or row.startswith("\\"):
                continue
    return result
