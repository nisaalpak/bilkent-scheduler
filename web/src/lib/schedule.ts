import type { Course, Section } from '../types'
import { DAY_INDEX, SLOTS } from './time'

/** One 14-bit integer per day (Mon..Sun). Bit i = slot i is occupied. */
export type Mask = number[]

export const emptyMask = (): Mask => [0, 0, 0, 0, 0, 0, 0]

export function sectionMask(s: Section, spareBusy: boolean): Mask {
  const m = emptyMask()
  for (const ses of s.sessions) {
    if (ses.spare && !spareBusy) continue
    for (let i = ses.start; i <= ses.end; i++) m[DAY_INDEX[ses.day]] |= 1 << i
  }
  return m
}

export function overlaps(a: Mask, b: Mask): boolean {
  for (let d = 0; d < 7; d++) if (a[d] & b[d]) return true
  return false
}

/** Sections of one course that meet at exactly the same times. Picking any of them gives the same week. */
export interface Group {
  course: Course
  sections: Section[]
  mask: Mask
}

export interface Pick {
  course: Course
  excluded: Set<string> // section ids the user turned off
}

export interface Options {
  spareBusy: boolean
  blocked: Mask
  limit: number
}

export interface Schedule {
  groups: Group[]
  mask: Mask
  stats: Stats
}

export interface Result {
  schedules: Schedule[]
  truncated: boolean
  /** courses that have no usable section at all (all excluded or all hit blocked times) */
  impossible: string[]
}

export function buildGroups(p: Pick, opts: Options): Group[] {
  const byKey = new Map<string, Group>()
  for (const s of p.course.sections) {
    if (p.excluded.has(s.id)) continue
    const mask = sectionMask(s, opts.spareBusy)
    if (overlaps(mask, opts.blocked)) continue
    const key = mask.join(',')
    const g = byKey.get(key)
    if (g) g.sections.push(s)
    else byKey.set(key, { course: p.course, sections: [s], mask })
  }
  return [...byKey.values()]
}

export function generate(picks: Pick[], opts: Options): Result {
  const lists = picks.map((p) => buildGroups(p, opts))
  const impossible = picks.filter((_, i) => lists[i].length === 0).map((p) => p.course.code)
  if (picks.length === 0 || impossible.length) return { schedules: [], truncated: false, impossible }

  // fewest options first: prunes the search tree early
  const order = lists.map((_, i) => i).sort((a, b) => lists[a].length - lists[b].length)
  const sorted = order.map((i) => lists[i])
  const occ = emptyMask()
  const chosen: Group[] = []
  const schedules: Schedule[] = []
  let truncated = false

  const rec = (i: number): void => {
    if (truncated) return
    if (i === sorted.length) {
      if (schedules.length >= opts.limit) {
        truncated = true
        return
      }
      const mask = occ.slice()
      // restore the user's course order for display
      const groups = order.map((_, k) => chosen[order.indexOf(k)])
      schedules.push({ groups, mask, stats: computeStats(mask) })
      return
    }
    for (const g of sorted[i]) {
      if (overlaps(occ, g.mask)) continue
      for (let d = 0; d < 7; d++) occ[d] |= g.mask[d]
      chosen.push(g)
      rec(i + 1)
      chosen.pop()
      for (let d = 0; d < 7; d++) occ[d] ^= g.mask[d]
    }
  }
  rec(0)
  return { schedules, truncated, impossible }
}

export interface Stats {
  days: number // days with at least one class
  gaps: number // empty hours between first and last class, summed over days
  firstSum: number // sum of first-class slot over active days (higher = later starts)
  lastSum: number // sum of last-class slot over active days (lower = earlier finishes)
  earliest: number
  latest: number
}

export function computeStats(mask: Mask): Stats {
  let days = 0, gaps = 0, firstSum = 0, lastSum = 0, earliest = SLOTS, latest = -1
  for (const m of mask) {
    if (!m) continue
    days++
    const first = 31 - Math.clz32(m & -m)
    const last = 31 - Math.clz32(m)
    let used = 0
    for (let x = m; x; x &= x - 1) used++
    gaps += last - first + 1 - used
    firstSum += first
    lastSum += last
    earliest = Math.min(earliest, first)
    latest = Math.max(latest, last)
  }
  return { days, gaps, firstSum, lastSum, earliest, latest }
}

export type SortKey = 'balanced' | 'gaps' | 'days' | 'late' | 'early'

export const SORTS: Record<SortKey, { label: string; cmp: (a: Stats, b: Stats) => number }> = {
  balanced: { label: 'Balanced', cmp: (a, b) => a.gaps * 2 + a.days * 3 - (b.gaps * 2 + b.days * 3) || a.gaps - b.gaps },
  gaps: { label: 'Fewest gaps', cmp: (a, b) => a.gaps - b.gaps || a.days - b.days },
  days: { label: 'Fewest days', cmp: (a, b) => a.days - b.days || a.gaps - b.gaps },
  late: { label: 'Start late', cmp: (a, b) => b.earliest - a.earliest || b.firstSum - a.firstSum || a.gaps - b.gaps },
  early: { label: 'Finish early', cmp: (a, b) => a.latest - b.latest || a.lastSum - b.lastSum || a.gaps - b.gaps },
}
