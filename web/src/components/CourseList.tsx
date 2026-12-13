import { useState } from 'react'
import type { Course } from '../types'
import { colorAt } from '../lib/colors'
import { SectionPanel } from './SectionPanel'
import { instructorsOf, sectionNums } from '../lib/format'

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
        <span>{courses.length} {courses.length === 1 ? 'course' : 'courses'}</span>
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
              <SectionPanel course={c} excluded={excluded} shown={sh} onToggleSection={onToggleSection} onSetSections={onSetSections} />
            )}
          </div>
        )
      })}
    </div>
  )
}
