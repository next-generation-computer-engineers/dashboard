#!/usr/bin/env python3
"""
Convert the CENG Master Spreadsheet session tabs (Christmas / Spring 1 / Spring 2)
into src/data/classes2627.json. Each tab is transposed: one column per class.

Usage: python3 scripts/import_master_sheet.py "/path/to/CENG Master Spreadsheet 26-27.xlsx"
Requires: pip install openpyxl

NOTE: Zoom login rows (emails/passwords) and student rosters are intentionally NOT imported.
"""
import json, re, sys, os
import openpyxl

SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.expanduser("~/Downloads/CENG Master Spreadsheet 26-27.xlsx")
OUT = os.path.join(os.path.dirname(__file__), "..", "src", "data", "classes2627.json")

SESSIONS = [
    dict(tab_prefix="Christmas", id="session_christmas_2026", name="Christmas 2026", season="Christmas", year=2026,
         start="2026-12-28", end="2027-01-02", label="Christmas", day="Daily", dates="Dec 28, 2026 – Jan 2, 2027 (no class Jan 1)",
         ts="16:00", te="18:00"),
    dict(tab_prefix="Spring 1", id="session_spring_1_2027", name="Spring 1 2027", season="Spring", year=2027,
         start="2027-01-06", end="2027-02-10", label="Spring 1", day="Wednesday", dates="Jan 6 – Feb 10, 2027",
         ts="16:00", te="18:00"),
    dict(tab_prefix="Spring 2", id="session_spring_2_2027", name="Spring 2 2027", season="Spring", year=2027,
         start="2027-01-09", end="2027-02-13", label="Spring 2", day="Saturday", dates="Jan 9 – Feb 13, 2027",
         ts="16:00", te="18:00"),
]

URL = re.compile(r"https?://[^\s]+")

def link(c):
    if c is None: return ""
    if c.hyperlink and c.hyperlink.target and c.hyperlink.target.startswith("http"):
        return c.hyperlink.target
    m = URL.search(str(c.value or ""))
    return m.group(0) if m else ""

def text(c):
    return str(c.value).strip() if c is not None and c.value is not None else ""

def split_names(s):
    """Split a staffing cell into names; keep '(shadow)' style tags but protect commas inside parens."""
    if not s: return []
    out, depth, cur = [], 0, ""
    for ch in s:
        if ch == "(": depth += 1
        if ch == ")": depth = max(0, depth - 1)
        if ch in ",;\n" and depth == 0:
            out.append(cur); cur = ""
        else:
            cur += ch
    out.append(cur)
    names = [n.strip() for n in out if n.strip()]
    return [n for n in names if n.lower() not in ("n/a", "na", "none", "tbd")]

wb = openpyxl.load_workbook(SRC)
classes = []
for s in SESSIONS:
    ws = next(w for w in wb.worksheets if w.title.strip().startswith(s["tab_prefix"]) and ("12.28" in w.title or "1.6" in w.title or "1.9" in w.title))
    # label -> row number (first col)
    rows = {}
    for r in range(1, 32):
        k = text(ws.cell(r, 1)).lower().rstrip(":")
        if k and k not in rows: rows[k] = r
    def row(*keys):
        for k in keys:
            for rk, rv in rows.items():
                if rk.startswith(k): return rv
        return None
    R = dict(
        folder=row("class folders"), sup=row("supervisor"), sm=row("senior mentor"), lead=row("lead teacher"),
        helpers=row("ceng helpers"), count=row("no. of students"), beg=row("beginning"), inter=row("intermediate"),
        adv=row("advanced"), float=row("floaters"), whatsapp=row("whatsapp"), lesson=row("lesson folders"),
        reg=row("registration form"), pres=row("parent presentation"), pemail=row("parent email"),
        att=row("attendance", "attendence"), office=row("office hour"), ice=row("icebreakers"),
        zoom=row("zoom class meeting link"), zid=row("zoom meeting id"),
    )
    office = link(ws.cell(R["office"], 1)) if R["office"] else ""
    ice = link(ws.cell(R["ice"], 1)) if R["ice"] else ""
    col = 2
    while True:
        name = text(ws.cell(R["folder"], col))
        if not name: break
        def cell(key, c=col): return ws.cell(R[key], c) if R[key] else None
        def names(key, c=col): return split_names(text(cell(key)))
        zoom_txt = text(cell("zoom"))
        zoom = link(cell("zoom"))
        zid = text(cell("zid"))
        if not zid:
            m = re.search(r"Meeting ID:\s*([\d ]+)", zoom_txt)
            zid = m.group(1).strip() if m else ""
        n = text(cell("count"))
        try: n = f"{int(float(n))} students"
        except ValueError: n = ""
        cid = f"{re.sub(r'[^a-z0-9]+','',s['label'].lower())}_{re.sub(r'[^a-z0-9]+','_',name.lower()).strip('_')}"
        classes.append(dict(
            id=cid, sessionId=s["id"], name=name, subject=name, sessionLabel=s["label"], dayOfWeek=s["day"],
            timeStart=s["ts"], timeEnd=s["te"], dateRange=s["dates"], studentCountLabel=n or None,
            zoomLink=zoom, zoomMeetingId=zid or None,
            attendanceSheetUrl=link(cell("att")), curriculumFolderUrl=link(cell("lesson")),
            classFolderUrl=link(cell("folder")) or None, whatsappUrl=link(cell("whatsapp")) or None,
            parentPresentationUrl=link(cell("pres")) or None, parentEmailDocUrl=link(cell("pemail")) or None,
            registrationFormUrl=link(cell("reg")) or (text(cell("reg")) if text(cell("reg")).startswith("http") else None),
            icebreakersUrl=ice or None, officeHoursUrl=office or None, status="active",
            leadTeachers=names("lead"), seniorMentors=names("sm"), supervisors=names("sup"),
            helpers=names("helpers"), floaters=names("float"),
            beginningStaff=names("beg"), intermediateStaff=names("inter"), advancedStaff=names("adv"),
        ))
        col += 1

classes = [{k: v for k, v in c.items() if v not in (None, "")} | {"zoomLink": c["zoomLink"], "attendanceSheetUrl": c["attendanceSheetUrl"], "curriculumFolderUrl": c["curriculumFolderUrl"]} for c in classes]
sessions = [dict(id=s["id"], name=s["name"], season=s["season"], year=s["year"], startDate=s["start"], endDate=s["end"], isActive=False) for s in SESSIONS]
with open(OUT, "w") as f:
    json.dump(dict(sessions=sessions, classes=classes), f, indent=2, ensure_ascii=False)
    f.write("\n")
print(f"Wrote {len(classes)} classes in {len(sessions)} sessions -> {OUT}")
for c in classes: print(" ", c["id"], "| zoom:", bool(c["zoomLink"]), "| att:", bool(c["attendanceSheetUrl"]), "| staff:", sum(len(c[k]) for k in ("leadTeachers","seniorMentors","supervisors","helpers","floaters","beginningStaff","intermediateStaff","advancedStaff")))
