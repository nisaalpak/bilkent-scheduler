import type { SortKey } from './schedule'

export interface Saved {
  codes: string[]
  excluded: string[]
  blocked: number[]
  sort: SortKey
  spareBusy: boolean
}

export const defaults = (): Saved => ({ codes: [], excluded: [], blocked: [0, 0, 0, 0, 0, 0, 0], sort: 'balanced', spareBusy: true })

const key = (sem: string) => `bilkent-scheduler:v1:${sem}`

export function load(sem: string): Saved {
  try {
    const raw = localStorage.getItem(key(sem))
    if (raw) return { ...defaults(), ...JSON.parse(raw) }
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
