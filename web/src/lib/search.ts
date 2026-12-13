import type { Course } from '../types'

export const norm = (s: string) =>
  s.toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i')

export interface Indexed {
  course: Course
  code: string // "cs102"
  title: string
}

export const buildIndex = (courses: Course[]): Indexed[] =>
  courses.map((course) => ({ course, code: norm(course.code).replace(/\s+/g, ''), title: norm(course.title) }))

export function searchCourses(index: Indexed[], query: string, limit = 40): Course[] {
  const q = norm(query).trim()
  if (!q) return []
  const compact = q.replace(/\s+/g, '')
  const words = q.split(/\s+/)
  const hits: [number, Indexed][] = []
  for (const it of index) {
    let score = -1
    if (it.code === compact) score = 0
    else if (it.code.startsWith(compact)) score = 1
    else if (it.code.includes(compact)) score = 2
    else if (words.every((w) => it.title.includes(w))) score = 3
    if (score >= 0) hits.push([score, it])
  }
  hits.sort((a, b) => a[0] - b[0] || a[1].code.localeCompare(b[1].code, 'en', { numeric: true }))
  return hits.slice(0, limit).map((h) => h[1].course)
}
