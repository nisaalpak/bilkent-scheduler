import type { Section } from '../types'
import { slotEnd, slotStart } from './time'

const KIND_LABEL: Record<string, string> = { lab: 'Lab', 'online-lab': 'Online lab', recitation: 'Rec.', online: 'Online' }
export const kindLabel = (k: string) => KIND_LABEL[k] ?? ''

export function sessionsText(s: Section): string {
  if (!s.sessions.length) return 'No scheduled hours'
  return s.sessions
    .map((x) => {
      const k = kindLabel(x.kind)
      return `${x.day} ${slotStart(x.start)}–${slotEnd(x.end)}${k ? ` ${k}` : ''}${x.spare ? ' (S)' : ''}`
    })
    .join(' · ')
}

export const sectionNo = (id: string) => id.slice(id.lastIndexOf('-') + 1)

/** ["CS 102-001","CS 102-003"] -> "1/3"; long lists are shortened: "1/2/3 +16" */
export function sectionNums(ids: string[], max = 3): string {
  const n = ids.map((id) => Number(sectionNo(id)))
  return n.length > max ? `${n.slice(0, max).join('/')} +${n.length - max}` : n.join('/')
}
