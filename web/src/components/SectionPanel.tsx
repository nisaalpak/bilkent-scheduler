import { useMemo, useState } from 'react'
import type { Course } from '../types'
import { sectionNo, sessionsText } from '../lib/format'
import { norm } from '../lib/search'

interface Props {
  course: Course
  excluded: Set<string>
  shown: string[]
  onToggleSection: (id: string) => void
  onSetSections: (ids: string[], include: boolean) => void
}

const TBA = 'Instructor TBA'
const lecturersOf = (s: Course['sections'][number]) => (s.instructors.length ? s.instructors : [TBA])

export function SectionPanel({ course, excluded, shown, onToggleSection, onSetSections }: Props) {
  const [q, setQ] = useState('')
  const all = course.sections.map((s) => s.id)

  // lecturer -> their section ids, in section order
  const lecturers = useMemo(() => {
    const m = new Map<string, string[]>()
    for (const s of course.sections) for (const name of lecturersOf(s)) m.set(name, [...(m.get(name) ?? []), s.id])
    return [...m.entries()].sort((a, b) => a[0].localeCompare(b[0], 'tr'))
  }, [course])

  const nq = norm(q.trim())
  const matches = (name: string) => !nq || norm(name).includes(nq)
  const visibleLecturers = lecturers.filter(([name]) => matches(name))
  const visibleSections = course.sections.filter((s) => lecturersOf(s).some(matches))
  const everythingOn = all.every((id) => !excluded.has(id))

  // first pick narrows to that lecturer; later picks add or remove lecturers
  const pickLecturer = (ids: string[]) => {
    const on = ids.every((id) => !excluded.has(id))
    if (everythingOn) {
      onSetSections(all, false)
      onSetSections(ids, true)
    } else onSetSections(ids, !on)
  }

  const link = 'text-stone-500 underline-offset-2 hover:underline'
  return (
    <div className="border-t border-stone-100 px-3 py-2 dark:border-stone-800">
      {lecturers.length > 1 && (
        <>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Filter by lecturer…"
            aria-label="Filter sections by lecturer"
            className="mb-2 w-full rounded-md border border-stone-300 bg-white px-2 py-1 text-xs outline-none focus:border-stone-500 dark:border-stone-700 dark:bg-stone-950"
          />
          <div className="mb-2 flex max-h-32 flex-wrap gap-1 overflow-y-auto">
            {visibleLecturers.map(([name, ids]) => {
              const active = !everythingOn && ids.every((id) => !excluded.has(id))
              return (
                <button
                  key={name}
                  type="button"
                  onClick={() => pickLecturer(ids)}
                  aria-pressed={active}
                  className={`rounded-full border px-2 py-0.5 text-xs ${
                    active
                      ? 'border-stone-800 bg-stone-800 text-white dark:border-stone-200 dark:bg-stone-200 dark:text-stone-900'
                      : 'border-stone-300 text-stone-700 hover:border-stone-500 dark:border-stone-700 dark:text-stone-300'
                  }`}
                >
                  {name} <span className="opacity-60">{ids.length}</span>
                </button>
              )
            })}
            {!visibleLecturers.length && <span className="text-xs text-stone-500">No lecturer matches “{q}”.</span>}
          </div>
        </>
      )}
      <div className="mb-1 flex gap-3 text-xs">
        <button type="button" className={link} onClick={() => onSetSections(all, true)}>All</button>
        <button type="button" className={link} onClick={() => onSetSections(all, false)}>None</button>
        {nq && visibleSections.length > 0 && (
          <button
            type="button"
            className={link}
            onClick={() => {
              onSetSections(all, false)
              onSetSections(visibleSections.map((s) => s.id), true)
            }}
          >
            Only these {visibleSections.length}
          </button>
        )}
      </div>
      <ul className="space-y-1">
        {visibleSections.map((s) => (
          <li key={s.id}>
            <label className={`flex cursor-pointer gap-2 rounded px-1 py-1 text-xs hover:bg-stone-50 dark:hover:bg-stone-800 ${shown.includes(s.id) ? 'bg-stone-100 dark:bg-stone-800' : ''}`}>
              <input type="checkbox" checked={!excluded.has(s.id)} onChange={() => onToggleSection(s.id)} className="mt-0.5 accent-stone-700" />
              <span className="w-6 shrink-0 font-semibold tabular-nums">{Number(sectionNo(s.id))}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate">{s.instructors.join(', ') || TBA}</span>
                <span className="block text-stone-500">{sessionsText(s)}</span>
              </span>
              {s.available != null && <span className="shrink-0 text-stone-400 tabular-nums" title="Available quota">{s.available}</span>}
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}
