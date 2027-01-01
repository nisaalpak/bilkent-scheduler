import type { Course, Section } from '../types'
import { DAY_INDEX, SLOTS } from './time'

/** One 14-bit integer per day (Mon..Sun). Bit i = slot i is occupied. */
export type Mask = number[]

export const emptyMask = (): Mask => [0, 0, 0, 0, 0, 0, 0]

/** Hours of a section, split into regular hours and spare hours. */
export function sectionMasks(s: Section): { hard: Mask; spare: Mask } {
  const hard = emptyMask()
  const spare = emptyMask()
  for (const ses of s.sessions) {
    const m = ses.spare ? spare : hard
    for (let i = ses.start; i <= ses.end; i++) m[DAY_INDEX[ses.day]] |= 1 << i
  }
  return { hard, spare }
}

export function overlaps(a: Mask, b: Mask): boolean {
  for (let d = 0; d < 7; d++) if (a[d] & b[d]) return true
  return false
}

const popcount = (x: number) => {
  let n = 0
  for (; x; x &= x - 1) n++
  return n
}

/** Number of hours two masks share. */
export function overlapHours(a: Mask, b: Mask): number {
  let n = 0
  for (let d = 0; d < 7; d++) n += popcount(a[d] & b[d])
  return n
}

/** Sections of one course that meet at exactly the same times, with the same kind of hours. Picking any of them gives the same week. */
export interface Group {
  course: Course
  sections: Section[]
  /** hours that count as a clash when they overlap another course */
  hard: Mask
  /** hours that may overlap freely (spare hours, when spare clashes are allowed) */
  soft: Mask
}

export interface Pick {
  course: Course
  excluded: Set<string> // section ids the user turned off
}

export interface Options {
  /** spare hours count as clashes like any other hour */
  spareBusy: boolean
  /** clash hours allowed per schedule (Infinity = any) */
  maxClash: number
  blocked: Mask
  limit: number
}

export interface Schedule {
  groups: Group[]
  /** every hour taken, spare hours included */
  mask: Mask
  /** hours where two courses overlap, not counting free spare-hour overlaps */
  clash: number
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
    const m = sectionMasks(s)
    const hard = opts.spareBusy ? m.hard.map((h, d) => h | m.spare[d]) : m.hard
    const soft = opts.spareBusy ? emptyMask() : m.spare
    if (overlaps(hard, opts.blocked)) continue
    // spare hours and lab/lecture kinds are part of the key: a group is drawn with its first section's labels
    const kinds = s.sessions.map((x) => `${x.day}${x.start}-${x.end}${x.kind}`).sort()
    const key = `${m.hard.join(',')}|${m.spare.join(',')}|${kinds.join(',')}`
    const g = byKey.get(key)
    if (g) g.sections.push(s)
    else byKey.set(key, { course: p.course, sections: [s], hard, soft })
  }
  return [...byKey.values()]
}

/**
 * All combinations with at most `maxClash` clash hours. Searches clash-free schedules first,
 * then those with 1 clash hour, and so on, so the result limit never crowds out better schedules.
 */
export function generate(picks: Pick[], opts: Options): Result {
  const lists = picks.map((p) => buildGroups(p, opts))
  const impossible = picks.filter((_, i) => lists[i].length === 0).map((p) => p.course.code)
  if (picks.length === 0 || impossible.length) return { schedules: [], truncated: false, impossible }

  // fewest options first: prunes the search tree early
  const order = lists.map((_, i) => i).sort((a, b) => lists[a].length - lists[b].length)
  const sorted = order.map((i) => lists[i])
  const chosen: Group[] = []
  const schedules: Schedule[] = []
  let truncated = false
  let overBudget = false // some branch was cut for clashing more than the current pass allows

  const rec = (i: number, hard: Mask, all: Mask, clash: number, target: number): void => {
    if (truncated) return
    if (i === sorted.length) {
      if (clash !== target) return
      if (schedules.length >= opts.limit) {
        truncated = true
        return
      }
      // restore the user's course order for display
      const groups = order.map((_, k) => chosen[order.indexOf(k)])
      schedules.push({ groups, mask: all, clash, stats: computeStats(hard) })
      return
    }
    for (const g of sorted[i]) {
      const c = clash + overlapHours(hard, g.hard)
      if (c > target) {
        overBudget = true
        continue
      }
      chosen.push(g)
      rec(
        i + 1,
        hard.map((m, d) => m | g.hard[d]),
        all.map((m, d) => m | g.hard[d] | g.soft[d]),
        c,
        target,
      )
      chosen.pop()
    }
  }
  for (let target = 0; target <= opts.maxClash && !truncated; target++) {
    overBudget = false
    rec(0, emptyMask(), emptyMask(), 0, target)
    if (!overBudget) break // nothing clashes more than this: later passes would find nothing
  }
  return { schedules, truncated, impossible }
}

/** Parts of a schedule whose picked sections have no hours on STARS yet. Their real hours may still clash. */
export const withoutHours = (s: Schedule): Group[] => s.groups.filter((g) => !g.sections[0].sessions.length)

/** Enabled sections without announced hours, if the course also has enabled sections with known hours (else empty). */
export function unknownSections(p: Pick): string[] {
  const on = p.course.sections.filter((s) => !p.excluded.has(s.id))
  const unknown = on.filter((s) => !s.sessions.length)
  return unknown.length < on.length ? unknown.map((s) => s.id) : []
}

export interface Clash {
  day: number
  slot: number
  codes: string[]
  /** every hour in this slot except one is a spare hour, so the overlap is free */
  spare: boolean
}

/** Hours where two or more courses of a schedule meet at once. */
export function findClashes(s: Schedule): Clash[] {
  const cells = new Map<number, { codes: string[]; hard: number }>()
  for (const g of s.groups) {
    for (const ses of g.sections[0].sessions) {
      for (let slot = ses.start; slot <= ses.end; slot++) {
        const key = DAY_INDEX[ses.day] * SLOTS + slot
        const c = cells.get(key) ?? { codes: [], hard: 0 }
        if (!c.codes.includes(g.course.code)) c.codes.push(g.course.code)
        if (!ses.spare) c.hard++
        cells.set(key, c)
      }
    }
  }
  return [...cells]
    .filter(([, c]) => c.codes.length > 1)
    .sort(([a], [b]) => a - b)
    .map(([key, c]) => ({ day: Math.floor(key / SLOTS), slot: key % SLOTS, codes: c.codes, spare: c.hard <= 1 }))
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
