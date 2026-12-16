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

interface Block {
  key: string
  code: string
  spare: boolean
  color: string
  line: string
  lecturers: string
  title: string
}

const ROW = '3.75rem' // one 50-minute class hour + 10-minute break

export function WeekGrid({ schedule, colorOf, blocked, onToggleCell, onToggleDay }: Props) {
  const usesWeekend = (d: number) => !!schedule?.mask[d] || !!blocked[d]
  const days = DAYS.map((_, i) => i).filter((i) => i < 5 || usesWeekend(i))
  const col = (d: number) => days.indexOf(d) + 2
  const cols = `6.5rem repeat(${days.length}, minmax(0, 1fr))`

  // one block per class hour (a 4-hour lab shows as 4 stacked blocks); clashing courses share a cell
  const cells = new Map<number, Block[]>()
  for (const g of schedule?.groups ?? []) {
    const sec = g.sections[0]
    const color = colorAt(colorOf(g.course.code)).block
    const nums = sectionNums(g.sections.map((x) => x.id))
    const allNums = g.sections.map((x) => Number(sectionNo(x.id))).join('/')
    const lecturers = instructorsOf(g.sections)
    sec.sessions.forEach((ses, k) => {
      const d = DAY_INDEX[ses.day]
      if (!days.includes(d)) return
      const kind = kindLabel(ses.kind)
      for (let slot = ses.start; slot <= ses.end; slot++) {
        const key = d * SLOTS + slot
        const list = cells.get(key) ?? []
        if (list.some((b) => b.code === g.course.code)) continue
        list.push({
          key: `${sec.id}-${k}-${slot}`,
          code: g.course.code,
          spare: !!ses.spare,
          color,
          line: `Sec ${nums}${kind ? ` · ${kind}` : ''}${ses.spare ? ' · Spare' : ''}`,
          lecturers: shortInstructors(lecturers),
          title: `${g.course.code} – ${g.course.title}\nSection ${allNums}\n${lecturers.join(', ') || 'Instructor TBA'}\n${ses.day} ${slotStart(slot)}–${slotEnd(slot)}${ses.spare ? '\nSpare hour' : ''}`,
        })
        cells.set(key, list)
      }
    })
  }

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
        {[...cells].map(([key, blocks]) => {
          const d = Math.floor(key / SLOTS)
          const slot = key % SLOTS
          const clash = blocks.length > 1
          // a clash where only spare hours overlap is allowed for free, so it gets a softer outline
          const hardClash = blocks.filter((b) => !b.spare).length > 1
          return (
            <div
              key={key}
              className={`z-10 m-px flex min-w-0 gap-px ${clash ? `rounded-md ring-2 ${hardClash ? 'ring-pink-500' : 'ring-pink-300 dark:ring-pink-400/60'}` : ''}`}
              style={{ gridColumn: col(d), gridRow: slot + 2 }}
            >
              {blocks.map((b) => (
                <div
                  key={b.key}
                  title={`${b.title}${clash ? `\nClashes with ${blocks.filter((o) => o !== b).map((o) => o.code).join(', ')}` : ''}`}
                  className={`min-w-0 flex-1 cursor-default overflow-hidden rounded-md border-l-4 px-1.5 py-1 leading-[1.4] shadow-sm ${b.color}`}
                >
                  <div className="truncate font-semibold">{b.code}</div>
                  <div className="truncate opacity-75">{b.line}</div>
                  <div className="truncate opacity-75">{b.lecturers}</div>
                </div>
              ))}
            </div>
          )
        })}
      </div>
    </div>
  )
}
