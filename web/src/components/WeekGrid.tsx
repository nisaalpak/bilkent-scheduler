import type { Mask, Schedule } from '../lib/schedule'
import { colorAt } from '../lib/colors'
import { instructorsOf, kindLabel, sectionNo, sectionNums, shortInstructors } from '../lib/format'
import { DAYS, DAY_INDEX, SLOTS, slotEnd, slotStart } from '../lib/time'

interface Props {
  schedule: Schedule | null
  colorOf: (code: string) => number
  blocked: Mask
  onToggleCell: (day: number, slot: number) => void
  onToggleDay: (day: number) => void
}

export function WeekGrid({ schedule, colorOf, blocked, onToggleCell, onToggleDay }: Props) {
  const usesWeekend = (d: number) => !!schedule?.mask[d] || !!blocked[d]
  const days = DAYS.map((_, i) => i).filter((i) => i < 5 || usesWeekend(i))
  const col = (d: number) => days.indexOf(d) + 2
  const cols = `3.5rem repeat(${days.length}, minmax(0, 1fr))`

  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[34rem] select-none text-xs" style={{ gridTemplateColumns: cols, gridTemplateRows: `2rem repeat(${SLOTS}, 3.25rem)` }}>
        {days.map((d) => (
          <button
            key={d}
            type="button"
            onClick={() => onToggleDay(d)}
            title="Block or unblock the whole day"
            className="sticky top-0 border-b border-stone-200 font-semibold text-stone-600 hover:text-stone-900 dark:border-stone-800 dark:text-stone-300 dark:hover:text-white"
            style={{ gridColumn: col(d), gridRow: 1 }}
          >
            {DAYS[d]}
          </button>
        ))}
        {Array.from({ length: SLOTS }, (_, s) => (
          <div key={s} className="pr-2 pt-0.5 text-right leading-tight text-stone-400 tabular-nums" style={{ gridColumn: 1, gridRow: s + 2 }}>
            {slotStart(s)}
          </div>
        ))}
        {days.flatMap((d) =>
          Array.from({ length: SLOTS }, (_, s) => {
            const isBlocked = !!(blocked[d] & (1 << s))
            return (
              <button
                key={`${d}-${s}`}
                type="button"
                aria-label={`${isBlocked ? 'Unblock' : 'Block'} ${DAYS[d]} ${slotStart(s)}`}
                onClick={() => onToggleCell(d, s)}
                className={`border-b border-l border-stone-200/70 hover:bg-stone-200/50 dark:border-stone-800 dark:hover:bg-stone-800/60 ${isBlocked ? 'blocked-cell' : ''}`}
                style={{ gridColumn: col(d), gridRow: s + 2 }}
              />
            )
          }),
        )}
        {schedule?.groups.flatMap((g) => {
          const sec = g.sections[0]
          const color = colorAt(colorOf(g.course.code))
          const nums = sectionNums(g.sections.map((x) => x.id))
          const allNums = g.sections.map((x) => Number(sectionNo(x.id))).join('/')
          const lecturers = instructorsOf(g.sections)
          return sec.sessions.map((ses, k) => {
            const d = DAY_INDEX[ses.day]
            if (!days.includes(d)) return null
            const kind = kindLabel(ses.kind)
            return (
              <div
                key={`${sec.id}-${k}`}
                title={`${g.course.code} – ${g.course.title}\nSection ${allNums}\n${lecturers.join(', ') || 'Instructor TBA'}\n${ses.day} ${slotStart(ses.start)}–${slotEnd(ses.end)}${ses.spare ? '\nSpare hour (S)' : ''}`}
                className={`pointer-events-none z-10 m-px overflow-hidden rounded-md border-l-4 px-1.5 py-1 leading-tight ${color.block} ${ses.spare ? 'opacity-60' : ''}`}
                style={{ gridColumn: col(d), gridRow: `${ses.start + 2} / ${ses.end + 3}` }}
              >
                <div className="truncate font-semibold">{g.course.code}</div>
                <div className="truncate opacity-75">
                  Sec {nums}
                  {kind && ` · ${kind}`}
                  {ses.spare && ' · S'}
                </div>
                <div className="truncate opacity-75">{shortInstructors(lecturers)}</div>
              </div>
            )
          })
        })}
      </div>
    </div>
  )
}
