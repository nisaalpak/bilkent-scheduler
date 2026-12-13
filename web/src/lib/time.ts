import type { Day } from '../types'

export const DAYS: Day[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
export const DAY_INDEX: Record<Day, number> = { Mon: 0, Tue: 1, Wed: 2, Thu: 3, Fri: 4, Sat: 5, Sun: 6 }
export const SLOTS = 14 // 08:30 … 21:30

const pad = (n: number) => String(n).padStart(2, '0')
export const slotStart = (i: number) => `${pad(8 + i)}:30`
export const slotEnd = (i: number) => `${pad(9 + i)}:20`

/** "20262" -> "2026-2027 Spring" */
export function semesterName(code: string): string {
  const y = Number(code.slice(0, 4))
  const t = ({ '1': 'Fall', '2': 'Spring', '3': 'Summer' } as Record<string, string>)[code[4]] ?? code[4]
  return `${y}-${y + 1} ${t}`
}
