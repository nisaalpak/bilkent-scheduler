import { SORTS, type SortKey } from './schedule'

export interface Saved {
  codes: string[]
  excluded: string[]
  blocked: number[]
  sort: SortKey
  clashes: ClashMode
  /** also use sections without announced hours when a course has sections with known hours */
  unknownHours: boolean
}

/** How much overlap between courses is allowed. Spare-hour overlaps are free in every mode but 'none'. */
export type ClashMode = 'none' | 'spare' | '1' | '2' | '3' | 'any'

// a list, not an object: object keys like '1' would be reordered ahead of the others
export const CLASH_MODES: [ClashMode, string][] = [
  ['none', 'No clashes'],
  ['spare', 'Clashes on spare hours only'],
  ['1', 'Up to 1 clashing hour'],
  ['2', 'Up to 2 clashing hours'],
  ['3', 'Up to 3 clashing hours'],
  ['any', 'Any number of clashes'],
]

export function clashOptions(mode: ClashMode): { spareBusy: boolean; maxClash: number } {
  if (mode === 'none') return { spareBusy: true, maxClash: 0 }
  if (mode === 'spare') return { spareBusy: false, maxClash: 0 }
  return { spareBusy: false, maxClash: mode === 'any' ? Infinity : Number(mode) }
}

export const defaults = (): Saved => ({ codes: [], excluded: [], blocked: [0, 0, 0, 0, 0, 0, 0], sort: 'balanced', clashes: 'none', unknownHours: false })

const isClashMode = (v: unknown): v is ClashMode => CLASH_MODES.some(([k]) => k === v)
const isSort = (v: unknown): v is SortKey => typeof v === 'string' && Object.hasOwn(SORTS, v)

const key = (sem: string) => `bilkent-scheduler:v1:${sem}`

export function load(sem: string): Saved {
  try {
    const raw = localStorage.getItem(key(sem))
    if (raw) {
      const { spareBusy, ...saved } = JSON.parse(raw)
      // older saves had only a spare-hour checkbox
      const migrated: Partial<Saved> = spareBusy === false ? { clashes: 'spare' } : {}
      const s: Saved = { ...defaults(), ...migrated, ...saved }
      if (!isClashMode(s.clashes)) s.clashes = 'none'
      if (!isSort(s.sort)) s.sort = 'balanced'
      s.codes = [...new Set(s.codes)] // older versions could add a course twice
      return s
    }
  } catch { /* storage unavailable */ }
  return defaults()
}

export function save(sem: string, s: Saved) {
  try {
    localStorage.setItem(key(sem), JSON.stringify(s))
  } catch { /* storage unavailable */ }
}

// The visitor's own plan, kept aside while they look at a plan from a share link.
const ownKey = (sem: string) => `${key(sem)}:own`

/** Puts a shared plan on screen without losing the visitor's own one. */
export function openShared(sem: string, shared: Partial<Saved>) {
  const own = load(sem)
  const next: Saved = { ...defaults(), ...shared }
  const differs = (['codes', 'excluded', 'blocked'] as const).some((k) => own[k].join() !== next[k].join())
  try {
    // a second link must not replace the plan that was set aside for the first one
    if (own.codes.length && differs && !localStorage.getItem(ownKey(sem))) localStorage.setItem(ownKey(sem), JSON.stringify(own))
  } catch { /* storage unavailable */ }
  save(sem, next)
}

export function hasOwn(sem: string): boolean {
  try {
    return !!localStorage.getItem(ownKey(sem))
  } catch {
    return false
  }
}

/** Ends looking at a shared plan: go back to the visitor's own one, or keep the shared one. */
export function closeShared(sem: string, restore: boolean) {
  try {
    const own = localStorage.getItem(ownKey(sem))
    if (own && restore) localStorage.setItem(key(sem), own)
    localStorage.removeItem(ownKey(sem))
  } catch { /* storage unavailable */ }
}

/** Share link: #sem=20262&c=CS 102,MATH 102&x=CS 102-001&b=0.3.0.0.0.0.0&k=spare&o=gaps&h=1 */
export function toHash(sem: string, s: Saved): string {
  const p = new URLSearchParams({ sem, c: s.codes.join(',') })
  if (s.excluded.length) p.set('x', s.excluded.join(','))
  if (s.blocked.some(Boolean)) p.set('b', s.blocked.join('.'))
  if (s.clashes !== 'none') p.set('k', s.clashes)
  if (s.sort !== 'balanced') p.set('o', s.sort)
  if (s.unknownHours) p.set('h', '1')
  return '#' + p.toString()
}

export function fromHash(hash: string): { sem: string; saved: Partial<Saved> } | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  const sem = p.get('sem')
  if (!sem) return null
  const list = (k: string) => (p.get(k) ? p.get(k)!.split(',').filter(Boolean) : [])
  const b = p.get('b')?.split('.').map(Number)
  const k = p.get('k')
  const o = p.get('o')
  return {
    sem,
    saved: {
      codes: [...new Set(list('c'))],
      excluded: list('x'),
      ...(b?.length === 7 && b.every(Number.isInteger) ? { blocked: b } : {}),
      ...(isClashMode(k) ? { clashes: k } : {}),
      ...(isSort(o) ? { sort: o } : {}),
      ...(p.get('h') === '1' ? { unknownHours: true } : {}),
    },
  }
}
