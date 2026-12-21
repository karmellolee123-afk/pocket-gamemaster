"""Expand items.txt over the 1,000 audit names and write audit.csv.

    python audit/build.py path/to/master_audit.md
"""
import collections
import csv
import re
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
STATUS = {"D": "verified", "T": "built, offline tests only", "P": "partial", "M": "missing",
          "X": "does not apply"}
DECISIONS = {"retain", "repair", "implement", "research", "reject"}

names, area = {}, None
for line in open(sys.argv[1], encoding="utf-8"):
    if m := re.match(r"## \d+\. (.+)", line):
        area = m[1].strip()
    elif m := re.match(r"(\d+)\. \*\*(.+?):\*\*", line):
        names[int(m[1])] = (area, m[2])

rows, twice, updating = {}, [], False
for line in (HERE / "items.txt").read_text().splitlines():
    updating = updating or line.startswith("# UPDATES")
    if not line.strip() or line.startswith("#"):
        continue
    f = [x.strip() for x in line.split("|")]
    assert len(f) == 8 and f[1] in STATUS and f[7] in DECISIONS, line
    for part in f[0].split(","):
        a, _, b = part.partition("-")
        for i in range(int(a), int(b or a) + 1):
            if i in rows and not updating:
                twice.append(i)
            rows[i] = f[1:]
missing = sorted(set(names) - set(rows))
if missing or twice:
    sys.exit(f"missing {missing}\nlisted twice {twice}")
with open(HERE / "audit.csv", "w", newline="", encoding="utf-8") as fh:
    w = csv.writer(fh)
    w.writerow(["item", "area", "name", "status", "code", "evidence", "tests", "depends on",
                "priority", "decision"])
    for i in sorted(names):
        r = rows[i]
        w.writerow([i, *names[i], STATUS[r[0]], *r[1:]])
print(len(names), collections.Counter(STATUS[r[0]] for r in rows.values()))
print(collections.Counter(r[6] for r in rows.values()))
