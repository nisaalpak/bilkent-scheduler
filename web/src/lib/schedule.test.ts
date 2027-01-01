import { describe, expect, it } from 'vitest'
import type { Course, Section, Session } from '../types'
import { computeStats, emptyMask, findClashes, generate, unknownSections, type Options, type Pick } from './schedule'
import { buildIndex, searchCourses } from './search'
import { shortInstructors } from './format'
import { defaults, fromHash, toHash } from './storage'

const ses = (day: Session['day'], start: number, end = start, spare = false): Session => ({ day, start, end, kind: 'lecture', spare })
const sec = (id: string, sessions: Session[]): Section => ({ id, number: 1, instructors: [], quota: null, available: null, sessions })
const course = (code: string, sections: Section[]): Course => ({ code, title: code, credits: 3, ects: 6, sections })
const pick = (c: Course, excluded: string[] = []): Pick => ({ course: c, excluded: new Set(excluded) })
const opts = (o: Partial<Options> = {}): Options => ({ spareBusy: true, maxClash: 0, blocked: emptyMask(), limit: 1000, ...o })

const A = course('A 1', [sec('A-1', [ses('Mon', 0, 1)]), sec('A-2', [ses('Tue', 0, 1)])])
const B = course('B 1', [sec('B-1', [ses('Mon', 1)]), sec('B-2', [ses('Wed', 3)])])

describe('generate', () => {
  it('finds all non-conflicting combinations', () => {
    const r = generate([pick(A), pick(B)], opts())
    const ids = r.schedules.map((s) => s.groups.map((g) => g.sections[0].id).join('+')).sort()
    expect(ids).toEqual(['A-1+B-2', 'A-2+B-1', 'A-2+B-2'])
  })

  it('keeps the user course order in results', () => {
    const r = generate([pick(B), pick(course('C', [sec('C-1', [ses('Fri', 0)])]))], opts())
    expect(r.schedules[0].groups.map((g) => g.course.code)).toEqual(['B 1', 'C'])
  })

  it('respects excluded sections', () => {
    const r = generate([pick(A, ['A-2']), pick(B)], opts())
    expect(r.schedules).toHaveLength(1)
  })

  it('respects blocked time', () => {
    const blocked = emptyMask()
    blocked[0] = 0b11 // Mon 08:30-10:20
    const r = generate([pick(A), pick(B)], opts({ blocked }))
    expect(r.schedules.map((s) => s.groups[0].sections[0].id)).toEqual(['A-2'])
  })

  it('reports impossible courses', () => {
    const r = generate([pick(A, ['A-1', 'A-2']), pick(B)], opts())
    expect(r.impossible).toEqual(['A 1'])
    expect(r.schedules).toHaveLength(0)
  })

  it('spare hours can be ignored', () => {
    const X = course('X', [sec('X-1', [ses('Mon', 0, 0, true)])])
    const Y = course('Y', [sec('Y-1', [ses('Mon', 0)])])
    expect(generate([pick(X), pick(Y)], opts()).schedules).toHaveLength(0)
    expect(generate([pick(X), pick(Y)], opts({ spareBusy: false })).schedules).toHaveLength(1)
  })

  it('allows clashes up to the limit, fewest first', () => {
    // A-1 (Mon 0-1) with B-1 (Mon 1) clashes for one hour
    expect(generate([pick(A), pick(B)], opts({ spareBusy: false, maxClash: 1 })).schedules.map((s) => s.clash)).toEqual([0, 0, 0, 1])
    const X = course('X', [sec('X-1', [ses('Mon', 0, 2)])])
    const Y = course('Y', [sec('Y-1', [ses('Mon', 0, 1)])])
    expect(generate([pick(X), pick(Y)], opts({ spareBusy: false, maxClash: 1 })).schedules).toHaveLength(0)
    expect(generate([pick(X), pick(Y)], opts({ spareBusy: false, maxClash: Infinity })).schedules[0].clash).toBe(2)
  })

  it('spare-hour clashes are free but still reported', () => {
    const X = course('X', [sec('X-1', [ses('Mon', 0, 0, true), ses('Tue', 3)])])
    const Y = course('Y', [sec('Y-1', [ses('Mon', 0), ses('Tue', 3)])])
    const r = generate([pick(X), pick(Y)], opts({ spareBusy: false, maxClash: 1 }))
    expect(r.schedules[0].clash).toBe(1) // Tue only
    expect(findClashes(r.schedules[0])).toEqual([
      { day: 0, slot: 0, codes: ['X', 'Y'], spare: true },
      { day: 1, slot: 3, codes: ['X', 'Y'], spare: false },
    ])
  })

  it('keeps sections apart when the same hour is spare in only one of them', () => {
    const c = course('C 1', [sec('C-1', [ses('Mon', 0), ses('Mon', 1, 1, true)]), sec('C-2', [ses('Mon', 0, 0, true), ses('Mon', 1)])])
    expect(generate([pick(c)], opts()).schedules).toHaveLength(2)
  })

  it('finds sections without hours only when others have hours', () => {
    const c = course('C 1', [sec('C-1', []), sec('C-2', [ses('Mon', 0)])])
    expect(unknownSections(pick(c))).toEqual(['C-1'])
    expect(unknownSections(pick(c, ['C-2']))).toEqual([])
  })

  it('groups sections with identical times', () => {
    const C = course('C', [sec('C-1', [ses('Thu', 2)]), sec('C-2', [ses('Thu', 2)]), sec('C-3', [ses('Fri', 2)])])
    const r = generate([pick(C)], opts())
    expect(r.schedules).toHaveLength(2)
    expect(r.schedules.find((s) => s.groups[0].sections.length === 2)).toBeTruthy()
  })

  it('caps results and stays fast on large inputs', () => {
    const big = Array.from({ length: 8 }, (_, c) =>
      course(`Big ${c}`, Array.from({ length: 10 }, (_, s) => sec(`B${c}-${s}`, [ses('Mon', (c + s) % 14), ses('Thu', s % 14)]))),
    )
    const t = performance.now()
    const r = generate(big.map((c) => pick(c)), opts({ limit: 5000 }))
    expect(performance.now() - t).toBeLessThan(2000)
    expect(r.schedules.length).toBeLessThanOrEqual(5000)
    const t2 = performance.now()
    const any = generate(big.map((c) => pick(c)), opts({ spareBusy: false, maxClash: Infinity, limit: 20000 }))
    expect(performance.now() - t2).toBeLessThan(3000)
    expect(any.schedules.length).toBeGreaterThan(0)
  })
})

describe('computeStats', () => {
  it('counts days and gaps', () => {
    const m = emptyMask()
    m[0] = 0b1001 // Mon slot 0 and 3 -> 2 gaps
    m[2] = 0b10
    expect(computeStats(m)).toMatchObject({ days: 2, gaps: 2, earliest: 0, latest: 3 })
  })
})

describe('searchCourses', () => {
  const idx = buildIndex([
    { ...course('CS 102', []), title: 'Algorithms and Programming II' },
    { ...course('CS 201', []), title: 'Fundamental Structures of Computer Science I' },
    { ...course('TURK 102', []), title: 'Türk Dili II' },
  ])
  it('matches compact codes', () => expect(searchCourses(idx, 'cs102')[0].code).toBe('CS 102'))
  it('matches title words', () => expect(searchCourses(idx, 'structures comp')[0].code).toBe('CS 201'))
  it('ignores Turkish accents', () => expect(searchCourses(idx, 'turk dili')[0].code).toBe('TURK 102'))
})

describe('shortInstructors', () => {
  it('abbreviates given names', () => expect(shortInstructors(['Hakkı Turgay Kaptanoğlu'])).toBe('H. T. Kaptanoğlu'))
  it('counts extra lecturers', () => expect(shortInstructors(['Aynur Dayanık', 'Fazlı Can'])).toBe('A. Dayanık +1'))
  it('handles missing names', () => expect(shortInstructors([])).toBe('TBA'))
})

describe('share link', () => {
  it('carries the whole plan', () => {
    const plan = { ...defaults(), codes: ['CS 102', 'MATH 102'], excluded: ['CS 102-001'], blocked: [1, 0, 0, 0, 8, 0, 0], sort: 'gaps' as const, clashes: 'any' as const, unknownHours: true }
    expect(fromHash(toHash('20262', plan))).toEqual({ sem: '20262', saved: plan })
  })
  it('ignores broken values and repeated courses', () => {
    expect(fromHash('#sem=20262&c=CS 102,CS 102&b=1.x&k=zzz&o=zzz')?.saved).toEqual({ codes: ['CS 102'], excluded: [] })
  })
})
