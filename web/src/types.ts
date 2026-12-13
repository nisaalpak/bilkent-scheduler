export type Day = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun'

/** start/end are inclusive slot indices: slot i = (08:30 + i h) – (09:20 + i h). */
export interface Session {
  day: Day
  start: number
  end: number
  kind: 'lecture' | 'online' | 'recitation' | 'lab' | 'online-lab' | 'other'
  spare?: boolean
}

export interface Section {
  id: string // "CS 102-001"
  number: number
  instructors: string[]
  quota: number | null
  available: number | null
  sessions: Session[]
}

export interface Course {
  code: string // "CS 102"
  title: string
  credits: number | null
  ects: number | null
  sections: Section[]
}

export interface SemesterMeta {
  semester: string
  scrapedAt: string
  courses: number
  sections: number
}

export interface SemesterData {
  meta: SemesterMeta
  courses: Course[]
}
