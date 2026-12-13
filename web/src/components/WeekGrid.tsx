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

const ROW = '3.75rem' // one 50-minute class hour + 10-minute break

export function WeekGrid({ schedule, colorOf, blocked, onToggleCell, onToggleDay }: Props) {
  const usesWeekend = (d: number) => !!schedule?.mask[d] || !!blocked[d]
  const days = DAYS.map((_, i) => i).filter((i) => i < 5 || usesWeekend(i))
  const col = (d: number) => days.indexOf(d) + 2
  const cols = `6.5rem repeat(${days.length}, minmax(0, 1fr))`

  return (
    <div className="overflow-x-auto">
      <div className="grid min-w-[38rem] select-none text-xs" style={{ gridTemplateColumns: cols, gridTemplateRows: `2rem repeat(${SLOTS}, ${ROW})` }}>
        <div className="flex items-center justify-center border-b border-stone-200 bg-stone-100 font-semibold text-stone-600 dark:border-stone-800 dark:bg-stone-800/60 dark:text-stone-300" style={{ gridColumn: 1, gridRow: 1 }}>
          Hours
        </div>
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
          <div
            key={s}
            className="flex items-center justify-center whitespace-nowrap border-b border-stone-200/70 bg-stone-100 font-medium text-stone-700 tabular-nums dark:border-stone-800 dark:bg-stone-800/60 dark:text-stone-300"
            style={{ gridColumn: 1, gridRow: s + 2 }}
          >
            {slotStart(s)} - {slotEnd(s)}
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
          // one block per class hour, so a 4-hour lab shows as 4 stacked blocks
          return sec.sessions.flatMap((ses, k) => {
            const d = DAY_INDEX[ses.day]
            if (!days.includes(d)) return []
            const kind = kindLabel(ses.kind)
            return Array.from({ length: ses.end - ses.start + 1 }, (_, h) => {
              const slot = ses.start + h
              return (
                <div
                  key={`${sec.id}-${k}-${h}`}
                  title={`${g.course.code} – ${g.course.title}\nSection ${allNums}\n${lecturers.join(', ') || 'Instructor TBA'}\n${ses.day} ${slotStart(slot)}–${slotEnd(slot)}${ses.spare ? '\nSpare hour' : ''}`}
                  className={`z-10 m-px cursor-default overflow-hidden rounded-md border-l-4 px-1.5 py-1 leading-[1.4] shadow-sm ${color.block}`}
                  style={{ gridColumn: col(d), gridRow: slot + 2 }}
                >
                  <div className="truncate font-semibold">{g.course.code}</div>
                  <div className="truncate opacity-75">
                    Sec {nums}
                    {kind && ` · ${kind}`}
                    {ses.spare && ' · Spare'}
                  </div>
                  <div className="truncate opacity-75">{shortInstructors(lecturers)}</div>
                </div>
              )
            })
          })
        })}
      </div>
    </div>
  )
}
