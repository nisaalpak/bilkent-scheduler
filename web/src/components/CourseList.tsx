import { useState } from 'react'
import type { Course } from '../types'
import { colorAt } from '../lib/colors'
import { instructorsOf, sectionNo, sectionNums, sessionsText } from '../lib/format'

interface Props {
  courses: Course[]
  excluded: Set<string>
  shown: Map<string, string[]> // course code -> section ids in the schedule on screen
  onToggleSection: (id: string) => void
  onSetSections: (ids: string[], include: boolean) => void
  onRemove: (code: string) => void
}

export function CourseList({ courses, excluded, shown, onToggleSection, onSetSections, onRemove }: Props) {
  const [open, setOpen] = useState<string | null>(null)
  if (!courses.length)
    return (
      <p className="rounded-lg border border-dashed border-stone-300 p-4 text-sm text-stone-500 dark:border-stone-700">
        Search for the courses you plan to take. Every combination of sections that doesn’t clash will show up on the right.
      </p>
    )

  const credits = courses.reduce((t, c) => t + (c.credits ?? 0), 0)
  const ects = courses.reduce((t, c) => t + (c.ects ?? 0), 0)

  return (
    <div className="space-y-2">
      <div className="flex justify-between px-1 text-xs text-stone-500">
        <span>{courses.length} courses</span>
        <span className="tabular-nums">{credits} credits · {ects} ECTS</span>
      </div>
      {courses.map((c, i) => {
        const on = c.sections.filter((s) => !excluded.has(s.id)).length
        const isOpen = open === c.code
        const sh = shown.get(c.code) ?? []
        return (
          <div key={c.code} className="rounded-lg border border-stone-200 bg-white dark:border-stone-800 dark:bg-stone-900">
            <div className="flex items-center gap-2 px-3 py-2">
              <span className={`size-2.5 shrink-0 rounded-full ${colorAt(i).dot}`} />
              <button type="button" onClick={() => setOpen(isOpen ? null : c.code)} className="min-w-0 flex-1 text-left" aria-expanded={isOpen}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="whitespace-nowrap font-semibold">{c.code}</span>
                  <span className="truncate text-xs text-stone-500 tabular-nums">
                    {sh.length ? `Sec ${sectionNums(sh)} · ` : ''}
                    {on}/{c.sections.length} on
                  </span>
                </div>
                <div className="truncate text-xs text-stone-500">{c.title}</div>
                {sh.length > 0 && (
                  <div className="truncate text-xs text-stone-700 dark:text-stone-300">
                    {instructorsOf(c.sections.filter((s) => sh.includes(s.id))).join(', ') || 'Instructor TBA'}
                  </div>
                )}
              </button>
              <button type="button" onClick={() => setOpen(isOpen ? null : c.code)} className="rounded px-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200" aria-label="Toggle sections">
                {isOpen ? '▴' : '▾'}
              </button>
              <button type="button" onClick={() => onRemove(c.code)} className="rounded px-1.5 text-stone-400 hover:text-rose-600" aria-label={`Remove ${c.code}`}>
                ✕
              </button>
            </div>
            {isOpen && (
              <div className="border-t border-stone-100 px-3 py-2 dark:border-stone-800">
                <div className="mb-1 flex gap-3 text-xs">
                  <button type="button" className="text-stone-500 underline-offset-2 hover:underline" onClick={() => onSetSections(c.sections.map((s) => s.id), true)}>All</button>
                  <button type="button" className="text-stone-500 underline-offset-2 hover:underline" onClick={() => onSetSections(c.sections.map((s) => s.id), false)}>None</button>
                </div>
                <ul className="space-y-1">
                  {c.sections.map((s) => (
                    <li key={s.id}>
                      <label className={`flex cursor-pointer gap-2 rounded px-1 py-1 text-xs hover:bg-stone-50 dark:hover:bg-stone-800 ${sh.includes(s.id) ? 'bg-stone-100 dark:bg-stone-800' : ''}`}>
                        <input type="checkbox" checked={!excluded.has(s.id)} onChange={() => onToggleSection(s.id)} className="mt-0.5 accent-stone-700" />
                        <span className="w-6 shrink-0 font-semibold tabular-nums">{Number(sectionNo(s.id))}</span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate">{s.instructors.join(', ') || 'Instructor TBA'}</span>
                          <span className="block text-stone-500">{sessionsText(s)}</span>
                        </span>
                        {s.available != null && <span className="shrink-0 text-stone-400 tabular-nums" title="Available quota">{s.available}</span>}
                      </label>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
