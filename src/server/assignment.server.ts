import {
  ASSIGNMENT_RULES,
  SUBJECT_BY_SLUG,
  type Grade,
  type SubjectSlug,
} from '@/lib/constants'
import { hashSeed, seededRandom, shuffleWithRng } from '@/lib/domain'
import { AppError } from '@/lib/errors'
import { requireStudent, type SessionUser } from './auth.server'
import { requireAccess } from './access.server'
import { getDb, type Db } from './db.server'

type LessonRow = {
  id: string
  slug: string
  subject: SubjectSlug
  grade: number
  topic: string
  title: string
  summary: string
  estimated_minutes: number
}

type ProgressRow = {
  attempts: number | null
  best_score: number | null
  best_total: number | null
  last_score: number | null
  last_submitted_at: string | Date | null
  completed_at: string | Date | null
}

type ListedLessonRow = LessonRow & ProgressRow & { question_pool: number }

type QuestionRow = {
  id: string
  prompt: string
  options: unknown
  correct_index: number
  explanation: string
}

export type AssignmentProgress = {
  attempts: number
  bestScore: number | null
  bestTotal: number
  lastScore: number | null
  completed: boolean
  lastSubmittedAt: string | null
  completedAt: string | null
}

export type AssignmentSummary = {
  id: string
  slug: string
  subject: SubjectSlug
  subjectName: string
  grade: number
  topic: string
  title: string
  summary: string
  estimatedMinutes: number
  questionCount: number
  progress: AssignmentProgress
}

export type AssignmentCatalog = {
  grade: Grade
  assignments: AssignmentSummary[]
  completedCount: number
  averageBestPercentage: number | null
}

export type AssignmentQuestion = {
  id: string
  prompt: string
  options: string[]
}

export type AssignmentDetail = {
  id: string
  slug: string
  subject: SubjectSlug
  subjectName: string
  grade: number
  topic: string
  title: string
  summary: string
  estimatedMinutes: number
  questions: AssignmentQuestion[]
  progress: AssignmentProgress
}

export type AssignmentQuestionResult = {
  id: string
  prompt: string
  options: string[]
  correctIndex: number
  selectedIndex: number | null
  isCorrect: boolean
  explanation: string
}

export type AssignmentResult = {
  score: number
  total: number
  results: AssignmentQuestionResult[]
  progress: AssignmentProgress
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

function toIsoOrNull(value: string | Date | null): string | null {
  if (!value) return null
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

function toProgress(row: ProgressRow): AssignmentProgress {
  const bestTotal = Number(row.best_total ?? 0) || ASSIGNMENT_RULES.questionsPerAssignment
  return {
    attempts: Number(row.attempts ?? 0),
    bestScore: row.best_score === null || row.best_score === undefined ? null : Number(row.best_score),
    bestTotal,
    lastScore: row.last_score === null || row.last_score === undefined ? null : Number(row.last_score),
    completed: Boolean(row.completed_at),
    lastSubmittedAt: toIsoOrNull(row.last_submitted_at),
    completedAt: toIsoOrNull(row.completed_at),
  }
}

function studentOnly(user: SessionUser): void {
  if (user.role !== 'student') {
    throw new AppError('STUDENT_ONLY', 'Assignments are available to learner accounts.')
  }
}

async function findLesson(db: Db, user: SessionUser, slug: string): Promise<LessonRow | null> {
  return db.one<LessonRow>(
    `SELECT id, slug, subject, grade, topic, title, summary, estimated_minutes
     FROM lessons
     WHERE slug = $1 AND grade = $2 AND published = true`,
    [slug, user.grade],
  )
}

async function loadQuestionPool(db: Db, lesson: LessonRow): Promise<QuestionRow[]> {
  return db.query<QuestionRow>(
    `SELECT id, prompt, options, correct_index, explanation
     FROM questions
     WHERE subject = $1 AND grade = $2 AND topic = $3 AND active = true
     ORDER BY id`,
    [lesson.subject, lesson.grade, lesson.topic],
  )
}

type BundledQuestion = {
  row: QuestionRow
  originalOptions: string[]
  displayOrder: number[]
}

function bundleQuestions(userId: string, lesson: LessonRow, pool: QuestionRow[]): BundledQuestion[] {
  const pickRng = seededRandom(hashSeed(`${userId}:${lesson.id}:assignment:v1`))
  const chosen = shuffleWithRng([...pool], pickRng).slice(0, ASSIGNMENT_RULES.questionsPerAssignment)
  return chosen.map((row) => {
    const originalOptions = parseJson<string[]>(row.options, [])
    const optionRng = seededRandom(hashSeed(`${userId}:${lesson.id}:${row.id}:options:v1`))
    const displayOrder = shuffleWithRng(originalOptions.map((_, index) => index), optionRng)
    return { row, originalOptions, displayOrder }
  })
}

async function loadBundledQuestions(
  db: Db,
  user: SessionUser,
  lesson: LessonRow,
): Promise<BundledQuestion[]> {
  const pool = await loadQuestionPool(db, lesson)
  if (pool.length < ASSIGNMENT_RULES.questionsPerAssignment) {
    throw new AppError(
      'ASSIGNMENT_UNAVAILABLE',
      'This assignment does not have enough practice questions yet. Please try another one.',
    )
  }
  return bundleQuestions(user.id, lesson, pool)
}

function toAssignmentDetail(
  lesson: LessonRow,
  bundled: BundledQuestion[],
  progress: AssignmentProgress,
): AssignmentDetail {
  return {
    id: lesson.id,
    slug: lesson.slug,
    subject: lesson.subject,
    subjectName: SUBJECT_BY_SLUG[lesson.subject]?.name ?? lesson.subject,
    grade: lesson.grade,
    topic: lesson.topic,
    title: lesson.title,
    summary: lesson.summary,
    estimatedMinutes: lesson.estimated_minutes,
    questions: bundled.map(({ row, originalOptions, displayOrder }) => ({
      id: row.id,
      prompt: row.prompt,
      options: displayOrder.map((index) => originalOptions[index] ?? ''),
    })),
    progress,
  }
}

export async function getAssignments(): Promise<AssignmentCatalog> {
  const user = await requireStudent()
  studentOnly(user)
  const db = await getDb()

  const rows = await db.query<ListedLessonRow>(
    `SELECT l.id, l.slug, l.subject, l.grade, l.topic, l.title, l.summary, l.estimated_minutes,
            ap.attempts, ap.best_score, ap.best_total, ap.last_score, ap.last_submitted_at, ap.completed_at,
            (SELECT count(*)::int FROM questions q
              WHERE q.subject = l.subject AND q.grade = l.grade AND q.topic = l.topic AND q.active = true) AS question_pool
     FROM lessons l
     LEFT JOIN assignment_progress ap ON ap.lesson_id = l.id AND ap.user_id = $1
     WHERE l.grade = $2 AND l.published = true
     ORDER BY l.order_index, l.title`,
    [user.id, user.grade],
  )

  const assignments: AssignmentSummary[] = rows
    .filter((row) => Number(row.question_pool ?? 0) >= ASSIGNMENT_RULES.questionsPerAssignment)
    .map((row) => ({
      id: row.id,
      slug: row.slug,
      subject: row.subject,
      subjectName: SUBJECT_BY_SLUG[row.subject]?.name ?? row.subject,
      grade: row.grade,
      topic: row.topic,
      title: row.title,
      summary: row.summary,
      estimatedMinutes: row.estimated_minutes,
      questionCount: ASSIGNMENT_RULES.questionsPerAssignment,
      progress: toProgress(row),
    }))

  const attempted = assignments.filter((item) => item.progress.bestScore !== null)
  const averageBestPercentage = attempted.length
    ? Math.round(
        (attempted.reduce(
          (total, item) => total + (item.progress.bestScore ?? 0) / (item.progress.bestTotal || ASSIGNMENT_RULES.questionsPerAssignment),
          0,
        ) /
          attempted.length) *
          100,
      )
    : null

  return {
    grade: user.grade,
    assignments,
    completedCount: assignments.filter((item) => item.progress.completed).length,
    averageBestPercentage,
  }
}

export async function getAssignment(input: { slug: string }): Promise<AssignmentDetail | null> {
  const user = await requireStudent()
  studentOnly(user)
  const db = await getDb()
  const lesson = await findLesson(db, user, input.slug)
  if (!lesson) return null
  await requireAccess(db, user.id, lesson.subject)

  const bundled = await loadBundledQuestions(db, user, lesson)
  const progress = await db.one<ProgressRow>(
    `SELECT attempts, best_score, best_total, last_score, last_submitted_at, completed_at
     FROM assignment_progress WHERE user_id = $1 AND lesson_id = $2`,
    [user.id, lesson.id],
  )
  return toAssignmentDetail(lesson, bundled, toProgress(progress ?? {
    attempts: 0,
    best_score: null,
    best_total: null,
    last_score: null,
    last_submitted_at: null,
    completed_at: null,
  }))
}

export async function submitAssignment(input: {
  slug: string
  answers: Record<string, number>
}): Promise<AssignmentResult> {
  const user = await requireStudent()
  studentOnly(user)
  const db = await getDb()
  const lesson = await findLesson(db, user, input.slug)
  if (!lesson) throw new AppError('NOT_FOUND', 'That assignment could not be found.')
  await requireAccess(db, user.id, lesson.subject)

  const bundled = await loadBundledQuestions(db, user, lesson)
  const results: AssignmentQuestionResult[] = bundled.map(({ row, originalOptions, displayOrder }) => {
    const options = displayOrder.map((index) => originalOptions[index] ?? '')
    const correctIndex = displayOrder.indexOf(row.correct_index)
    const submitted = input.answers[row.id]
    const selectedIndex =
      typeof submitted === 'number' && Number.isInteger(submitted) && submitted >= 0 && submitted < options.length
        ? submitted
        : null
    return {
      id: row.id,
      prompt: row.prompt,
      options,
      correctIndex,
      selectedIndex,
      isCorrect: selectedIndex !== null && selectedIndex === correctIndex,
      explanation: row.explanation,
    }
  })

  const total = results.length
  const score = results.filter((item) => item.isCorrect).length

  const saved = await db.one<ProgressRow>(
    `INSERT INTO assignment_progress (user_id, lesson_id, attempts, best_score, best_total, last_score, last_submitted_at, completed_at)
     VALUES ($1, $2, 1, $3::int, $4::int, $3::int, now(), CASE WHEN $3::int = $4::int THEN now() ELSE NULL END)
     ON CONFLICT (user_id, lesson_id) DO UPDATE SET
       attempts = assignment_progress.attempts + 1,
       best_score = GREATEST(assignment_progress.best_score, EXCLUDED.best_score),
       best_total = EXCLUDED.best_total,
       last_score = EXCLUDED.last_score,
       last_submitted_at = now(),
       completed_at = COALESCE(assignment_progress.completed_at, EXCLUDED.completed_at)
     RETURNING attempts, best_score, best_total, last_score, last_submitted_at, completed_at`,
    [user.id, lesson.id, score, total],
  )

  return {
    score,
    total,
    results,
    progress: toProgress(saved ?? {
      attempts: 1,
      best_score: score,
      best_total: total,
      last_score: score,
      last_submitted_at: new Date().toISOString(),
      completed_at: score === total ? new Date().toISOString() : null,
    }),
  }
}
