"""The job order workbook's dates as JSON, for backfill-sheet-dates.ts. Keep the output out of the repository: it holds names.

    python deploy/local/sheet-dates.py "JOB ORDER OPERATIONS STATUS.xlsx" > rows.json
"""
import datetime, json, re, sys, warnings

import openpyxl

warnings.filterwarnings("ignore")
TABS = {"ACTIVE - UPDATED 2026": ("active", "HANDOVER DATE", None), "HOLD": ("hold", "ACTIVE DATE", "HOLD DATE"),
        "PLACED": ("placed", "ACTIVATED DATE", "PLACE DATE"), "LOST": ("lost", "ACTIVE DATE", "LOST DATE")}
unread = 0


def ms(value):
    """09:00 Colombo on that day. Text without a year ("15th of Oct") is left out, not guessed."""
    global unread
    if isinstance(value, str):
        m = re.fullmatch(r"\s*(\d{1,2})[./](\d{1,2})[./](\d{4})\s*", value)
        if m:
            value = datetime.datetime(int(m[3]), int(m[2]), int(m[1]))
        elif value.strip():
            unread += 1
    if not isinstance(value, datetime.datetime):
        return None
    return int(datetime.datetime(value.year, value.month, value.day, 3, 30, tzinfo=datetime.timezone.utc).timestamp() * 1000)


out = []
for ws in openpyxl.load_workbook(sys.argv[1], data_only=True).worksheets:
    if ws.title.strip().upper() not in TABS:
        continue
    tab, start, end = TABS[ws.title.strip().upper()]
    head = None
    for row in ws.iter_rows(values_only=True):
        cells = [str(c).strip().upper() if c is not None else "" for c in row]
        if head is None:
            head = cells if "CLIENT" in cells else None
            continue
        get = lambda name: row[head.index(name)] if name in head else None
        if get("CLIENT") and get("POSITION"):
            out.append({"client": str(get("CLIENT")).strip(), "title": str(get("POSITION")).strip(), "tab": tab, "start": ms(get(start)), "end": ms(get(end)) if end else None})
json.dump(out, sys.stdout)
print(f"{len(out)} rows, {unread} dates could not be read", file=sys.stderr)
