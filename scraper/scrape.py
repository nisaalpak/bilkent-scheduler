#!/usr/bin/env python3
"""Scrape Bilkent STARS public course offerings into a static JSON file.

Data flow (all public, no login):
  ajax/plainCourseCodes.php                     -> department codes
  ajax/offerings.list.php?CRSCODES=CS&SEMESTER  -> courses of a department
  ajax/course.sections.php?COURSE=CS 102&SEM..  -> sections of a course
  ajax/schedule.php?COURSE=CS 102-001&SEM...    -> weekly grid of a section

Usage:
  python scraper/scrape.py --semester 20262 [--depts CS,MATH] [--workers 4]
  python scraper/scrape.py --semester latest   # current + next semester listed on STARS
"""
from __future__ import annotations

import argparse
import hashlib
import json
import re
import sys
import time
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import quote

import requests
from bs4 import BeautifulSoup

BASE = "https://stars.bilkent.edu.tr/homepage/"
ROOT = Path(__file__).resolve().parent
CACHE = ROOT / ".cache"
OUT = ROOT.parent / "web" / "public" / "data"
DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
KINDS = {  # STARS css class -> our kind
    "cl_ders_DY": "lecture",
    "cl_ders_DD": "online",
    "cl_ders_DR": "recitation",
    "cl_lab_LL": "lab",
    "cl_lab_LO": "online-lab",
}

session = requests.Session()
session.headers["User-Agent"] = "bilkent-scheduler-scraper (student project)"


def fetch(path: str, use_cache: bool, delay: float) -> str:
    key = hashlib.sha1(path.encode()).hexdigest()
    f = CACHE / key
    if use_cache and f.exists():
        return f.read_text(encoding="utf-8")
    for attempt in range(4):
        try:
            r = session.get(BASE + path, timeout=30)
            r.raise_for_status()
            # STARS sends UTF-8. Don't let requests guess: a wrong guess turns "Ö" into "Ã–".
            try:
                text = r.content.decode("utf-8")
            except UnicodeDecodeError:
                text = r.content.decode("cp1254", errors="replace")
            CACHE.mkdir(exist_ok=True)
            f.write_text(text, encoding="utf-8")
            time.sleep(delay)
            return text
        except requests.RequestException as e:
            wait = 2 ** attempt
            print(f"  ! {path}: {e} (retry in {wait}s)", file=sys.stderr)
            time.sleep(wait)
    raise RuntimeError(f"failed: {path}")


def clean(s: str) -> str:
    return re.sub(r"\s+", " ", s).strip()


def parse_departments(html: str) -> list[str]:
    return sorted(set(re.findall(r"COURSE_CODE=([A-Z]+)", html)))


def latest_semesters(html: str) -> list[str]:
    """The semester STARS marks as selected (current) plus any newer regular one."""
    opts = [(tag, re.search(r"value='(\d{5})'", tag)) for tag in re.findall(r"<option[^>]*>", html)]
    regular = [(tag, m.group(1)) for tag, m in opts if m and m.group(1)[4] in "123"]
    cur = next((i for i, (attrs, _) in enumerate(regular) if "selected" in attrs), 0)
    return [v for _, v in regular[: cur + 1]]


def num(s: str) -> float | None:
    try:
        v = float(s)
        return int(v) if v.is_integer() else v
    except ValueError:
        return None


def parse_courses(html: str) -> list[dict]:
    soup = BeautifulSoup(html, "html.parser")
    out = []
    for tr in soup.select("table#courses tbody tr[id]"):
        tds = [clean(td.get_text()) for td in tr.find_all("td", recursive=False)]
        if len(tds) < 9:
            continue
        out.append({
            "code": tds[0],
            "title": tds[1],
            "credits": num(tds[7]),
            "ects": num(tds[8]),
        })
    return out


def parse_sections(html: str) -> list[dict]:
    soup = BeautifulSoup(html, "html.parser")
    out = []
    for tr in soup.select("table#sections tbody tr[id]"):
        tds = tr.find_all("td", recursive=False)
        sid = tr["id"]  # "CS 102-001"
        instructors = [clean(d.get_text()) for d in tds[1].select("div")
                       if "width:150px" in (d.get("style") or "")]
        quota = num(clean(tds[3].get_text())) if len(tds) > 3 else None
        available = num(clean(tds[8].get_text())) if len(tds) > 8 else None
        out.append({
            "id": sid,
            "number": int(sid.rsplit("-", 1)[1]),
            "instructors": [i for i in instructors if i],
            "quota": quota,
            "available": available,
        })
    return out


def parse_schedule(html: str) -> list[dict]:
    """Return merged sessions: {day, start, end, kind, spare?}. Slot indices are 0..13
    where slot i covers (08:30 + i h) .. (09:20 + i h)."""
    soup = BeautifulSoup(html, "html.parser")
    table = soup.select_one("table#schedule")
    if not table:
        return []
    cells = []  # (day, slot, kind, spare)
    for slot, tr in enumerate(table.select("tbody > tr")):
        tds = tr.find_all("td", recursive=False)
        for d, td in enumerate(tds[1:8]):
            cls = next((c for c in td.get("class", []) if c in KINDS or c.startswith("cl_")), None)
            if cls:
                text = clean(td.get_text())
                cells.append((d, slot, KINDS.get(cls, "other"), "(S)" in text))
    # merge consecutive slots with the same day/kind into one session
    sessions: list[dict] = []
    for d, slot, kind, spare in sorted(cells):
        last = sessions[-1] if sessions else None
        if last and last["day"] == d and last["kind"] == kind and last["end"] == slot - 1 and last["spare"] == spare:
            last["end"] = slot
        else:
            sessions.append({"day": d, "start": slot, "end": slot, "kind": kind, "spare": spare})
    for s in sessions:
        s["day"] = DAYS[s["day"]]
        if not s["spare"]:
            del s["spare"]
    return sessions


def main() -> None:
    ap = argparse.ArgumentParser()
    ap.add_argument("--semester", required=True, help="e.g. 20262 = 2026-27 Spring; comma list; or 'latest'")
    ap.add_argument("--depts", help="comma separated subset, default: all")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--delay", type=float, default=0.2, help="seconds per request per worker")
    ap.add_argument("--no-cache", action="store_true")
    a = ap.parse_args()
    if a.semester == "latest":
        sems = latest_semesters(fetch("offerings.php", False, a.delay))
        print(f"semesters: {sems}", file=sys.stderr)
    else:
        sems = a.semester.split(",")
    for sem in sems:
        scrape(sem, a)


def scrape(sem: str, a: argparse.Namespace) -> None:
    use_cache = not a.no_cache

    def get(p: str) -> str:
        return fetch(p, use_cache, a.delay)

    depts = a.depts.split(",") if a.depts else parse_departments(get("ajax/plainCourseCodes.php"))
    print(f"{len(depts)} departments", file=sys.stderr)

    with ThreadPoolExecutor(a.workers) as pool:
        course_lists = pool.map(lambda d: parse_courses(get(f"ajax/offerings.list.php?CRSCODES={d}&SEMESTER={sem}")), depts)
        courses = [c for lst in course_lists for c in lst]
        print(f"{len(courses)} courses", file=sys.stderr)

        sec_lists = list(pool.map(lambda c: parse_sections(get(f"ajax/course.sections.php?COURSE={quote(c['code'])}&SEMESTER={sem}")), courses))
        for c, secs in zip(courses, sec_lists):
            c["sections"] = secs
        all_secs = [s for secs in sec_lists for s in secs]
        print(f"{len(all_secs)} sections", file=sys.stderr)

        done = 0
        def sched(s: dict) -> None:
            nonlocal done
            s["sessions"] = parse_schedule(get(f"ajax/schedule.php?COURSE={quote(s['id'])}&SEMESTER={sem}"))
            done += 1
            if done % 200 == 0:
                print(f"  schedules {done}/{len(all_secs)}", file=sys.stderr)
        list(pool.map(sched, all_secs))

    courses = [c for c in courses if c["sections"]]
    # safety net: refuse to publish mis-decoded text such as "Ã–zensoy"
    garbled = re.compile(r"[ÃÄÅÂ][\x80-\xbf\u0152-\u2122–—‘’“”•˜™šœžŸ¡-¿]|\ufffd")
    dump = json.dumps(courses, ensure_ascii=False)
    if m := garbled.search(dump):
        sys.exit(f"garbled text in output near: {dump[max(0, m.start() - 40):m.end() + 20]!r}")
    out_dir = OUT / sem
    # safety net: an empty or half-loaded STARS page must not replace good data
    old_file = out_dir / "courses.json"
    if not a.depts:
        old = len(json.loads(old_file.read_text(encoding="utf-8"))["courses"]) if old_file.exists() else 0
        if not courses or len(courses) < old / 2:
            print(f"WARNING {sem}: only {len(courses)} courses (had {old}), keeping the old data", file=sys.stderr)
            return
    out_dir.mkdir(parents=True, exist_ok=True)
    meta = {"semester": sem, "scrapedAt": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "courses": len(courses), "sections": sum(len(c["sections"]) for c in courses)}
    (out_dir / "courses.json").write_text(json.dumps({"meta": meta, "courses": courses}, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # index of available semesters for the frontend
    idx_file = OUT / "semesters.json"
    idx = json.loads(idx_file.read_text()) if idx_file.exists() else []
    idx = [m for m in idx if m["semester"] != sem] + [meta]
    idx.sort(key=lambda m: m["semester"], reverse=True)
    idx_file.write_text(json.dumps(idx, indent=1))
    print(f"wrote {out_dir/'courses.json'}: {meta}", file=sys.stderr)


if __name__ == "__main__":
    main()
