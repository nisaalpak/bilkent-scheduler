# Bilkent Planner

Pick your Bilkent courses and see every weekly schedule where no two sections clash.
The app is unofficial, so always confirm on STARS before registering.

## How it works

```
STARS public offerings ──► scraper/scrape.py ──► web/public/data/<semester>/courses.json ──► React app (all in the browser)
```

The scraper uses the public STARS endpoints, which need no login:

| Endpoint | Gives |
|---|---|
| `ajax/plainCourseCodes.php` | department codes |
| `ajax/offerings.list.php?CRSCODES=CS&SEMESTER=20262` | courses, credits, ECTS |
| `ajax/course.sections.php?COURSE=CS 102&SEMESTER=20262` | sections, instructors, quota |
| `ajax/schedule.php?COURSE=CS 102-001&SEMESTER=20262` | weekly grid (lecture/lab/recitation, spare hours) |

Semester codes are `YYYYT`, where T is 1 = Fall, 2 = Spring, 3 = Summer. `20262` is 2026-2027 Spring.
Times are 14 hourly slots: slot `i` runs from `08:30 + i h` to `09:20 + i h`.

## Run locally

```bash
# data (about 5 minutes per semester; responses are cached in scraper/.cache)
pip install -r scraper/requirements.txt
python scraper/scrape.py --semester latest        # or --semester 20262 --depts CS,MATH

# app
cd web
npm install
npm run dev     # http://localhost:5173
npm test        # generator + search unit tests
npm run build   # static site in web/dist
```

## Deploy

`.github/workflows/deploy.yml` re-scrapes STARS every day at 06:00 (Türkiye time), commits the new JSON,
runs the tests, and deploys `web/dist` to GitHub Pages. To turn it on, go to the repo's
**Settings → Pages → Source** and choose **GitHub Actions**.

## Code map

- `web/src/lib/schedule.ts`: masks, backtracking generator, stats and sorting
- `web/src/lib/search.ts`: accent-insensitive course search
- `web/src/lib/storage.ts`: saves your picks in `localStorage` and builds share links
- `web/src/lib/cells.ts`, `png.ts`: what goes in each grid cell, and the PNG export
- `web/src/components/`: search box, course list and week grid
