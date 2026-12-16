import type { SortKey } from './schedule'

export interface Saved {
  codes: string[]
  excluded: string[]
  blocked: number[]
  sort: SortKey
  clashes: ClashMode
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

export const defaults = (): Saved => ({ codes: [], excluded: [], blocked: [0, 0, 0, 0, 0, 0, 0], sort: 'balanced', clashes: 'none' })

const key = (sem: string) => `bilkent-scheduler:v1:${sem}`

export function load(sem: string): Saved {
  try {
    const raw = localStorage.getItem(key(sem))
    if (raw) {
      const { spareBusy, ...saved } = JSON.parse(raw)
      // older saves had only a spare-hour checkbox
      const migrated: Partial<Saved> = spareBusy === false ? { clashes: 'spare' } : {}
      const s: Saved = { ...defaults(), ...migrated, ...saved }
      if (!CLASH_MODES.some(([k]) => k === s.clashes)) s.clashes = 'none'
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

/** Share link: #sem=20262&c=CS 102,MATH 102&x=CS 102-001&b=0.3.0.0.0.0.0 */
export function toHash(sem: string, s: Saved): string {
  const p = new URLSearchParams({ sem, c: s.codes.join(',') })
  if (s.excluded.length) p.set('x', s.excluded.join(','))
  if (s.blocked.some(Boolean)) p.set('b', s.blocked.join('.'))
  return '#' + p.toString()
}

export function fromHash(hash: string): { sem: string; saved: Partial<Saved> } | null {
  const p = new URLSearchParams(hash.replace(/^#/, ''))
  const sem = p.get('sem')
  if (!sem) return null
  const list = (k: string) => (p.get(k) ? p.get(k)!.split(',').filter(Boolean) : [])
  const b = p.get('b')?.split('.').map(Number)
  return { sem, saved: { codes: list('c'), excluded: list('x'), ...(b?.length === 7 ? { blocked: b } : {}) } }
}
