# Bilkent Planner — Roadmap

A web app where Bilkent students pick the courses they want to take, and the app
generates every conflict-free weekly schedule from the real section data. The
idea is similar to existing community tools, but you write it yourself.

---

## 0. The core idea

```
STARS offerings  ──►  scraper  ──►  courses.json  ──►  web app (browser)
(public HTML)         (script)      (static file)      ├─ course search
                                                       ├─ schedule generator
                                                       └─ weekly grid view
```

**There's no backend in v1.** The course list changes only a few times per semester,
so a script scrapes it into a JSON file and the frontend does everything else in the
browser. That keeps the app cheap to host (free on Vercel, Netlify or GitHub Pages)
and keeps the code simple.

---

## 1. Recommended stack

| Part          | Choice                              | Why |
|---------------|-------------------------------------|-----|
| Scraper       | Python + `requests` + `BeautifulSoup` (or Node + `cheerio`) | Easiest way to parse HTML tables |
| Data          | Static JSON files in `public/data/` | No database needed |
| Frontend      | Vite + React + TypeScript           | Fast dev loop, types catch bugs in the time logic |
| Styling       | Tailwind CSS                        | Quick to build a grid UI |
| State         | `useState` / Zustand + `localStorage` | Saves picks between visits |
| Tests         | Vitest                              | For the generator, which needs tests most |
| Hosting       | Vercel / Netlify / GitHub Pages     | Free static hosting |
| Data refresh  | GitHub Actions cron                 | Re-scrapes every day during registration week |

Already know Python and not JS? Keep the scraper in Python. Everything else is TS.

---

## 2. Phases

Each phase ends with a **"Done when"** check. Don't start the next phase until it passes.

### Phase 0: Setup (½ day)
- [ ] `git init`, create a GitHub repo
- [ ] Folder layout:
  ```
  scheduler/
  ├── scraper/          # Python or Node script
  ├── web/              # Vite + React app
  │   └── public/data/  # generated JSON lives here
  └── ROADMAP.md
  ```
- [ ] `npm create vite@latest web -- --template react-ts`
- [ ] Add Tailwind

**Done when:** `npm run dev` shows a blank page and the repo is pushed.

---

### Phase 1: Understand and scrape the data (2–4 days) ⭐ most important
The whole app depends on this data, so take your time here.

1. **Explore the source by hand.**
   - Open the STARS public course offerings page (`stars.bilkent.edu.tr` → Course Offerings).
   - Open DevTools → Network tab. Pick a department and semester, then find the
     request that returns the table. Write down its **URL, query params and semester code format**.
     (Semesters usually look like `YYYYT`, e.g. `20251` = Fall 2025-26. *Verify this.*)
   - Save one department's HTML to `scraper/samples/` so you can develop offline.
2. **Write down every field you see**: code, section, title, instructor, credits,
   quota, schedule cells (day + time + room), lab/spontaneous sessions, etc.
3. **Design your data model** (see §3 below).
4. **Write the scraper**:
   - Get the list of departments
   - For each department, fetch the offerings, parse the table and normalize the times
   - Write `courses.json` (plus a `meta.json` with the semester and scrape time)
   - **Be polite**: one request at a time, 0.5–1 s delay, a clear User-Agent, cache responses locally while developing.
5. **Edge cases to handle**: courses with no schedule, multiple rooms, lab-only
   sections, cross-listed courses, "TBA" times, sections with odd hours.

**Done when:** `python scraper/scrape.py --semester 20251` produces a valid JSON file
containing all departments, and you can spot-check 5 courses against STARS by hand.

---

### Phase 2: Course search UI (2–3 days)
- [ ] Load `courses.json` once on startup
- [ ] Search box: matches `CS 201`, `cs201`, or title words ("data structures")
- [ ] Results list → click to **add** a course to "My courses"
- [ ] For each added course, show its sections and let the user lock or exclude specific sections
- [ ] Save the selection to `localStorage`

**Done when:** you can add 5 courses, reload the page, and they're still there.

---

### Phase 3: The schedule generator (3–5 days) ⭐ the interesting part
**Problem:** for N chosen courses, pick one section from each so that no two sessions overlap.

**Approach: backtracking with bitmasks.**
1. Represent the week as slots. Bilkent uses fixed hourly blocks
   (roughly 08:30 → 21:20; check against real data), so map the week to
   `day × slotIndex` → e.g. 5 days × 13 slots = 65 bits.
2. Pre-compute a **bitmask per section** (use `BigInt`, or two 32-bit ints).
3. Sort courses by **fewest sections first** (this prunes the search early).
4. Recurse: for each section of course *i*, if `(mask & sectionMask) === 0`,
   add it and go to course *i+1*. At the end, record the schedule.
5. **Cap results** (e.g. stop at 5,000) so the browser never freezes.
6. If it's slow, move the work to a **Web Worker**.

```ts
function generate(courses: Course[], i = 0, mask = 0n, picked: Section[] = [], out: Section[][] = []) {
  if (out.length >= LIMIT) return out;
  if (i === courses.length) { out.push([...picked]); return out; }
  for (const s of courses[i].sections) {
    if ((mask & s.mask) === 0n) {
      picked.push(s);
      generate(courses, i + 1, mask | s.mask, picked, out);
      picked.pop();
    }
  }
  return out;
}
```

**Write unit tests first** for these cases: two courses that clash, two that don't, a locked section,
a course with zero sections, and 8 courses with many sections (a performance test).

**Done when:** tests pass, and 6 real courses generate results in under 200 ms.

---

### Phase 4: Weekly grid view (2–3 days)
- [ ] Mon–Fri (plus Sat if the data has it) × time slots, laid out with CSS grid
- [ ] Each course gets a consistent color
- [ ] ◀ ▶ arrows to page through the generated schedules ("12 / 340")
- [ ] Hover or click a block to see the instructor, room and section number
- [ ] An empty state ("No schedule possible, try unlocking sections") and a too-many-results state

**Done when:** a friend can build their real schedule with it without asking you anything.

---

### Phase 5: Filters and sorting (2–4 days)
These features make the app worth using over doing it by hand:
- [ ] **Blocked times**: click grid cells to mark them "busy" (as a mask to avoid)
- [ ] Free day preference ("I want Friday off")
- [ ] No 08:30 classes
- [ ] Sort by: fewest gaps, fewest days on campus, latest start time, earliest end time
- [ ] Instructor include or exclude filter

Scoring is just a function `score(schedule) → number`; sort the results by it.

---

### Phase 6: Sharing and export (1–2 days)
- [ ] Encode the chosen sections in the URL (`?s=CS201-1,MATH225-3`), so you can share a link
- [ ] Export as PNG (`html-to-image`) and `.ics` calendar
- [ ] "Copy course codes" button for registration day

---

### Phase 7: Deploy and automate (1 day)
- [ ] Deploy `web/` to Vercel or GitHub Pages
- [ ] A GitHub Action runs the scraper on a schedule, commits the new JSON, and the site redeploys
- [ ] Show "Data last updated: …" in the footer (from `meta.json`)
- [ ] Add a disclaimer: *"Unofficial. Always confirm on STARS."*

---

### Phase 8: Stretch goals (optional)
- Curriculum view: load a department's 8-semester curriculum and mark completed courses
- Prerequisite checking
- Quota or availability (needs frequent scraping, so be careful with load)
- Compare two schedules side by side
- Dark mode, mobile layout
- Turkish/English toggle

---

## 3. Data model (start here, then adjust to the real data)

```ts
type Day = "Mon" | "Tue" | "Wed" | "Thu" | "Fri" | "Sat";

interface Session {
  day: Day;
  start: string;      // "08:30"
  end: string;        // "10:20"
  room?: string;
  kind?: "lecture" | "lab" | "spare" | "other";
}

interface Section {
  id: string;         // "CS201-1"
  number: number;     // 1
  instructor: string;
  sessions: Session[];
  quota?: number;
  mask?: bigint;      // computed in the browser, not stored
}

interface Course {
  code: string;       // "CS201"
  dept: string;       // "CS"
  title: string;
  credits?: number;
  ects?: number;
  sections: Section[];
}
```

Store times as strings in the JSON and compute the bitmasks in the browser, because JSON can't hold a BigInt.

---

## 4. Things that will bite you

- **Time parsing.** STARS formats are messy. Write `parseSchedule()` as a pure function with lots of tests.
- **Overlap at boundaries.** Does a class ending at 10:20 clash with one starting at 10:30? No. Slots solve this for you.
- **Labs.** Some courses have a lab as a separate section or entry. Decide early whether a lab is part of its section or a second required pick.
- **Combinatorial explosion.** Eight courses with ten sections each is 10⁸ combinations. Pruning and a result cap are mandatory.
- **Scraping etiquette.** Don't hammer the university server. Scrape rarely, cache, and serve the JSON yourself.
- **Semester switch.** Keep `data/<semester>/courses.json` so old semesters still work.

---

## 5. Rough timeline (part-time)

| Week | Goal |
|------|------|
| 1 | Phase 0 + 1: data in hand |
| 2 | Phase 2 + 3: search + generator working (test-driven) |
| 3 | Phase 4: usable grid UI → show friends |
| 4 | Phase 5 + 6 + 7: filters, sharing, deployed |

---

## 6. Progress log
Write a line here each time you finish something. It keeps momentum.

- [x] 2026-12-13: Roadmap written
- [x] 2026-12-13: Phase 0, project set up (Vite + React + TS + Tailwind v4 + Vitest)
- [x] 2026-12-13: Phase 1, scraper written against the real STARS endpoints (see README). Spring 2026-27 is only partly announced so far.
- [x] 2026-12-13: Phase 2, course search, add/remove, per-section toggles, saved in localStorage
- [x] 2026-12-13: Phase 3, generator (per-day bitmasks, sections with identical times grouped, fewest-options-first, 20k cap) plus 12 tests
- [x] 2026-12-13: Phase 4, week grid with colors, ◀ ▶ and arrow keys, empty and too-many states, dark mode, mobile layout
- [x] 2026-12-13: Phase 5, blocked hours (cell or whole day), sorting by balanced, fewest gaps, fewest days, start late, finish early; spare-hour toggle
- [x] 2026-12-13: Phase 6 (partial), share link and copy sections. TODO: PNG and .ics export
- [x] 2026-12-13: Phase 7, live at https://nisaalpak.github.io/bilkent-scheduler/ with a daily STARS refresh via GitHub Actions
- [x] 2026-12-13: Lecturers shown everywhere; Turkish-character (UTF-8) fix plus a guard against garbled names
- [x] 2026-12-13: Grid redesign: STARS-style "Hours" column (08:30 - 09:20), one block per class hour, "Spare" label
- [x] 2026-12-13: Lecturer filter in the section panel (chips, search, All/None/Only these)
- [x] 2026-12-13: Theme switch (Auto/Light/Dark), remembered per browser
- [x] 2026-12-16: Clash setting (none / spare only / up to 1-3 hours / any) replaces the spare-hour checkbox; clashing courses share a grid cell with a red outline (amber for spare) and are listed above the grid
- [x] 2027-01-01: Renamed to Bilkent Planner (site address and repo unchanged); "Save PNG" button
- [x] 2027-01-01: Bug check before sharing widely: share links no longer replace the visitor's own plan, no duplicate courses, warnings for missing hours, scraper guard

### Next up
- [ ] .ics export
- [ ] Rooms: STARS' schedule grid has no rooms; find another source or leave them out
- [ ] Phase 8: curriculum view and prerequisites
