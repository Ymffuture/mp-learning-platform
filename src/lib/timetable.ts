import { SUBJECT_BY_SLUG, type Grade, type SubjectSlug } from '@/lib/constants'

export const TIMETABLE_RULES = {
  sessionsPerWeek: 3,
  minMinutes: 60,
  maxMinutes: 90,
} as const

export type TimetableSubject = SubjectSlug | 'both'

export type TimetableSession = {
  day: string
  dayShort: string
  startTime: string
  endTime: string
  durationMinutes: number
  subject: TimetableSubject
  subjectLabel: string
  focus: string
}

export type WeeklyTimetable = {
  sessionsPerWeek: number
  minMinutes: number
  maxMinutes: number
  totalMinutes: number
  sessions: TimetableSession[]
}

const SLOTS = [
  {
    day: 'Monday',
    dayShort: 'Mon',
    startTime: '16:00',
    durationMinutes: 60,
    focus: 'Lesson notes, videos and worked examples',
  },
  {
    day: 'Wednesday',
    dayShort: 'Wed',
    startTime: '16:00',
    durationMinutes: 90,
    focus: 'Topic quiz, corrections and asking Sona',
  },
  {
    day: 'Saturday',
    dayShort: 'Sat',
    startTime: '09:00',
    durationMinutes: 90,
    focus: 'Mixed revision and exam-style practice',
  },
] as const

function addMinutes(startTime: string, minutes: number): string {
  const [hours = 0, mins = 0] = startTime.split(':').map(Number)
  const total = hours * 60 + mins + minutes
  const endHours = String(Math.floor(total / 60) % 24).padStart(2, '0')
  const endMins = String(total % 60).padStart(2, '0')
  return `${endHours}:${endMins}`
}

function isSubjectSlug(value: string): value is SubjectSlug {
  return value in SUBJECT_BY_SLUG
}

export function formatSessionDuration(minutes: number): string {
  if (minutes === 60) return '1 hr'
  if (minutes === 90) return '1 hr 30 min'
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  if (!hours) return `${remainder} min`
  return remainder ? `${hours} hr ${remainder} min` : `${hours} hr`
}

export function buildWeeklyTimetable(subjects: readonly SubjectSlug[], _grade?: Grade): WeeklyTimetable {
  const chosen = [...new Set(subjects)].filter(isSubjectSlug).slice(0, 2)
  const list: SubjectSlug[] = chosen.length ? chosen : ['mathematics']

  const sessions: TimetableSession[] = SLOTS.map((slot, index) => {
    let subject: TimetableSubject
    let subjectLabel: string
    if (list.length === 1) {
      subject = list[0]!
      subjectLabel = SUBJECT_BY_SLUG[subject].name
    } else if (index === 0) {
      subject = list[0]!
      subjectLabel = SUBJECT_BY_SLUG[subject].name
    } else if (index === 1) {
      subject = list[1]!
      subjectLabel = SUBJECT_BY_SLUG[subject].name
    } else {
      subject = 'both'
      subjectLabel = `${SUBJECT_BY_SLUG[list[0]!].shortName} + ${SUBJECT_BY_SLUG[list[1]!].shortName}`
    }
    return {
      day: slot.day,
      dayShort: slot.dayShort,
      startTime: slot.startTime,
      endTime: addMinutes(slot.startTime, slot.durationMinutes),
      durationMinutes: slot.durationMinutes,
      subject,
      subjectLabel,
      focus: slot.focus,
    }
  })

  return {
    sessionsPerWeek: sessions.length,
    minMinutes: TIMETABLE_RULES.minMinutes,
    maxMinutes: TIMETABLE_RULES.maxMinutes,
    totalMinutes: sessions.reduce((sum, session) => sum + session.durationMinutes, 0),
    sessions,
  }
}

export function timetableSummaryLines(timetable: WeeklyTimetable): string[] {
  return timetable.sessions.map(
    (session) =>
      `${session.day} ${session.startTime}–${session.endTime} (${formatSessionDuration(session.durationMinutes)}) — ${session.subjectLabel}: ${session.focus}`,
  )
}
