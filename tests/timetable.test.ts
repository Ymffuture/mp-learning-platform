import { describe, expect, it } from 'vitest'
import { buildWeeklyTimetable, formatSessionDuration, timetableSummaryLines } from '@/lib/timetable'

describe('buildWeeklyTimetable', () => {
  it('schedules three sessions a week, each between 1 and 1.5 hours', () => {
    const timetable = buildWeeklyTimetable(['mathematics'], 11)
    expect(timetable.sessions).toHaveLength(3)
    expect(timetable.sessionsPerWeek).toBe(3)
    for (const session of timetable.sessions) {
      expect(session.durationMinutes).toBeGreaterThanOrEqual(60)
      expect(session.durationMinutes).toBeLessThanOrEqual(90)
    }
    expect(timetable.sessions[0]).toMatchObject({
      day: 'Monday',
      startTime: '16:00',
      endTime: '17:00',
      durationMinutes: 60,
      subjectLabel: 'Mathematics',
    })
    expect(timetable.sessions[1]).toMatchObject({
      day: 'Wednesday',
      startTime: '16:00',
      endTime: '17:30',
      durationMinutes: 90,
    })
    expect(timetable.sessions[2]).toMatchObject({
      day: 'Saturday',
      startTime: '09:00',
      endTime: '10:30',
      durationMinutes: 90,
    })
    expect(timetable.totalMinutes).toBe(240)
  })

  it('spreads a pair of subjects across the week and combines them on Saturday', () => {
    const timetable = buildWeeklyTimetable(['mathematics', 'physics'], 12)
    expect(timetable.sessions.map((session) => session.subjectLabel)).toEqual([
      'Mathematics',
      'Physics',
      'Maths + Physics',
    ])
    expect(timetable.sessions.every((session) => session.durationMinutes >= 60 && session.durationMinutes <= 90)).toBe(true)
  })

  it('falls back to Mathematics for empty or unknown subjects', () => {
    const timetable = buildWeeklyTimetable(['unknown' as never])
    expect(timetable.sessions.every((session) => session.subjectLabel === 'Mathematics')).toBe(true)
  })

  it('formats summary lines for email delivery', () => {
    const lines = timetableSummaryLines(buildWeeklyTimetable(['life-sciences'], 10))
    expect(lines).toHaveLength(3)
    expect(lines[0]).toContain('Monday 16:00–17:00 (1 hr) — Life Sciences')
    expect(lines[2]).toContain('Saturday 09:00–10:30 (1 hr 30 min)')
  })
})

describe('formatSessionDuration', () => {
  it('formats hour and a half durations clearly', () => {
    expect(formatSessionDuration(60)).toBe('1 hr')
    expect(formatSessionDuration(90)).toBe('1 hr 30 min')
    expect(formatSessionDuration(75)).toBe('1 hr 15 min')
    expect(formatSessionDuration(45)).toBe('45 min')
  })
})
