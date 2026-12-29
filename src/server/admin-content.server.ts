import { randomUUID } from 'node:crypto'
import { SUBJECT_BY_SLUG, type Grade, type SubjectSlug } from '@/lib/constants'
import { AppError } from '@/lib/errors'
import { adminLessonSchema, adminQuestionSchema } from '@/lib/schemas'
import { requireAdmin } from './auth.server'
import { getDb } from './db.server'

export type AdminLesson = {
  id: string
  subject: SubjectSlug
  grade: number
  topic: string
  slug: string
  title: string
  summary: string
  content: string
  estimatedMinutes: number
  orderIndex: number
  published: boolean
  updatedAt: string
}

export async function adminListLessons(): Promise<{ lessons: AdminLesson[] }> {
  await requireAdmin()
  const db = await getDb()
  const rows = await db.query<{
    id: string; subject: SubjectSlug; grade: number; topic: string; slug: string; title: string; summary: string;
    content: string; estimated_minutes: number; order_index: number; published: boolean; updated_at: string | Date
  }>(`SELECT * FROM lessons ORDER BY subject, grade, order_index, title`)
  return {
    lessons: rows.map((row) => ({
      id: row.id,
      subject: row.subject,
      grade: row.grade,
      topic: row.topic,
      slug: row.slug,
      title: row.title,
      summary: row.summary,
      content: row.content,
      estimatedMinutes: row.estimated_minutes,
      orderIndex: row.order_index,
      published: row.published,
      updatedAt: row.updated_at instanceof Date ? row.updated_at.toISOString() : new Date(row.updated_at).toISOString(),
    })),
  }
}

function slugBase(subject: SubjectSlug, grade: number, topic: string): string {
  return `${subject}-g${grade}-${topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}`
}

export async function adminSaveLesson(input: {
  id?: string
  subject: SubjectSlug
  grade: Grade
  topic: string
  title: string
  summary: string
  content: string
  estimatedMinutes: number
  published: boolean
}): Promise<{ id: string }> {
  await requireAdmin()
  const parsed = adminLessonSchema.safeParse(input)
  if (!parsed.success) throw new AppError('INVALID_LESSON', parsed.error.issues[0]?.message ?? 'Check the lesson fields.')
  const data = parsed.data
  const db = await getDb()

  if (data.id) {
    const updated = await db.one<{ id: string }>(
      `UPDATE lessons
       SET subject = $1, grade = $2, topic = $3, title = $4, summary = $5, content = $6,
           estimated_minutes = $7, published = $8, updated_at = now()
       WHERE id = $9 RETURNING id`,
      [data.subject, data.grade, data.topic, data.title, data.summary, data.content, data.estimatedMinutes, data.published, data.id],
    )
    if (!updated) throw new AppError('NOT_FOUND', 'That lesson could not be found.')
    return { id: updated.id }
  }

  const base = slugBase(data.subject, data.grade, data.topic)
  let slug = base
  for (let suffix = 2; suffix < 50; suffix++) {
    const exists = await db.one<{ id: string }>(`SELECT id FROM lessons WHERE slug = $1`, [slug])
    if (!exists) break
    slug = `${base}-${suffix}`
  }
  const maxOrder = await db.one<{ max: number | null }>(`SELECT max(order_index)::int AS max FROM lessons WHERE grade = $1`, [data.grade])
  const id = `les_${randomUUID()}`
  await db.query(
    `INSERT INTO lessons (id, subject, grade, topic, slug, title, summary, content, estimated_minutes, order_index, published)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [id, data.subject, data.grade, data.topic, slug, data.title, data.summary, data.content, data.estimatedMinutes, (maxOrder?.max ?? 0) + 1, data.published],
  )
  return { id }
}

export type AdminQuestion = {
  id: string
  subject: SubjectSlug
  grade: number
  topic: string
  prompt: string
  options: string[]
  correctIndex: number
  explanation: string
  active: boolean
  createdAt: string
}

export async function adminListQuestions(): Promise<{ questions: AdminQuestion[] }> {
  await requireAdmin()
  const db = await getDb()
  const rows = await db.query<{
    id: string; subject: SubjectSlug; grade: number; topic: string; prompt: string; options: unknown;
    correct_index: number; explanation: string; active: boolean; created_at: string | Date
  }>(`SELECT id, subject, grade, topic, prompt, options, correct_index, explanation, active, created_at FROM questions ORDER BY subject, grade, topic, created_at, id`)
  return {
    questions: rows.map((row) => {
      let options: string[] = []
      if (Array.isArray(row.options)) options = row.options.map(String)
      else if (typeof row.options === 'string') {
        try { options = (JSON.parse(row.options) as unknown[]).map(String) } catch { options = [] }
      }
      return {
        id: row.id,
        subject: row.subject,
        grade: row.grade,
        topic: row.topic,
        prompt: row.prompt,
        options,
        correctIndex: row.correct_index,
        explanation: row.explanation,
        active: row.active,
        createdAt: row.created_at instanceof Date ? row.created_at.toISOString() : new Date(row.created_at).toISOString(),
      }
    }),
  }
}

export async function adminSaveQuestion(input: {
  id?: string
  subject: SubjectSlug
  grade: Grade
  topic: string
  prompt: string
  options: [string, string, string, string]
  correctIndex: number
  explanation: string
  active: boolean
}): Promise<{ id: string }> {
  await requireAdmin()
  const parsed = adminQuestionSchema.safeParse(input)
  if (!parsed.success) throw new AppError('INVALID_QUESTION', parsed.error.issues[0]?.message ?? 'Check the question fields.')
  const data = parsed.data
  const options = data.options.map((option) => option.trim())
  if (new Set(options).size !== 4) throw new AppError('INVALID_QUESTION', 'Each of the four options must be different.')
  if (!SUBJECT_BY_SLUG[data.subject]?.topics.includes(data.topic)) {
    throw new AppError('INVALID_TOPIC', 'Use one of the official topics for this subject so the question can be selected for quizzes.')
  }
  const db = await getDb()

  const duplicate = await db.one<{ id: string }>(
    `SELECT id FROM questions WHERE subject = $1 AND grade = $2 AND topic = $3 AND lower(prompt) = lower($4) AND ($5::text IS NULL OR id <> $5)`,
    [data.subject, data.grade, data.topic, data.prompt, data.id ?? null],
  )
  if (duplicate) throw new AppError('DUPLICATE_QUESTION', 'A question with this exact prompt already exists in this grade and topic pool.')

  if (data.id) {
    const updated = await db.one<{ id: string }>(
      `UPDATE questions
       SET subject = $1, grade = $2, topic = $3, prompt = $4, options = $5::jsonb, correct_index = $6, explanation = $7, active = $8
       WHERE id = $9 RETURNING id`,
      [data.subject, data.grade, data.topic, data.prompt, JSON.stringify(options), data.correctIndex, data.explanation, data.active, data.id],
    )
    if (!updated) throw new AppError('NOT_FOUND', 'That question could not be found.')
    return { id: updated.id }
  }

  const id = `q_custom_${randomUUID()}`
  await db.query(
    `INSERT INTO questions (id, subject, grade, topic, prompt, options, correct_index, explanation, active)
     VALUES ($1, $2, $3, $4, $5, $6::jsonb, $7, $8, $9)`,
    [id, data.subject, data.grade, data.topic, data.prompt, JSON.stringify(options), data.correctIndex, data.explanation, data.active],
  )
  return { id }
}
