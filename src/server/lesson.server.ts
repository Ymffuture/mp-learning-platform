import type { Grade, SubjectSlug } from '@/lib/constants'
import { AppError } from '@/lib/errors'
import { requireStudent } from './auth.server'
import { requireAccess } from './access.server'
import { getDb } from './db.server'

export type LessonCard = {
  id: string
  slug: string
  subject: SubjectSlug
  grade: number
  topic: string
  title: string
  summary: string
  estimatedMinutes: number
  completed: boolean
}

export type LessonDetail = LessonCard & { content: string; completedAt: string | null }

type LessonRow = {
  id: string
  slug: string
  subject: SubjectSlug
  grade: number
  topic: string
  title: string
  summary: string
  content: string
  estimated_minutes: number
  completed: boolean
  completed_at: string | Date | null
}

function toIsoOrNull(value: string | Date | null): string | null {
  if (!value) return null
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

export async function getLessonLibrary(): Promise<{ grade: Grade; lessons: LessonCard[]; completedCount: number }> {
  const user = await requireStudent()
  const db = await getDb()
  const rows = await db.query<LessonRow>(
    `SELECT l.id, l.slug, l.subject, l.grade, l.topic, l.title, l.summary, l.content, l.estimated_minutes,
            (lp.completed_at IS NOT NULL) AS completed, lp.completed_at
     FROM lessons l
     LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.user_id = $1
     WHERE l.grade = $2 AND l.published = true
     ORDER BY l.order_index, l.title`,
    [user.id, user.grade],
  )
  const lessons = rows.map((row) => ({
    id: row.id,
    slug: row.slug,
    subject: row.subject,
    grade: row.grade,
    topic: row.topic,
    title: row.title,
    summary: row.summary,
    estimatedMinutes: row.estimated_minutes,
    completed: Boolean(row.completed),
  }))
  return { grade: user.grade, lessons, completedCount: lessons.filter((lesson) => lesson.completed).length }
}

export async function getLesson(input: { slug: string }): Promise<LessonDetail | null> {
  const user = await requireStudent()
  const db = await getDb()
  const row = await db.one<LessonRow>(
    `SELECT l.id, l.slug, l.subject, l.grade, l.topic, l.title, l.summary, l.content, l.estimated_minutes,
            (lp.completed_at IS NOT NULL) AS completed, lp.completed_at
     FROM lessons l
     LEFT JOIN lesson_progress lp ON lp.lesson_id = l.id AND lp.user_id = $1
     WHERE l.slug = $2 AND l.grade = $3 AND l.published = true`,
    [user.id, input.slug, user.grade],
  )
  if (!row) return null
  await requireAccess(db, user.id, row.subject)
  return {
    id: row.id,
    slug: row.slug,
    subject: row.subject,
    grade: row.grade,
    topic: row.topic,
    title: row.title,
    summary: row.summary,
    content: row.content,
    estimatedMinutes: row.estimated_minutes,
    completed: Boolean(row.completed),
    completedAt: toIsoOrNull(row.completed_at),
  }
}

export async function setLessonComplete(input: { lessonId: string; complete: boolean }): Promise<{ completed: boolean }> {
  const user = await requireStudent()
  const db = await getDb()
  const lesson = await db.one<{ id: string }>(
    `SELECT id FROM lessons WHERE id = $1 AND grade = $2 AND published = true`,
    [input.lessonId, user.grade],
  )
  if (!lesson) throw new AppError('NOT_FOUND', 'That lesson is not available for your grade.')

  if (input.complete) {
    await db.query(
      `INSERT INTO lesson_progress (user_id, lesson_id, completed_at) VALUES ($1, $2, now())
       ON CONFLICT (user_id, lesson_id) DO UPDATE SET completed_at = now()`,
      [user.id, lesson.id],
    )
  } else {
    await db.query(`DELETE FROM lesson_progress WHERE user_id = $1 AND lesson_id = $2`, [user.id, lesson.id])
  }
  return { completed: input.complete }
}

export async function getNotesDownload(slug: string): Promise<{ filename: string; content: string } | null> {
  const user = await requireStudent()
  const db = await getDb()
  const lesson = await db.one<{ slug: string; subject: string; title: string; content: string }>(
    `SELECT slug, subject, title, content FROM lessons WHERE slug = $1 AND grade = $2 AND published = true`,
    [slug, user.grade],
  )
  if (!lesson) return null
  await requireAccess(db, user.id, lesson.subject)
  return { filename: `${lesson.slug}-revision-notes.md`, content: lesson.content }
}
