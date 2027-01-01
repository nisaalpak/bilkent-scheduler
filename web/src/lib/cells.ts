import { colorAt } from './colors'
import { instructorsOf, kindLabel, sectionNo, sectionNums, shortInstructors } from './format'
import type { Schedule } from './schedule'
import { DAY_INDEX, SLOTS, slotEnd, slotStart } from './time'

export interface Block {
  key: string
  code: string
  spare: boolean
  color: string
  line: string
  lecturers: string
  title: string
}

/**
 * What the week grid and the PNG export draw, keyed by day * SLOTS + slot.
 * One block per class hour (a 4-hour lab is 4 stacked blocks); clashing courses share a cell.
 */
export function buildCells(schedule: Schedule | null, colorOf: (code: string) => number): Map<number, Block[]> {
  const cells = new Map<number, Block[]>()
  for (const g of schedule?.groups ?? []) {
    const sec = g.sections[0]
    const color = colorAt(colorOf(g.course.code)).block
    const nums = sectionNums(g.sections.map((x) => x.id))
    const allNums = g.sections.map((x) => Number(sectionNo(x.id))).join('/')
    const lecturers = instructorsOf(g.sections)
    sec.sessions.forEach((ses, k) => {
      const kind = kindLabel(ses.kind)
      for (let slot = ses.start; slot <= ses.end; slot++) {
        const key = DAY_INDEX[ses.day] * SLOTS + slot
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
  return cells
}
