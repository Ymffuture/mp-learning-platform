import { describe, expect, it } from 'vitest'
import {
  canSubmitApplication,
  canTransitionApplicationStatus,
  gradePaper,
  getRetakeDecision,
  isPassing,
  priceForSubjects,
  validateSaId,
  type AttemptRecord,
} from '@/lib/domain'
import { getQuestionBank } from '@/server/question-bank'
import { LESSON_BLUEPRINTS } from '@/server/lesson-source'
import { SUBJECTS } from '@/lib/constants'

const HOUR = 60 * 60 * 1000
const DAY = 24 * HOUR

function attempt(overrides: Partial<AttemptRecord> & { score?: number | null }): AttemptRecord {
  const now = new Date('2026-06-01T12:00:00.000Z')
  return {
    id: Math.random().toString(36),
    subject: 'mathematics',
    kind: 'entrance',
    topic: null,
    score: 16,
    status: 'submitted',
    submittedAt: now,
    startedAt: now,
    expiresAt: now,
    ...overrides,
  }
}

describe('gradePaper', () => {
  it('awards 2 points per correct answer and handles blanks', () => {
    const result = gradePaper(['q1', 'q2', 'q3', 'q4'], { q1: 1, q2: 2, q3: 0, q4: 3 }, { q1: 1, q2: 0, q3: null })
    expect(result.score).toBe(2)
    expect(result.maxScore).toBe(8)
    expect(result.correct).toBe(1)
    expect(result.incorrect).toBe(1)
    expect(result.unanswered).toBe(2)
    expect(result.perQuestion).toEqual({ q1: true, q2: false, q3: false, q4: false })
  })

  it('uses a 20-point paper with a pass mark of 13', () => {
    const ids = Array.from({ length: 10 }, (_, i) => `q${i}`)
    const correct = Object.fromEntries(ids.map((id, i) => [id, i % 4]))
    const answers = Object.fromEntries(ids.map((id, i) => [id, i < 6 ? i % 4 : ((i % 4) + 1) % 4]))
    const result = gradePaper(ids, correct, answers)
    expect(result.score).toBe(12)
    expect(result.maxScore).toBe(20)
    expect(isPassing(result.score)).toBe(false)
    expect(isPassing(13)).toBe(true)
    expect(isPassing(14, 20)).toBe(true)
  })

  it('rejects an option index outside the four choices', () => {
    expect(() => gradePaper(['q1'], { q1: 0 }, { q1: 5 })).toThrow(/valid option/)
  })
})

describe('getRetakeDecision', () => {
  const now = new Date('2026-06-01T12:00:00.000Z')

  it('allows the first attempt', () => {
    const decision = getRetakeDecision([], now)
    expect(decision.allowed).toBe(true)
    expect(decision.reason).toBe('eligible')
    expect(decision.attemptsRemaining).toBe(3)
  })

  it('locks a passed paper regardless of time', () => {
    const decision = getRetakeDecision([attempt({ score: 13, submittedAt: now })], now)
    expect(decision.allowed).toBe(false)
    expect(decision.reason).toBe('passed')
    expect(decision.bestScore).toBe(13)
  })

  it('opens a 24-hour rewrite after a 10–12 score', () => {
    const submittedAt = new Date(now.getTime() - 23 * HOUR)
    const blocked = getRetakeDecision([attempt({ score: 12, submittedAt })], now)
    expect(blocked.allowed).toBe(false)
    expect(blocked.reason).toBe('cooldown')
    expect(new Date(blocked.nextAttemptAt!).getTime()).toBe(submittedAt.getTime() + DAY)

    const open = getRetakeDecision([attempt({ score: 12, submittedAt })], new Date(now.getTime() + HOUR))
    expect(open.allowed).toBe(true)
    expect(open.reason).toBe('eligible')
  })

  it('opens a 31-day rewrite after a score below 10', () => {
    const submittedAt = new Date(now.getTime() - 30 * DAY)
    const blocked = getRetakeDecision([attempt({ score: 8, submittedAt })], now)
    expect(blocked.allowed).toBe(false)
    expect(blocked.reason).toBe('cooldown')
    expect(new Date(blocked.nextAttemptAt!).getTime()).toBe(submittedAt.getTime() + 31 * DAY)

    const open = getRetakeDecision([attempt({ score: 8, submittedAt })], new Date(now.getTime() + DAY + 1000))
    expect(open.allowed).toBe(true)
  })

  it('treats an unsubmitted expired attempt as zero and starts the 31-day wait at expiry', () => {
    const expiresAt = new Date(now.getTime() - DAY)
    const record = attempt({ score: null, status: 'in_progress', submittedAt: null, expiresAt })
    const decision = getRetakeDecision([record], now)
    expect(decision.allowed).toBe(false)
    expect(decision.reason).toBe('cooldown')
    expect(decision.bestScore).toBe(0)
    expect(new Date(decision.nextAttemptAt!).getTime()).toBe(expiresAt.getTime() + 31 * DAY)
  })

  it('blocks a new attempt while another is genuinely in progress', () => {
    const record = attempt({
      status: 'in_progress',
      score: null,
      submittedAt: null,
      startedAt: now,
      expiresAt: new Date(now.getTime() + 10 * 60 * 1000),
    })
    const decision = getRetakeDecision([record], now)
    expect(decision.allowed).toBe(false)
    expect(decision.reason).toBe('in_progress')
  })

  it('stops after three attempts', () => {
    const old = new Date(now.getTime() - 60 * DAY)
    const records = [
      attempt({ score: 6, submittedAt: old }),
      attempt({ score: 8, submittedAt: new Date(now.getTime() - 40 * DAY) }),
      attempt({ score: 9, submittedAt: new Date(now.getTime() - 32 * DAY) }),
    ]
    const decision = getRetakeDecision(records, now)
    expect(decision.allowed).toBe(false)
    expect(decision.reason).toBe('max_attempts')
    expect(decision.attemptsRemaining).toBe(0)
  })
})

describe('pricing and registration gates', () => {
  it('calculates singles and discounted pairs on the server', () => {
    expect(priceForSubjects(['mathematics'])).toBe(370)
    expect(priceForSubjects(['physics'])).toBe(360)
    expect(priceForSubjects(['mathematics', 'physics'])).toBe(680)
    expect(priceForSubjects(['physics', 'mathematics'])).toBe(680)
    expect(priceForSubjects(['physics', 'life-sciences'])).toBe(640)
    expect(priceForSubjects(['life-sciences', 'mathematics'])).toBe(680)
  })

  it('rejects invalid subject sets', () => {
    expect(() => priceForSubjects([])).toThrow(/one subject or a pair/i)
    expect(() => priceForSubjects(['mathematics', 'mathematics'])).toThrow(/different/i)
    expect(() => priceForSubjects(['history'])).toThrow(/not offered/i)
    expect(() => priceForSubjects(['mathematics', 'physics', 'life-sciences'])).toThrow(/one subject or a pair/i)
  })

  it('unlocks registration once an entrance paper is passed', () => {
    expect(canSubmitApplication({ passedSubjects: ['mathematics'], hasExistingSubmittedApplication: false }).allowed).toBe(true)
    expect(canSubmitApplication({ passedSubjects: ['mathematics', 'physics'], hasExistingSubmittedApplication: false }).allowed).toBe(true)
    expect(canSubmitApplication({ passedSubjects: [], hasExistingSubmittedApplication: false }).allowed).toBe(false)
    expect(canSubmitApplication({ passedSubjects: ['mathematics'], hasExistingSubmittedApplication: true }).allowed).toBe(false)
  })

  it('requires verified payment and valid transitions before a decision', () => {
    expect(canTransitionApplicationStatus('submitted', 'under_review', false).allowed).toBe(false)
    expect(canTransitionApplicationStatus('submitted', 'accepted', true).allowed).toBe(false)
    expect(canTransitionApplicationStatus('submitted', 'under_review', true).allowed).toBe(true)
    expect(canTransitionApplicationStatus('under_review', 'accepted', true).allowed).toBe(true)
    expect(canTransitionApplicationStatus('accepted', 'declined', true).allowed).toBe(false)
    expect(canTransitionApplicationStatus('under_review', 'declined', false).allowed).toBe(true)
  })
})

describe('validateSaId', () => {
  it('validates the check digit', () => {
    expect(validateSaId('9001015001083')).toBe(true)
    expect(validateSaId('9001015001082')).toBe(false)
    expect(validateSaId('12345')).toBe(false)
  })
})

describe('question bank integrity', () => {
  const bank = getQuestionBank()

  it('has a large grade-specific bank for every subject and topic', () => {
    expect(bank.length).toBeGreaterThan(500)
    for (const subject of SUBJECTS) {
      for (const grade of [10, 11, 12]) {
        for (const topic of subject.topics) {
          const pool = bank.filter((q) => q.subject === subject.slug && q.grade === grade && q.topic === topic)
          expect(pool.length, `${subject.slug} G${grade} ${topic}`).toBeGreaterThanOrEqual(12)
        }
      }
    }
  })

  it('gives every question four unique options and a valid answer index', () => {
    for (const q of bank) {
      expect(q.options, q.prompt).toHaveLength(4)
      expect(new Set(q.options).size, q.prompt).toBe(4)
      expect(q.correctIndex, q.prompt).toBeGreaterThanOrEqual(0)
      expect(q.correctIndex, q.prompt).toBeLessThan(4)
      expect(q.explanation.length, q.prompt).toBeGreaterThan(10)
      expect(q.options.every((option) => option.trim().length > 0), q.prompt).toBe(true)
    }
  })

  it('does not repeat prompts inside a grade and topic pool', () => {
    const seen = new Map<string, Set<string>>()
    for (const q of bank) {
      const key = `${q.subject}|${q.grade}|${q.topic}`
      if (!seen.has(key)) seen.set(key, new Set())
      expect(seen.get(key)!.has(q.prompt), `Duplicate: ${q.prompt}`).toBe(false)
      seen.get(key)!.add(q.prompt)
    }
  })
})

describe('lesson library', () => {
  it('covers every subject, grade and topic', () => {
    for (const subject of SUBJECTS) {
      for (const grade of [10, 11, 12]) {
        for (const topic of subject.topics) {
          const match = LESSON_BLUEPRINTS.find((l) => l.subject === subject.slug && l.grade === grade && l.topic === topic)
          expect(match, `${subject.slug} G${grade} ${topic}`).toBeTruthy()
        }
      }
    }
    expect(SUBJECTS.every((s) => LESSON_BLUEPRINTS.some((l) => l.subject === s.slug))).toBe(true)
  })
})
