import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { Course, SemesterData, SemesterMeta } from './types'
import { CourseList } from './components/CourseList'
import { CourseSearch } from './components/CourseSearch'
import { WeekGrid } from './components/WeekGrid'
import { ThemeSwitch } from './components/ThemeSwitch'
import { findClashes, generate, SORTS, unknownSections, withoutHours, type Group, type SortKey } from './lib/schedule'
import { sectionNums } from './lib/format'
import { savePng } from './lib/png'
import { buildIndex } from './lib/search'
import { CLASH_MODES, clashOptions, closeShared, defaults, fromHash, hasOwn, load, openShared, save, toHash, type ClashMode, type Saved } from './lib/storage'
import { DAYS, semesterName, slotEnd, slotStart } from './lib/time'

const DATA = `${import.meta.env.BASE_URL}data/`
const LIMIT = 20000

// Read a shared link once at startup. Reading it inside an effect breaks when the effect runs twice.
const SHARED = fromHash(location.hash)

export default function App() {
  const [semesters, setSemesters] = useState<SemesterMeta[]>([])
  const [sem, setSem] = useState<string | null>(null)
  const [data, setData] = useState<SemesterData | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [st, setSt] = useState<Saved>(defaults())
  const [view, setView] = useState<{ of: unknown; i: number }>({ of: null, i: 0 })
  const [toast, setToast] = useState<string | null>(null)
  const toastTimer = useRef(0)
  const [viewingShared, setViewingShared] = useState(false)

  // 1. semester list (+ shared link)
  useEffect(() => {
    fetch(DATA + 'semesters.json', { cache: 'no-cache' }) // always revalidate: it says when data last changed
      .then((r) => (r.ok ? r.json() : Promise.reject(r.statusText)))
      .then((list: SemesterMeta[]) => {
        setSemesters(list)
        const shared = SHARED
        if (shared && list.some((m) => m.semester === shared.sem)) {
          openShared(shared.sem, shared.saved)
          history.replaceState(null, '', location.pathname)
          selectSemester(shared.sem)
        } else if (list[0]) selectSemester(list[0].semester)
      })
      .catch(() => setError('Could not load the course list.'))
  }, [])

  // a share link pasted into a tab that already has the site open only changes the hash
  useEffect(() => {
    const onHash = () => fromHash(location.hash) && location.reload()
    window.addEventListener('hashchange', onHash)
    return () => window.removeEventListener('hashchange', onHash)
  }, [])

  function selectSemester(s: string) {
    setSem(s)
    setData(null)
    setSt(load(s))
    setViewingShared(hasOwn(s))
  }

  function leaveShared(restore: boolean) {
    if (!sem) return
    closeShared(sem, restore)
    setSt(load(sem))
    setViewingShared(false)
  }

  // 2. semester data
  useEffect(() => {
    if (!sem) return
    // the scrape time in the URL busts stale browser caches whenever the data changes
    const version = semesters.find((m) => m.semester === sem)?.scrapedAt ?? ''
    fetch(`${DATA}${sem}/courses.json?v=${encodeURIComponent(version)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r.statusText)))
      .then(setData)
      .catch(() => setError(`Could not load courses for ${semesterName(sem)}.`))
  }, [sem, semesters])

  const update = useCallback(
    (fn: (s: Saved) => Saved) =>
      setSt((s) => {
        const n = fn(s)
        if (sem) save(sem, n)
        return n
      }),
    [sem],
  )

  const byCode = useMemo(() => new Map(data?.courses.map((c) => [c.code, c]) ?? []), [data])
  const index = useMemo(() => buildIndex(data?.courses ?? []), [data])
  const chosen = useMemo(() => st.codes.map((c) => byCode.get(c)).filter((c): c is Course => !!c), [st.codes, byCode])
  const excluded = useMemo(() => new Set(st.excluded), [st.excluded])

  // sections without hours look like free time, so they stay out unless asked for or nothing else is left
  const unknown = useMemo(
    () => chosen.map((course) => ({ code: course.code, ids: unknownSections({ course, excluded }) })).filter((u) => u.ids.length),
    [chosen, excluded],
  )

  const result = useMemo(() => {
    const skip = st.unknownHours ? excluded : new Set([...excluded, ...unknown.flatMap((u) => u.ids)])
    const r = generate(chosen.map((course) => ({ course, excluded: skip })), { ...clashOptions(st.clashes), blocked: st.blocked, limit: LIMIT })
    const cmp = SORTS[st.sort].cmp
    // fewer clashes always come first. A section without announced hours looks like free time, so those go after real ones.
    const missing = new Map(r.schedules.map((s) => [s, withoutHours(s).length]))
    r.schedules.sort((a, b) => a.clash - b.clash || missing.get(a)! - missing.get(b)! || cmp(a.stats, b.stats))
    return r
  }, [chosen, excluded, unknown, st.unknownHours, st.clashes, st.blocked, st.sort])

  // the shown index resets whenever a new result is computed
  const idx = view.of === result ? view.i : 0
  const total = result.schedules.length
  const current = result.schedules[Math.min(idx, total - 1)] ?? null
  const go = useCallback(
    (delta: number) => total && setView((v) => ({ of: result, i: ((v.of === result ? v.i : 0) + delta + total) % total })),
    [total, result],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (['INPUT', 'SELECT'].includes((e.target as HTMLElement).tagName)) return
      if (e.key === 'ArrowRight') go(1)
      if (e.key === 'ArrowLeft') go(-1)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [go])

  const colorOf = useCallback((code: string) => chosen.findIndex((c) => c.code === code), [chosen])
  const clashes = useMemo(() => (current ? findClashes(current) : []), [current])
  const shown = useMemo(() => new Map(current?.groups.map((g) => [g.course.code, g.sections.map((s) => s.id)]) ?? []), [current])
  const noHours = current ? withoutHours(current) : []
  const gone = data ? st.codes.filter((c) => !byCode.has(c)) : []

  const flash = (msg: string) => {
    setToast(msg)
    clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToast(null), 2000)
  }
  const copy = async (text: string, msg: string) => {
    try {
      await navigator.clipboard.writeText(text)
      flash(msg)
    } catch {
      flash('Copy failed')
    }
  }

  const exportPng = async () => {
    if (!current || !sem) return
    try {
      await savePng(current, colorOf, sem)
      flash('PNG saved')
    } catch {
      flash('Could not create the PNG')
    }
  }

  const toggleBit = (s: Saved, d: number, bits: number) => {
    const blocked = s.blocked.slice()
    blocked[d] ^= bits
    return { ...s, blocked }
  }

  if (error) return <Centered>{error}</Centered>
  if (!sem || !data) return <Centered>Loading courses…</Centered>

  return (
    <div className="mx-auto flex min-h-screen max-w-7xl flex-col px-4 py-4 sm:px-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-lg font-bold tracking-tight">Bilkent Planner</h1>
        <div className="flex flex-wrap items-center gap-3">
        <ThemeSwitch />
        <label className="flex items-center gap-2 text-sm">
          <span className="text-stone-500">Semester</span>
          <select
            value={sem}
            onChange={(e) => selectSemester(e.target.value)}
            className="rounded-md border border-stone-300 bg-white px-2 py-1 dark:border-stone-700 dark:bg-stone-900"
          >
            {semesters.map((m) => (
              <option key={m.semester} value={m.semester}>{semesterName(m.semester)}</option>
            ))}
          </select>
        </label>
        </div>
      </header>

      <div className="grid flex-1 grid-cols-1 gap-6 lg:grid-cols-[20rem_minmax(0,1fr)]">
        <aside className="min-w-0 space-y-3">
          <CourseSearch index={index} selected={new Set(st.codes)} onAdd={(code) => update((s) => ({ ...s, codes: s.codes.includes(code) ? s.codes : [...s.codes, code] }))} />
          <CourseList
            courses={chosen}
            excluded={excluded}
            shown={shown}
            onRemove={(code) => update((s) => ({ ...s, codes: s.codes.filter((c) => c !== code) }))}
            onToggleSection={(id) => update((s) => ({ ...s, excluded: s.excluded.includes(id) ? s.excluded.filter((x) => x !== id) : [...s.excluded, id] }))}
            onSetSections={(ids, include) =>
              update((s) => ({ ...s, excluded: include ? s.excluded.filter((x) => !ids.includes(x)) : [...new Set([...s.excluded, ...ids])] }))
            }
          />
        </aside>

        <main className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <div className="flex items-center rounded-lg border border-stone-300 bg-white dark:border-stone-700 dark:bg-stone-900">
              <button type="button" onClick={() => go(-1)} disabled={total < 2} className="px-3 py-1.5 disabled:opacity-30" aria-label="Previous schedule">◀</button>
              <span className="min-w-28 text-center tabular-nums">
                {total ? `${Math.min(idx, total - 1) + 1} / ${total}${result.truncated ? '+' : ''}` : '0 schedules'}
              </span>
              <button type="button" onClick={() => go(1)} disabled={total < 2} className="px-3 py-1.5 disabled:opacity-30" aria-label="Next schedule">▶</button>
            </div>
            <select
              value={st.sort}
              onChange={(e) => update((s) => ({ ...s, sort: e.target.value as SortKey }))}
              className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
              aria-label="Sort schedules"
            >
              {(Object.keys(SORTS) as SortKey[]).map((k) => <option key={k} value={k}>{SORTS[k].label}</option>)}
            </select>
            <select
              value={st.clashes}
              onChange={(e) => update((s) => ({ ...s, clashes: e.target.value as ClashMode }))}
              className="rounded-lg border border-stone-300 bg-white px-2 py-1.5 dark:border-stone-700 dark:bg-stone-900"
              aria-label="Allowed clashes"
              title="Spare hours are optional slots some courses reserve. Once any clash is allowed, spare-hour clashes don't count toward the limit."
            >
              {CLASH_MODES.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
            <div className="ml-auto flex flex-wrap gap-2">
              {st.blocked.some(Boolean) && (
                <Btn onClick={() => update((s) => ({ ...s, blocked: defaults().blocked }))}>Clear blocked</Btn>
              )}
              {current && (
                <Btn onClick={() => copy(current.groups.map((g) => g.sections.map((x) => x.id).join(' / ')).join('\n'), 'Sections copied')}>Copy sections</Btn>
              )}
              {current && <Btn onClick={exportPng}>Save PNG</Btn>}
              <Btn onClick={() => copy(location.origin + location.pathname + toHash(sem, st), 'Link copied')} disabled={!st.codes.length}>Share link</Btn>
            </div>
          </div>

          {viewingShared && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-sky-300 bg-sky-50 px-3 py-2 text-sm text-sky-900 dark:border-sky-800 dark:bg-sky-950 dark:text-sky-100">
              <span className="mr-auto">You are viewing a shared plan. Your own courses are safe.</span>
              <Btn onClick={() => leaveShared(true)}>Back to mine</Btn>
              <Btn onClick={() => leaveShared(false)}>Keep this one</Btn>
            </div>
          )}

          {gone.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
              <span className="mr-auto">{gone.join(', ')}: not on STARS this semester, so left out.</span>
              <Btn onClick={() => update((s) => ({ ...s, codes: s.codes.filter((c) => !gone.includes(c)) }))}>Remove</Btn>
            </div>
          )}

          <Status total={total} truncated={result.truncated} impossible={result.impossible} noHours={noHours} known={new Set(unknown.map((u) => u.code))} skipped={!st.unknownHours && unknown.length > 0} hasCourses={!!chosen.length} />

          {unknown.length > 0 && (
            <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-stone-600 dark:text-stone-300">
              <input type="checkbox" checked={st.unknownHours} onChange={(e) => update((s) => ({ ...s, unknownHours: e.target.checked }))} className="accent-stone-700" />
              <span>
                Include sections without hours on STARS{' '}
                <span className="text-stone-500">({unknown.map((u) => `${u.code}: ${u.ids.length} ${u.ids.length === 1 ? 'section' : 'sections'}`).join(', ')})</span>
              </span>
            </label>
          )}

          {current && (
            <p className="text-xs text-stone-500 tabular-nums">
              {current.stats.days} {current.stats.days === 1 ? 'day' : 'days'} on campus · {current.stats.gaps} empty {current.stats.gaps === 1 ? 'hour' : 'hours'} between classes
              {current.clash > 0 && <span className="font-semibold text-red-600 dark:text-red-400"> · {current.clash} clashing {current.clash === 1 ? 'hour' : 'hours'}</span>}
            </p>
          )}

          {clashes.length > 0 && <ClashList clashes={clashes} />}

          <div className="rounded-xl border border-stone-200 bg-white p-2 shadow-sm dark:border-stone-800 dark:bg-stone-900">
            <WeekGrid
              schedule={current}
              colorOf={colorOf}
              blocked={st.blocked}
              onToggleCell={(d, s) => update((x) => toggleBit(x, d, 1 << s))}
              onToggleDay={(d) => update((x) => toggleBit(x, d, x.blocked[d] === (1 << 14) - 1 ? x.blocked[d] : ~x.blocked[d] & ((1 << 14) - 1)))}
            />
          </div>
          <p className="text-xs text-stone-500">Click an empty cell to block that hour; click a day name to block the whole day. Use ← → to flip through schedules.</p>
        </main>
      </div>

      <footer className="mt-8 border-t border-stone-200 pt-3 text-xs text-stone-500 dark:border-stone-800">
        Unofficial. Data from STARS, last updated {new Date(data.meta.scrapedAt).toLocaleString()}. Always confirm on STARS before registering.
      </footer>

      {toast && (
        <div role="status" className="fixed bottom-4 left-1/2 -translate-x-1/2 rounded-lg bg-stone-900 px-3 py-2 text-sm text-white shadow-lg dark:bg-stone-100 dark:text-stone-900">
          {toast}
        </div>
      )}
    </div>
  )
}

interface StatusProps {
  total: number
  truncated: boolean
  impossible: string[]
  noHours: Group[]
  /** courses that also have sections with known hours */
  known: Set<string>
  /** some sections were left out because they have no hours */
  skipped: boolean
  hasCourses: boolean
}

function Status({ total, truncated, impossible, noHours, known, skipped, hasCourses }: StatusProps) {
  const msgs: string[] = []
  if (impossible.length) msgs.push(`${impossible.join(', ')}: no section left. Re-enable sections or unblock hours.`)
  else if (hasCourses && !total) msgs.push('These courses always clash. Try enabling more sections, unblocking hours, or allowing clashes.')
  if (truncated) msgs.push(`Showing the best of the first ${total.toLocaleString()} schedules. Remove sections to narrow it down.`)
  if (hasCourses && !total && skipped) msgs.push('Sections without hours are left out. You can include them below, but they may clash once announced.')
  const all = noHours.filter((g) => !known.has(g.course.code)).map((g) => g.course.code)
  if (all.length) msgs.push(`${all.join(', ')}: hours not announced on STARS yet, so not shown on the grid. They may clash once announced.`)
  for (const g of noHours.filter((x) => known.has(x.course.code)))
    msgs.push(`This option uses ${g.course.code} sections whose hours are not on STARS yet (Sec ${sectionNums(g.sections.map((s) => s.id))}). Other ${g.course.code} sections have known hours.`)
  if (!msgs.length) return null
  return (
    <div className="space-y-1 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100">
      {msgs.map((m) => <p key={m}>{m}</p>)}
    </div>
  )
}

function ClashList({ clashes }: { clashes: ReturnType<typeof findClashes> }) {
  // one line per set of courses, listing every hour they share
  const byCourses = new Map<string, { hours: string[]; spare: boolean }>()
  for (const c of clashes) {
    const key = c.codes.join(' × ')
    const e = byCourses.get(key) ?? { hours: [], spare: true }
    e.hours.push(`${DAYS[c.day]} ${slotStart(c.slot)} - ${slotEnd(c.slot)}${c.spare ? ' (spare)' : ''}`)
    e.spare &&= c.spare
    byCourses.set(key, e)
  }
  const allSpare = clashes.every((c) => c.spare)
  return (
    <div
      className={`space-y-0.5 rounded-lg border px-3 py-2 text-sm ${
        allSpare
          ? 'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-100'
          : 'border-red-300 bg-red-50 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100'
      }`}
    >
      <p className="font-semibold">{allSpare ? 'Clashes on spare hours' : 'Clashes in this schedule'}</p>
      {[...byCourses].map(([codes, e]) => (
        <p key={codes}>
          <span className="font-medium">{codes}</span>: {e.hours.join(', ')}
        </p>
      ))}
    </div>
  )
}

function Btn(props: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 hover:bg-stone-100 disabled:opacity-40 dark:border-stone-700 dark:bg-stone-900 dark:hover:bg-stone-800"
    />
  )
}

function Centered({ children }: { children: React.ReactNode }) {
  return <div className="grid min-h-screen place-items-center text-stone-500">{children}</div>
}
