import { randomUUID } from 'node:crypto'
import {
  ASSESSMENT_RULES,
  SUBJECTS,
  SUBJECT_BY_SLUG,
  SUBJECT_SLUGS,
  type Grade,
  type SubjectSlug,
} from '@/lib/constants'
import {
  getRetakeDecision,
  gradePaper,
  hashSeed,
  isPassing,
  seededRandom,
  shuffleWithRng,
  type AttemptRecord,
  type AttemptStatus,
  type RetakeDecision,
} from '@/lib/domain'
import { AppError } from '@/lib/errors'
import { applicationDataSchema } from '@/lib/schemas'
import { buildWeeklyTimetable, type WeeklyTimetable } from '@/lib/timetable'
import { decryptString } from './crypto.server'
import { requireAccess } from './access.server'
import { getDb } from './db.server'
import { requireStudent, type SessionUser } from './auth.server'

type AttemptRow = {
  id: string
  user_id: string
  subject: SubjectSlug
  kind: 'entrance' | 'quiz'
  topic: string | null
  grade: Grade
  question_ids: unknown
  option_orders: unknown
  answers: unknown
  started_at: string | Date
  expires_at: string | Date
  submitted_at: string | Date | null
  status: AttemptStatus
  score: number | null
  max_score: number
  attempt_number: number
  feedback: unknown
  created_at: string | Date
}

type QuestionRow = {
  id: string
  subject: SubjectSlug
  grade: number
  topic: string
  prompt: string
  options: unknown
  correct_index: number
  explanation: string
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback
  if (typeof value === 'string') {
    try {
      return JSON.parse(value) as T
    } catch {
      return fallback
    }
  }
  return value as T
}

function toIso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

function toRecord(row: AttemptRow): AttemptRecord {
  return {
    id: row.id,
    subject: row.subject,
    kind: row.kind,
    topic: row.topic,
    score: row.score,
    status: row.status,
    submittedAt: row.submitted_at ? toIso(row.submitted_at) : null,
    expiresAt: toIso(row.expires_at),
    startedAt: toIso(row.started_at),
  }
}

async function expireStaleAttempts(db: Awaited<ReturnType<typeof getDb>>, userId: string): Promise<void> {
  await db.query(
    `UPDATE attempts
     SET status = 'expired', score = 0, submitted_at = COALESCE(submitted_at, expires_at), feedback = NULL
     WHERE user_id = $1 AND status = 'in_progress' AND expires_at <= now()`,
    [userId],
  )
}

async function loadPaperAttempts(
  db: Awaited<ReturnType<typeof getDb>>,
  userId: string,
  subject: SubjectSlug,
  kind: 'entrance' | 'quiz',
  topic: string | null,
): Promise<AttemptRow[]> {
  if (kind === 'entrance') {
    return db.query<AttemptRow>(
      `SELECT * FROM attempts WHERE user_id = $1 AND subject = $2 AND kind = 'entrance' ORDER BY attempt_number`,
      [userId, subject],
    )
  }
  return db.query<AttemptRow>(
    `SELECT * FROM attempts WHERE user_id = $1 AND subject = $2 AND kind = 'quiz' AND topic = $3 ORDER BY attempt_number`,
    [userId, subject, topic],
  )
}

async function decisionFor(
  db: Awaited<ReturnType<typeof getDb>>,
  userId: string,
  subject: SubjectSlug,
  kind: 'entrance' | 'quiz',
  topic: string | null,
): Promise<{ decision: RetakeDecision; rows: AttemptRow[] }> {
  const rows = await loadPaperAttempts(db, userId, subject, kind, topic)
  return { decision: getRetakeDecision(rows.map(toRecord)), rows }
}

async function fetchQuestionsByIds(
  db: Awaited<ReturnType<typeof getDb>>,
  ids: string[],
): Promise<QuestionRow[]> {
  if (!ids.length) return []
  const placeholders = ids.map((_, index) => `$${index + 1}`).join(', ')
  return db.query<QuestionRow>(`SELECT * FROM questions WHERE id IN (${placeholders})`, ids)
}

async function startPaperInternal(
  db: Awaited<ReturnType<typeof getDb>>,
  user: SessionUser,
  kind: 'entrance' | 'quiz',
  subject: SubjectSlug,
  topic: string | null,
): Promise<{ attemptId: string }> {
  await expireStaleAttempts(db, user.id)
  const { decision, rows } = await decisionFor(db, user.id, subject, kind, topic)
  if (!decision.allowed) {
    throw new AppError('RETAKE_BLOCKED', decision.message)
  }

  const pool = await db.query<QuestionRow>(
    `SELECT * FROM questions
     WHERE subject = $1 AND grade = $2 AND active = true AND ($3::text IS NULL OR topic = $3)
     ORDER BY random() LIMIT $4`,
    [subject, user.grade, topic, ASSESSMENT_RULES.questionsPerPaper],
  )
  if (pool.length < ASSESSMENT_RULES.questionsPerPaper) {
    throw new AppError('BANK_INCOMPLETE', 'This paper is not available yet. Please try again shortly.')
  }

  const attemptId = randomUUID()
  const now = new Date()
  const expiresAt = new Date(now.getTime() + ASSESSMENT_RULES.durationMinutes * 60 * 1000)
  const optionOrders: Record<string, number[]> = {}
  for (const question of pool) {
    const rng = seededRandom(hashSeed(`${user.id}:${attemptId}:${question.id}`))
    optionOrders[question.id] = shuffleWithRng([0, 1, 2, 3], rng)
  }

  await db.query(
    `INSERT INTO attempts (id, user_id, subject, kind, topic, grade, question_ids, option_orders, started_at, expires_at, status, max_score, attempt_number)
     VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9, $10, 'in_progress', $11, $12)`,
    [
      attemptId,
      user.id,
      subject,
      kind,
      topic,
      user.grade,
      JSON.stringify(pool.map((q) => q.id)),
      JSON.stringify(optionOrders),
      now.toISOString(),
      expiresAt.toISOString(),
      ASSESSMENT_RULES.maxScore,
      rows.length + 1,
    ],
  )

  return { attemptId }
}

export type SubjectPaperState = {
  subject: SubjectSlug
  decision: RetakeDecision
  attempts: Array<{
    id: string
    status: AttemptStatus
    score: number | null
    attemptNumber: number
    submittedAt: string | null
  }>
}

export type EntranceOverview = {
  grade: Grade
  choice: SubjectSlug[] | null
  chosenAt: string | null
  papers: SubjectPaperState[]
  passedSubjects: SubjectSlug[]
  canRegister: boolean
  hasSubmittedApplication: boolean
  hasAccount: boolean
}

async function getPassedEntranceSubjects(
  db: Awaited<ReturnType<typeof getDb>>,
  userId: string,
): Promise<SubjectSlug[]> {
  const rows = await db.query<{ subject: SubjectSlug }>(
    `SELECT DISTINCT subject FROM attempts
     WHERE user_id = $1 AND kind = 'entrance' AND status = 'submitted' AND score >= $2`,
    [userId, ASSESSMENT_RULES.passScore],
  )
  return rows.map((row) => row.subject)
}

export async function getEntranceOverview(): Promise<EntranceOverview> {
  const user = await requireStudent()
  const db = await getDb()
  await expireStaleAttempts(db, user.id)
  const choiceRow = await db.one<{ subjects: unknown; chosen_at: string | Date }>(
    `SELECT subjects, chosen_at FROM entrance_choices WHERE user_id = $1`,
    [user.id],
  )
  const choice = choiceRow ? parseJson<SubjectSlug[]>(choiceRow.subjects, []) : null
  const subjectsToShow = choice?.length ? choice : [...SUBJECT_SLUGS]
  const papers: SubjectPaperState[] = []
  for (const subject of SUBJECTS.filter((item) => subjectsToShow.includes(item.slug))) {
    const { decision, rows } = await decisionFor(db, user.id, subject.slug, 'entrance', null)
    papers.push({
      subject: subject.slug,
      decision,
      attempts: rows.map((row) => ({
        id: row.id,
        status: row.status,
        score: row.score,
        attemptNumber: row.attempt_number,
        submittedAt: row.submitted_at ? toIso(row.submitted_at) : null,
      })),
    })
  }
  const passedSubjects = await getPassedEntranceSubjects(db, user.id)
  const application = await db.one<{ status: string }>(
    `SELECT status FROM applications WHERE user_id = $1`,
    [user.id],
  )
  return {
    grade: user.grade,
    choice,
    chosenAt: choiceRow ? toIso(choiceRow.chosen_at) : null,
    papers,
    passedSubjects,
    canRegister: passedSubjects.length >= 1,
    hasSubmittedApplication: Boolean(application && application.status !== 'draft'),
    hasAccount: true,
  }
}

export async function startEntrance(input: {
  subjects: SubjectSlug[]
  firstSubject: SubjectSlug
}): Promise<{ attemptId: string }> {
  const user = await requireStudent()
  if (user.role !== 'student') throw new AppError('STUDENT_ONLY', 'Only students can sit entrance assessments.')
  const db = await getDb()
  const requested = [...new Set(input.subjects)]
  if (requested.length < 1 || requested.length > 2) {
    throw new AppError('INVALID_SUBJECTS', 'Choose one subject, or a pair of two different subjects.')
  }
  if (!requested.every((subject) => SUBJECT_SLUGS.includes(subject))) {
    throw new AppError('UNKNOWN_SUBJECT', 'One of the chosen subjects is not offered.')
  }
  if (!requested.includes(input.firstSubject)) {
    throw new AppError('INVALID_SUBJECTS', 'Your first paper must be one of your chosen subjects.')
  }

  const existing = await db.one<{ subjects: unknown }>(
    `SELECT subjects FROM entrance_choices WHERE user_id = $1`,
    [user.id],
  )
  const existingSubjects = existing ? parseJson<SubjectSlug[]>(existing.subjects, []).slice().sort() : null
  const requestedSubjects = requested.slice().sort()
  if (existingSubjects && existingSubjects.join(',') !== requestedSubjects.join(',')) {
    throw new AppError(
      'CHOICE_LOCKED',
      'Your subject choice is locked. You can only continue with the subjects you selected first.',
    )
  }
  if (!existingSubjects) {
    await db.query(
      `INSERT INTO entrance_choices (user_id, subjects) VALUES ($1, $2::jsonb) ON CONFLICT (user_id) DO NOTHING`,
      [user.id, JSON.stringify(requested)],
    )
  }
  const locked = await db.one<{ subjects: unknown }>(`SELECT subjects FROM entrance_choices WHERE user_id = $1`, [user.id])
  const lockedSubjects = parseJson<SubjectSlug[]>(locked?.subjects, [])
  if (lockedSubjects.slice().sort().join(',') !== requestedSubjects.join(',')) {
    throw new AppError('CHOICE_LOCKED', 'Your subject choice is locked to the subjects you selected first.')
  }
  return startPaperInternal(db, user, 'entrance', input.firstSubject, null)
}

export async function startPaper(input: {
  kind: 'entrance' | 'quiz'
  subject: SubjectSlug
  topic?: string
}): Promise<{ attemptId: string }> {
  const user = await requireStudent()
  const db = await getDb()
  if (!SUBJECT_SLUGS.includes(input.subject)) {
    throw new AppError('UNKNOWN_SUBJECT', 'That subject is not offered.')
  }
  if (input.kind === 'entrance') {
    const choice = await db.one<{ subjects: unknown }>(`SELECT subjects FROM entrance_choices WHERE user_id = $1`, [user.id])
    const subjects = parseJson<SubjectSlug[]>(choice?.subjects, [])
    if (!choice || !subjects.includes(input.subject)) {
      throw new AppError('NO_CHOICE', 'Choose your entrance subject first.')
    }
    return startPaperInternal(db, user, 'entrance', input.subject, null)
  }
  await requireAccess(db, user.id, input.subject)
  const topic = input.topic?.trim() ?? ''
  const subject = SUBJECT_BY_SLUG[input.subject]
  if (!subject.topics.includes(topic)) {
    throw new AppError('UNKNOWN_TOPIC', 'That topic is not offered for this subject.')
  }
  return startPaperInternal(db, user, 'quiz', input.subject, topic)
}

export type PaperPayload = {
  state: 'active' | 'finished' | 'missing'
  attemptId: string
  subject?: SubjectSlug
  kind?: 'entrance' | 'quiz'
  topic?: string | null
  grade?: number
  attemptNumber?: number
  expiresAt?: string
  startedAt?: string
  questions?: Array<{ id: string; prompt: string; options: string[] }>
}

export async function getPaper(attemptId: string): Promise<PaperPayload> {
  const user = await requireStudent()
  const db = await getDb()
  const attempt = await db.one<AttemptRow>(`SELECT * FROM attempts WHERE id = $1 AND user_id = $2`, [attemptId, user.id])
  if (!attempt) return { state: 'missing', attemptId }
  await expireStaleAttempts(db, user.id)
  const fresh = await db.one<AttemptRow>(`SELECT * FROM attempts WHERE id = $1 AND user_id = $2`, [attemptId, user.id])
  if (!fresh) return { state: 'missing', attemptId }
  if (fresh.status !== 'in_progress') {
    return { state: 'finished', attemptId, kind: fresh.kind, subject: fresh.subject }
  }

  const ids = parseJson<string[]>(fresh.question_ids, [])
  const rows = await fetchQuestionsByIds(db, ids)
  const byId = new Map(rows.map((row) => [row.id, row]))
  const orders = parseJson<Record<string, number[]>>(fresh.option_orders, {})
  const questions = ids.flatMap((id) => {
    const row = byId.get(id)
    if (!row) return []
    const original = parseJson<string[]>(row.options, [])
    const order = Array.isArray(orders[id]) ? orders[id]! : original.map((_, index) => index)
    return [{ id: row.id, prompt: row.prompt, options: order.map((index) => original[index] ?? '') }]
  })

  return {
    state: 'active',
    attemptId: fresh.id,
    subject: fresh.subject,
    kind: fresh.kind,
    topic: fresh.topic,
    grade: fresh.grade,
    attemptNumber: fresh.attempt_number,
    startedAt: toIso(fresh.started_at),
    expiresAt: toIso(fresh.expires_at),
    questions,
  }
}

export async function submitAttempt(input: {
  attemptId: string
  answers: Record<string, number | null>
}): Promise<{ outcome: 'submitted' | 'expired' | 'already' }> {
  const user = await requireStudent()
  const db = await getDb()
  const attempt = await db.one<AttemptRow>(`SELECT * FROM attempts WHERE id = $1 AND user_id = $2`, [input.attemptId, user.id])
  if (!attempt) throw new AppError('NOT_FOUND', 'That paper could not be found.')
  if (attempt.status !== 'in_progress') return { outcome: 'already' }

  const now = new Date()
  if (toIso(attempt.expires_at) && new Date(toIso(attempt.expires_at)).getTime() <= now.getTime()) {
    await db.query(
      `UPDATE attempts SET status = 'expired', score = 0, submitted_at = expires_at, feedback = NULL
       WHERE id = $1 AND user_id = $2 AND status = 'in_progress'`,
      [attempt.id, user.id],
    )
    return { outcome: 'expired' }
  }

  const ids = parseJson<string[]>(attempt.question_ids, [])
  const orders = parseJson<Record<string, number[]>>(attempt.option_orders, {})
  const rows = await fetchQuestionsByIds(db, ids)
  const byId = new Map(rows.map((row) => [row.id, row]))
  const correctAnswers: Record<string, number> = {}
  const normalisedAnswers: Record<string, number | null> = {}
  for (const id of ids) {
    const row = byId.get(id)
    if (!row) continue
    correctAnswers[id] = row.correct_index
    const submitted = input.answers[id]
    if (submitted === null || submitted === undefined) {
      normalisedAnswers[id] = null
    } else {
      const order = Array.isArray(orders[id]) ? orders[id]! : [0, 1, 2, 3]
      normalisedAnswers[id] = order[submitted] ?? null
    }
  }
  const graded = gradePaper(ids, correctAnswers, normalisedAnswers)
  const feedback = attempt.kind === 'quiz' ? JSON.stringify({ perQuestion: graded.perQuestion }) : null

  const updated = await db.one<{ id: string }>(
    `UPDATE attempts
     SET status = 'submitted', score = $1, submitted_at = $2, answers = $3::jsonb, feedback = $4::jsonb
     WHERE id = $5 AND user_id = $6 AND status = 'in_progress'
     RETURNING id`,
    [graded.score, now.toISOString(), JSON.stringify(normalisedAnswers), feedback, attempt.id, user.id],
  )
  return { outcome: updated ? 'submitted' : 'already' }
}

export type ResultSummary = {
  id: string
  subject: SubjectSlug
  subjectName: string
  kind: 'entrance' | 'quiz'
  topic: string | null
  score: number | null
  maxScore: number
  status: AttemptStatus
  submittedAt: string | null
  attemptNumber: number
  passed: boolean
}

export async function getResults(): Promise<{ results: ResultSummary[] }> {
  const user = await requireStudent()
  const db = await getDb()
  await expireStaleAttempts(db, user.id)
  const rows = await db.query<AttemptRow>(
    `SELECT * FROM attempts WHERE user_id = $1 ORDER BY COALESCE(submitted_at, created_at) DESC LIMIT 60`,
    [user.id],
  )
  return {
    results: rows.map((row) => ({
      id: row.id,
      subject: row.subject,
      subjectName: SUBJECT_BY_SLUG[row.subject].name,
      kind: row.kind,
      topic: row.topic,
      score: row.status === 'in_progress' ? null : (row.score ?? 0),
      maxScore: row.max_score,
      status: row.status,
      submittedAt: row.submitted_at ? toIso(row.submitted_at) : null,
      attemptNumber: row.attempt_number,
      passed: row.status === 'submitted' && isPassing(row.score ?? 0, row.max_score),
    })),
  }
}

export type ResultDetail = {
  state: 'in_progress' | 'missing' | 'ready'
  id?: string
  kind?: 'entrance' | 'quiz'
  subject?: SubjectSlug
  subjectName?: string
  topic?: string | null
  grade?: number
  status?: AttemptStatus
  score?: number | null
  maxScore?: number
  passed?: boolean
  attemptNumber?: number
  submittedAt?: string | null
  percentage?: number
  retake?: RetakeDecision
  review?: Array<{
    id: string
    prompt: string
    options: string[]
    correctIndex: number
    explanation: string
    selectedIndex: number | null
    isCorrect: boolean
  }>
}

export async function getResult(input: { attemptId: string }): Promise<ResultDetail> {
  const user = await requireStudent()
  const db = await getDb()
  await expireStaleAttempts(db, user.id)
  const attempt = await db.one<AttemptRow>(`SELECT * FROM attempts WHERE id = $1 AND user_id = $2`, [input.attemptId, user.id])
  if (!attempt) return { state: 'missing' }
  if (attempt.status === 'in_progress') return { state: 'in_progress', id: attempt.id }

  const { decision } = await decisionFor(db, user.id, attempt.subject, attempt.kind, attempt.topic)
  const score = attempt.score ?? 0
  const detail: ResultDetail = {
    state: 'ready',
    id: attempt.id,
    kind: attempt.kind,
    subject: attempt.subject,
    subjectName: SUBJECT_BY_SLUG[attempt.subject].name,
    topic: attempt.topic,
    grade: attempt.grade,
    status: attempt.status,
    score,
    maxScore: attempt.max_score,
    passed: attempt.status === 'submitted' && isPassing(score, attempt.max_score),
    attemptNumber: attempt.attempt_number,
    submittedAt: attempt.submitted_at ? toIso(attempt.submitted_at) : null,
    percentage: Math.round((score / attempt.max_score) * 100),
    retake: decision,
  }

  if (attempt.kind === 'quiz' && attempt.status === 'submitted') {
    const ids = parseJson<string[]>(attempt.question_ids, [])
    const rows = await fetchQuestionsByIds(db, ids)
    const byId = new Map(rows.map((row) => [row.id, row]))
    const answers = parseJson<Record<string, number | null>>(attempt.answers, {})
    const feedback = parseJson<{ perQuestion?: Record<string, boolean> }>(attempt.feedback, {})
    detail.review = ids.flatMap((id) => {
      const row = byId.get(id)
      if (!row) return []
      const options = parseJson<string[]>(row.options, [])
      const selected = answers[id]
      const selectedIndex = typeof selected === 'number' && selected >= 0 && selected < options.length ? selected : null
      return [{
        id: row.id,
        prompt: row.prompt,
        options,
        correctIndex: row.correct_index,
        explanation: row.explanation,
        selectedIndex,
        isCorrect: selectedIndex === row.correct_index,
      }]
    })
  }

  return detail
}

export type QuizCatalog = {
  grade: Grade
  subjects: Array<{
    subject: SubjectSlug
    name: string
    topics: Array<{
      topic: string
      attemptsUsed: number
      bestScore: number | null
      decision: RetakeDecision
      activeAttemptId: string | null
    }>
  }>
}

export async function getQuizCatalog(): Promise<QuizCatalog> {
  const user = await requireStudent()
  const db = await getDb()
  await expireStaleAttempts(db, user.id)
  const subjects: QuizCatalog['subjects'] = []
  for (const subject of SUBJECTS) {
    const topics: QuizCatalog['subjects'][number]['topics'] = []
    for (const topic of subject.topics) {
      const { decision, rows } = await decisionFor(db, user.id, subject.slug, 'quiz', topic)
      topics.push({
        topic,
        attemptsUsed: decision.attemptsUsed,
        bestScore: decision.bestScore,
        decision,
        activeAttemptId: rows.find((row) => row.status === 'in_progress')?.id ?? null,
      })
    }
    subjects.push({ subject: subject.slug, name: subject.name, topics })
  }
  return { grade: user.grade, subjects }
}

export type DashboardData = {
  user: { email: string; username: string | null; grade: Grade }
  entrance: {
    choice: SubjectSlug[] | null
    passedSubjects: SubjectSlug[]
    papers: SubjectPaperState[]
  }
  quizzes: {
    completed: number
    averagePercentage: number | null
    weakTopics: Array<{ subject: SubjectSlug; subjectName: string; topic: string; bestScore: number; attemptsUsed: number }>
  }
  lessons: {
    completedCount: number
    totalForGrade: number
    next: Array<{ id: string; slug: string; title: string; subject: SubjectSlug; subjectName: string; topic: string; estimatedMinutes: number }>
  }
  recent: ResultSummary[]
  enrolment: {
    canRegister: boolean
    applicationStatus: string | null
    applicationSubmitted: boolean
    paymentStatus: string | null
    amountCents: number | null
    timetable: WeeklyTimetable | null
  }
}

export async function getDashboardData(): Promise<DashboardData> {
  const user = await requireStudent()
  const db = await getDb()
  await expireStaleAttempts(db, user.id)

  const choiceRow = await db.one<{ subjects: unknown }>(`SELECT subjects FROM entrance_choices WHERE user_id = $1`, [user.id])
  const choice = choiceRow ? parseJson<SubjectSlug[]>(choiceRow.subjects, []) : null
  const papers: SubjectPaperState[] = []
  for (const subject of SUBJECTS) {
    if (choice && !choice.includes(subject.slug)) continue
    const { decision, rows } = await decisionFor(db, user.id, subject.slug, 'entrance', null)
    papers.push({
      subject: subject.slug,
      decision,
      attempts: rows.map((row) => ({
        id: row.id, status: row.status, score: row.score, attemptNumber: row.attempt_number,
        submittedAt: row.submitted_at ? toIso(row.submitted_at) : null,
      })),
    })
  }
  const passedSubjects = await getPassedEntranceSubjects(db, user.id)
  const attempts = await db.query<AttemptRow>(
    `SELECT * FROM attempts WHERE user_id = $1 ORDER BY COALESCE(submitted_at, created_at) DESC`,
    [user.id],
  )

  const quizRows = attempts.filter((row) => row.kind === 'quiz' && row.status === 'submitted')
  const completedQuizzes = quizRows.length
  const averagePercentage = completedQuizzes
    ? Math.round(quizRows.reduce((sum, row) => sum + ((row.score ?? 0) / row.max_score) * 100, 0) / completedQuizzes)
    : null

  const grouped = new Map<string, { subject: SubjectSlug; topic: string; bestScore: number; attemptsUsed: number }>()
  for (const row of attempts) {
    if (row.kind !== 'quiz' || !row.topic) continue
    const key = `${row.subject}|${row.topic}`
    const score = row.status === 'submitted' ? (row.score ?? 0) : 0
    const existing = grouped.get(key)
    if (existing) {
      existing.bestScore = Math.max(existing.bestScore, score)
      existing.attemptsUsed += 1
    } else {
      grouped.set(key, { subject: row.subject, topic: row.topic, bestScore: score, attemptsUsed: 1 })
    }
  }
  const weakTopics = [...grouped.values()]
    .filter((item) => item.bestScore < ASSESSMENT_RULES.passScore)
    .sort((a, b) => a.bestScore - b.bestScore)
    .slice(0, 4)
    .map((item) => ({ ...item, subjectName: SUBJECT_BY_SLUG[item.subject].name }))

  const lessonRows = await db.query<{
    id: string; slug: string; title: string; subject: SubjectSlug; topic: string; estimated_minutes: number; completed: boolean
  }>(
    `SELECT l.id, l.slug, l.title, l.subject, l.topic, l.estimated_minutes,
            (lp.completed_at IS NOT NULL) AS completed
     FROM lessons l
     LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.user_id = $1
     WHERE l.grade = $2 AND l.published = true
     ORDER BY l.order_index`,
    [user.id, user.grade],
  )
  const completedCount = lessonRows.filter((row) => row.completed).length
  const nextLessons = lessonRows.filter((row) => !row.completed).slice(0, 3)

  const application = await db.one<{ status: string; encrypted_data: string | null }>(
    `SELECT status, encrypted_data FROM applications WHERE user_id = $1`, [user.id],
  )
  const payment = await db.one<{ status: string; amount_cents: number }>(
    `SELECT status, amount_cents FROM payments WHERE user_id = $1 AND kind = 'programme' ORDER BY created_at DESC LIMIT 1`, [user.id],
  )
  let timetable: WeeklyTimetable | null = null
  if (application && application.status !== 'draft' && application.encrypted_data) {
    try {
      const parsed = applicationDataSchema.safeParse(JSON.parse(decryptString(application.encrypted_data)))
      if (parsed.success) timetable = buildWeeklyTimetable(parsed.data.subjectsChosen, parsed.data.currentGrade)
    } catch (error) {
      console.error('[dashboard] Could not decrypt application timetable:', error)
    }
  }

  return {
    user: { email: user.email, username: user.username, grade: user.grade },
    entrance: { choice, passedSubjects, papers },
    quizzes: { completed: completedQuizzes, averagePercentage, weakTopics },
    lessons: {
      completedCount,
      totalForGrade: lessonRows.length,
      next: nextLessons.map((row) => ({
        id: row.id, slug: row.slug, title: row.title, subject: row.subject, subjectName: SUBJECT_BY_SLUG[row.subject].name,
        topic: row.topic, estimatedMinutes: row.estimated_minutes,
      })),
    },
    recent: attempts.slice(0, 5).map((row) => ({
      id: row.id,
      subject: row.subject,
      subjectName: SUBJECT_BY_SLUG[row.subject].name,
      kind: row.kind,
      topic: row.topic,
      score: row.status === 'in_progress' ? null : (row.score ?? 0),
      maxScore: row.max_score,
      status: row.status,
      submittedAt: row.submitted_at ? toIso(row.submitted_at) : null,
      attemptNumber: row.attempt_number,
      passed: row.status === 'submitted' && isPassing(row.score ?? 0, row.max_score),
    })),
    enrolment: {
      canRegister: passedSubjects.length >= 1,
      applicationStatus: application?.status ?? null,
      applicationSubmitted: Boolean(application && application.status !== 'draft'),
      paymentStatus: payment?.status ?? null,
      amountCents: payment?.amount_cents ?? null,
      timetable,
    },
  }
}
