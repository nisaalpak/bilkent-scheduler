import { useMemo, useState } from 'react'
import type { Course } from '../types'
import { searchCourses, type Indexed } from '../lib/search'

interface Props {
  index: Indexed[]
  selected: Set<string>
  onAdd: (code: string) => void
}

export function CourseSearch({ index, selected, onAdd }: Props) {
  const [q, setQ] = useState('')
  const [active, setActive] = useState(0)
  const [open, setOpen] = useState(false)
  const results = useMemo(() => searchCourses(index, q), [index, q])

  const add = (c: Course) => {
    if (selected.has(c.code)) return
    onAdd(c.code)
    setQ('')
    setActive(0)
  }

  return (
    <div className="relative">
      <label htmlFor="course-search" className="sr-only">Search courses</label>
      <input
        id="course-search"
        value={q}
        onChange={(e) => { setQ(e.target.value); setActive(0); setOpen(true) }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setActive((a) => Math.min(a + 1, results.length - 1)) }
          if (e.key === 'ArrowUp') { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)) }
          if (e.key === 'Enter' && results[active]) add(results[active])
          if (e.key === 'Escape') setQ('')
        }}
        placeholder="Add a course: CS 201, math102, physics…"
        autoComplete="off"
        className="w-full rounded-lg border border-stone-300 bg-white px-3 py-2.5 text-sm shadow-sm outline-none placeholder:text-stone-400 focus:border-stone-500 focus:ring-2 focus:ring-stone-300 dark:border-stone-700 dark:bg-stone-900 dark:focus:ring-stone-700"
      />
      {open && q && (
        // preventDefault keeps the focus in the input, so a click on a result lands before the list closes
        <ul onMouseDown={(e) => e.preventDefault()} className="absolute z-20 mt-1 max-h-80 w-full overflow-auto rounded-lg border border-stone-200 bg-white py-1 shadow-lg dark:border-stone-700 dark:bg-stone-900">
          {results.length === 0 && <li className="px-3 py-2 text-sm text-stone-500">No course matches “{q}”.</li>}
          {results.map((c, i) => {
            const has = selected.has(c.code)
            const noHours = c.sections.every((s) => !s.sessions.length)
            return (
              <li key={c.code}>
                <button
                  type="button"
                  disabled={has}
                  onMouseEnter={() => setActive(i)}
                  onClick={() => add(c)}
                  className={`flex w-full items-baseline gap-2 px-3 py-1.5 text-left text-sm disabled:opacity-40 ${i === active ? 'bg-stone-100 dark:bg-stone-800' : ''}`}
                >
                  <span className="w-20 shrink-0 font-semibold tabular-nums">{c.code}</span>
                  <span className="min-w-0 flex-1 truncate text-stone-600 dark:text-stone-300">{c.title}</span>
                  <span className="shrink-0 text-xs text-stone-400">
                    {has ? 'added' : noHours ? 'no hours yet' : `${c.sections.length} sec`}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
