# Bilkent Planner: notes for Claude

Course schedule planner for Bilkent University. It is live at https://nisaalpak.github.io/bilkent-scheduler/
and the repo is https://github.com/nisaalpak/bilkent-scheduler (public, branch `main`).
Every push to `main` deploys the site through GitHub Actions. The owner shares the URL with friends,
so whatever goes to `main` is live for them within a couple of minutes.

Renamed from "Bilkent Scheduler" on 2027-01-01 because other apps use that name. The URL, the repo name and
the `bilkent-scheduler:` localStorage keys deliberately keep the old name: changing them breaks links and saved picks.

## Working with the owner
- They want me to work autonomously and pick the most efficient approach. Only ask when something is truly blocked.
- They give feedback as short messages, often with screenshots. Fix exactly what they point at, then check it visually with headless Chrome or puppeteer.
- After a change: run `npm test`, `npx tsc -b` and `npx oxlint src` in `web/`, commit, push, and watch the deploy with `gh run watch`.
- Commit messages: short imperative summary. Commits are pushed straight to `main`.

## Layout
- `scraper/scrape.py` reads public STARS endpoints (no login; see README) and writes
  `web/public/data/<sem>/courses.json` plus `web/public/data/semesters.json`.
  - Run it with `python scraper/scrape.py --semester latest` (also accepts a code such as 20262; add `--no-cache` for fresh data).
  - Always decode responses as UTF-8. A guard exits if it finds garbled Turkish text such as "Ã–".
- `.github/workflows/deploy.yml` runs on push, by hand, and daily at 03:00 UTC.
  On cron or manual runs it re-scrapes and commits the data as github-actions[bot],
  so **`git pull` before you start working**.
- `web/` is the frontend: Vite + React 19 + TypeScript + Tailwind v4 + Vitest, with `base: './'`.
  - `src/lib/schedule.ts`: generator. Uses per-day 14-bit masks and backtracking, stops at 20k results, has sort keys.
  - `src/lib/{time,format,search,storage,theme,colors}.ts`: helpers.
    - storage: localStorage key `bilkent-scheduler:v1:<sem>` and the share-link hash.
    - opening a share link sets the visitor's own plan aside under `...:<sem>:own`; a banner lets them go back to it.
    - theme: key `bilkent-scheduler:theme`, values auto/light/dark.
  - `src/lib/cells.ts`: the blocks in each grid cell, shared by WeekGrid and `src/lib/png.ts` (PNG export on a plain canvas, always light).
  - `src/components/`: CourseSearch, CourseList, SectionPanel (lecturer filter), WeekGrid, ThemeSwitch.
  - `src/App.tsx`: state, toolbar, status messages.

## Facts and decisions to keep
- Class hours are 14 slots, `08:30 - 09:20` through `21:30 - 22:20`. The hours column copies STARS' format.
- The grid draws **one identical block per class hour**: code, "Sec N · kind · Spare", and short lecturer names.
  Don't draw dividers or time ranges inside blocks, and don't fade spare hours. Spare hours carry a "Spare" label instead.
- Clashes: a "Clashes" select (storage key `clashes`: none/spare/1/2/3/any). Outside 'none', spare-hour overlaps are free.
  The generator searches by exact clash count (0, 1, 2…) so the 20k cap never hides better schedules; fewer clashes always sort first.
  Clashing courses sit side by side in one cell, outlined red (amber if only a spare hour overlaps), and are listed above the grid.
- Semester codes are YYYYT, where T is 1 (Fall), 2 (Spring) or 3 (Summer). The scraper keeps the semester STARS marks as current plus any newer one.
- STARS gives no room information. Hours for upcoming semesters fill in over time, and the UI says when they are missing.
- Some courses (HUM 112) have hours for only part of their sections. Sections without hours are left out by default
  while other enabled sections have hours; a checkbox (`unknownHours`) includes them, sorted last and with a warning.
- The scraper keeps the old data when STARS returns nothing or under half of the previous courses.
- Data cache-busting: `semesters.json` is fetched with no-cache, and `courses.json` with `?v=<scrapedAt>`.
- Dark mode uses a `data-theme` attribute on `<html>`, set before first paint by an inline script in `index.html`.

## Dev
```
cd web && npm ci && npm run dev    # http://localhost:5173
npm test && npm run build
```

See ROADMAP.md for the progress log and the "Next up" list.
