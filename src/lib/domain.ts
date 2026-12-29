import {
  ASSESSMENT_RULES,
  PAIR_PRICES,
  SUBJECT_BY_SLUG,
  SUBJECT_SLUGS,
  type SubjectSlug,
} from './constants'

export type AttemptStatus = 'in_progress' | 'submitted' | 'expired'

export type AttemptRecord = {
  id: string
  subject: SubjectSlug
  kind: 'entrance' | 'quiz'
  topic?: string | null
  score?: number | null
  status: AttemptStatus
  submittedAt?: string | Date | null
  expiresAt: string | Date
  startedAt: string | Date
}

export type RetakeReason = 'eligible' | 'passed' | 'in_progress' | 'max_attempts' | 'cooldown'

export type RetakeDecision = {
  allowed: boolean
  reason: RetakeReason
  attemptsUsed: number
  attemptsRemaining: number
  bestScore: number | null
  nextAttemptAt: string | null
  message: string
}

export class DomainError extends Error {
  code: string
  constructor(code: string, message: string) {
    super(message)
    this.name = 'DomainError'
    this.code = code
  }
}

/** Marks 2 points per correct answer; leaves unanswered and wrongly answered questions at 0. */
export function gradePaper(
  questionIds: readonly string[],
  correctAnswers: Readonly<Record<string, number>>,
  answers: Readonly<Record<string, number | null | undefined>>,
): { score: number; maxScore: number; correct: number; incorrect: number; unanswered: number; perQuestion: Record<string, boolean> } {
  const maxScore = questionIds.length * ASSESSMENT_RULES.pointsPerQuestion
  let correct = 0
  let incorrect = 0
  let unanswered = 0
  const perQuestion: Record<string, boolean> = {}

  for (const id of questionIds) {
    const submitted = answers[id]
    if (submitted === null || submitted === undefined) {
      unanswered += 1
      perQuestion[id] = false
      continue
    }
    if (!Number.isInteger(submitted) || submitted < 0 || submitted > 3) {
      throw new DomainError('INVALID_ANSWER', 'One of the submitted answers is not a valid option.')
    }
    if (submitted === correctAnswers[id]) {
      correct += 1
      perQuestion[id] = true
    } else {
      incorrect += 1
      perQuestion[id] = false
    }
  }

  return {
    score: correct * ASSESSMENT_RULES.pointsPerQuestion,
    maxScore,
    correct,
    incorrect,
    unanswered,
    perQuestion,
  }
}

export function isPassing(score: number, maxScore: number = ASSESSMENT_RULES.maxScore): boolean {
  return score >= ASSESSMENT_RULES.passScore && maxScore === ASSESSMENT_RULES.maxScore
}

function toMillis(value: string | Date): number {
  return value instanceof Date ? value.getTime() : new Date(value).getTime()
}

function summariseForRetake(attempt: AttemptRecord, nowMs: number): AttemptRecord {
  if (attempt.status === 'in_progress' && toMillis(attempt.expiresAt) <= nowMs) {
    return { ...attempt, status: 'expired', score: 0 }
  }
  return attempt
}

/**
 * Retake policy for one paper (a subject's entrance paper, or a subject + topic quiz).
 * - 13–20/20: passed, no rewrite.
 * - 10–12/20: rewrite after 24 hours.
 * - 0–9/20 (including expired attempts): rewrite after 31 days.
 * - Maximum of three attempts.
 */
export function getRetakeDecision(attempts: readonly AttemptRecord[], nowInput: Date | string = new Date()): RetakeDecision {
  const nowMs = toMillis(nowInput)
  const normalised = attempts.map((attempt) => summariseForRetake(attempt, nowMs))
  const used = normalised.length
  const completed = normalised.filter((a) => a.status === 'submitted' || a.status === 'expired')
  const bestScore = completed.length
    ? Math.max(...completed.map((a) => (a.status === 'expired' ? 0 : (a.score ?? 0))))
    : null
  const base = {
    attemptsUsed: used,
    attemptsRemaining: Math.max(0, ASSESSMENT_RULES.maxAttempts - used),
    bestScore,
  }

  if (completed.some((a) => (a.status === 'expired' ? 0 : (a.score ?? 0)) >= ASSESSMENT_RULES.passScore)) {
    return {
      ...base,
      allowed: false,
      reason: 'passed',
      nextAttemptAt: null,
      message: 'You have passed this paper. Your result is locked in.',
    }
  }

  if (normalised.some((a) => a.status === 'in_progress')) {
    return {
      ...base,
      allowed: false,
      reason: 'in_progress',
      nextAttemptAt: null,
      message: 'You already have a paper in progress. Finish it before starting another.',
    }
  }

  if (used >= ASSESSMENT_RULES.maxAttempts) {
    return {
      ...base,
      allowed: false,
      reason: 'max_attempts',
      nextAttemptAt: null,
      message: 'All three attempts for this paper have been used.',
    }
  }

  if (!completed.length) {
    return {
      ...base,
      allowed: true,
      reason: 'eligible',
      nextAttemptAt: null,
      message: 'You are ready to start your first attempt.',
    }
  }

  const latest = [...completed].sort(
    (a, b) => toMillis(a.submittedAt ?? a.expiresAt) - toMillis(b.submittedAt ?? b.expiresAt),
  )[completed.length - 1]!
  const latestScore = latest.status === 'expired' ? 0 : (latest.score ?? 0)
  const latestAtMs = toMillis(latest.submittedAt ?? latest.expiresAt)
  const delay = latestScore >= ASSESSMENT_RULES.rewrite24hMinScore
    ? ASSESSMENT_RULES.rewrite24hDelayMs
    : ASSESSMENT_RULES.rewrite31dDelayMs
  const nextAtMs = latestAtMs + delay

  if (nowMs < nextAtMs) {
    return {
      ...base,
      allowed: false,
      reason: 'cooldown',
      nextAttemptAt: new Date(nextAtMs).toISOString(),
      message: latestScore >= ASSESSMENT_RULES.rewrite24hMinScore
        ? 'You scored 50–64%. Your rewrite opens 24 hours after your last submission.'
        : 'You scored below 50%. Your rewrite opens 31 days after your last submission.',
    }
  }

  return {
    ...base,
    allowed: true,
    reason: 'eligible',
    nextAttemptAt: null,
    message: 'Your rewrite window is open.',
  }
}

export function priceForSubjects(input: readonly string[]): number {
  const subjects = [...new Set(input)]
  if (subjects.length !== input.length) {
    throw new DomainError('DUPLICATE_SUBJECT', 'Choose two different subjects.')
  }
  if (subjects.length < 1 || subjects.length > 2) {
    throw new DomainError('INVALID_SUBJECT_COUNT', 'Choose one subject or a pair of two subjects.')
  }
  for (const slug of subjects) {
    if (!SUBJECT_SLUGS.includes(slug as SubjectSlug)) {
      throw new DomainError('UNKNOWN_SUBJECT', 'One of the selected subjects is not offered.')
    }
  }
  if (subjects.length === 1) {
    return SUBJECT_BY_SLUG[subjects[0] as SubjectSlug].priceZar
  }
  const key = SUBJECT_SLUGS.filter((slug) => subjects.includes(slug)).join('+')
  const price = PAIR_PRICES[key]
  if (price === undefined) {
    throw new DomainError('UNKNOWN_PAIR', 'That subject combination is not available.')
  }
  return price
}

export function priceInCents(subjects: readonly string[]): number {
  return priceForSubjects(subjects) * 100
}

export function canSubmitApplication(input: {
  passedSubjects: readonly SubjectSlug[]
  hasExistingSubmittedApplication: boolean
}): { allowed: boolean; message: string } {
  const required: SubjectSlug[] = ['mathematics', 'physics', 'life-sciences']
  const hasTwo = input.passedSubjects.filter((s) => required.includes(s)).length >= 2
  if (!hasTwo) {
    return {
      allowed: false,
      message: 'Registration unlocks after you pass entrance papers in two subjects.',
    }
  }
  if (input.hasExistingSubmittedApplication) {
    return { allowed: false, message: 'You already have a submitted application.' }
  }
  return { allowed: true, message: 'Your entrance results unlock registration.' }
}

export function canTransitionApplicationStatus(
  from: 'submitted' | 'under_review' | 'accepted' | 'declined',
  to: 'submitted' | 'under_review' | 'accepted' | 'declined',
  paymentConfirmed: boolean,
): { allowed: boolean; message: string } {
  if (from === to) return { allowed: false, message: 'The application is already in that state.' }
  if (from === 'accepted' || from === 'declined') {
    return { allowed: false, message: 'A final decision cannot be changed.' }
  }
  if (from === 'submitted' && to === 'accepted') {
    return { allowed: false, message: 'A newly submitted application must be reviewed before it can be accepted.' }
  }
  if (to === 'under_review' || to === 'accepted') {
    if (!paymentConfirmed) {
      return { allowed: false, message: 'Payment must be verified before the application can move forward.' }
    }
  }
  return { allowed: true, message: 'Status update allowed.' }
}

export function validateSaId(id: string): boolean {
  if (!/^\d{13}$/.test(id)) return false
  let sum = 0
  for (let i = 0; i < 12; i++) {
    const digit = Number(id[i])
    sum += i % 2 === 0 ? digit : digit * 2 > 9 ? digit * 2 - 9 : digit * 2
  }
  const check = (10 - (sum % 10)) % 10
  return check === Number(id[12])
}

/** Returns a non-negative integer from a string seed, used for deterministic shuffles in seeds/tests. */
export function hashSeed(text: string): number {
  let hash = 2166136261
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 16777619)
  }
  return hash >>> 0
}

export function seededRandom(seed: number): () => number {
  let state = seed || 1
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 4294967296
  }
}

export function shuffleWithRng<T>(items: readonly T[], rng: () => number): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j]!, copy[i]!]
  }
  return copy
}
