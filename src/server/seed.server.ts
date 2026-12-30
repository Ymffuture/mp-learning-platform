import { randomUUID } from 'node:crypto'
import { Algorithm, hash } from '@node-rs/argon2'
import type { Db } from './db.server'
import { hashSeed } from '@/lib/domain'
import { usernameFromEmail } from '@/lib/username'
import type { Grade, SubjectSlug } from '@/lib/constants'
import { LESSON_BLUEPRINTS, lessonToMarkdown, slugifyLesson } from './lesson-source'
import { getQuestionBank } from './question-bank'

export const ARGON_OPTIONS = {
  algorithm: Algorithm.Argon2id,
  memoryCost: 19456,
  timeCost: 2,
  parallelism: 1,
  outputLen: 32,
}

export async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON_OPTIONS)
}

const daysAgo = (days: number) => new Date(Date.now() - days * 24 * 60 * 60 * 1000).toISOString()

async function seedQuestions(db: Db): Promise<void> {
  const bank = getQuestionBank()
  const existing = await db.one<{ count: number }>('SELECT count(*)::int AS count FROM questions')
  if (Number(existing?.count ?? 0) >= bank.length) return

  const chunkSize = 80
  for (let offset = 0; offset < bank.length; offset += chunkSize) {
    const chunk = bank.slice(offset, offset + chunkSize)
    const placeholders: string[] = []
    const params: unknown[] = []
    chunk.forEach((q, i) => {
      const base = i * 8
      placeholders.push(`($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}::jsonb, $${base + 7}, $${base + 8})`)
      params.push(q.id, q.subject, q.grade, q.topic, q.prompt, JSON.stringify(q.options), q.correctIndex, q.explanation)
    })
    await db.query(
      `INSERT INTO questions (id, subject, grade, topic, prompt, options, correct_index, explanation) VALUES ${placeholders.join(', ')} ON CONFLICT (id) DO NOTHING`,
      params,
    )
  }
}

function checkYourselfSection(content: string): string | null {
  const match = content.match(/(## Check yourself\n)([\s\S]*?)(?=\n\n## |$)/)
  return match ? match[2]!.trim() : null
}

function syncCheckYourself(existingContent: string, freshContent: string): string {
  const freshSection = checkYourselfSection(freshContent)
  if (!freshSection || !existingContent.includes('## Check yourself')) return existingContent
  return existingContent.replace(/(## Check yourself\n)([\s\S]*?)(?=\n\n## |$)/, (_match, heading: string) => `${heading}${freshSection}`)
}

async function seedLessons(db: Db): Promise<Map<string, string>> {
  const existing = await db.query<{ id: string; slug: string; content: string }>('SELECT id, slug, content FROM lessons')
  const bySlug = new Map(existing.map((row) => [row.slug, row]))
  const lessonIds = new Map<string, string>()
  let order = 1
  for (const blueprint of LESSON_BLUEPRINTS) {
    const slug = slugifyLesson(blueprint)
    const freshContent = lessonToMarkdown(blueprint)
    const current = bySlug.get(slug)
    if (current) {
      const synced = syncCheckYourself(current.content, freshContent)
      if (synced !== current.content) {
        await db.query(`UPDATE lessons SET content = $1, updated_at = now() WHERE id = $2`, [synced, current.id])
      }
      lessonIds.set(slug, current.id)
      order += 1
      continue
    }
    const id = `les_${hashSeed(slug).toString(36)}`
    await db.query(
      `INSERT INTO lessons (id, subject, grade, topic, slug, title, summary, content, estimated_minutes, order_index, published)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, true) ON CONFLICT (slug) DO NOTHING`,
      [id, blueprint.subject, blueprint.grade, blueprint.topic, slug, blueprint.title, blueprint.summary, freshContent, blueprint.minutes, order],
    )
    lessonIds.set(slug, id)
    order += 1
  }
  return lessonIds
}

async function createUser(
  db: Db,
  input: {
    id: string
    email: string
    username: string
    password: string
    role: 'student' | 'admin'
    grade: Grade
    dob: string
  },
): Promise<void> {
  const passwordHash = await hashPassword(input.password)
  await db.query(
    `INSERT INTO users (id, email, username, password_hash, role, grade, date_of_birth, email_verified_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, now()) ON CONFLICT (email) DO NOTHING`,
    [input.id, input.email.toLowerCase(), input.username, passwordHash, input.role, input.grade, input.dob],
  )
}

function makeSeededQuiz(
  bank: ReturnType<typeof getQuestionBank>,
  subject: SubjectSlug,
  grade: Grade,
  topic: string,
  count: number,
  correctCount: number,
) {
  const pool = bank.filter((q) => q.subject === subject && q.grade === grade && q.topic === topic)
  const chosen = pool.slice(0, count)
  const answers: Record<string, number> = {}
  const perQuestion: Record<string, boolean> = {}
  chosen.forEach((q, index) => {
    const right = index < correctCount
    answers[q.id] = right ? q.correctIndex : (q.correctIndex + 1) % 4
    perQuestion[q.id] = right
  })
  const correctAnswers: Record<string, number> = {}
  chosen.forEach((q) => { correctAnswers[q.id] = q.correctIndex })
  return { ids: chosen.map((q) => q.id), answers, feedback: { perQuestion, correctAnswers } }
}

async function seedDemoAccounts(db: Db, lessonIds: Map<string, string>, seedDemo: boolean): Promise<void> {
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase()
  const adminPassword = process.env.ADMIN_PASSWORD

  if (adminEmail && adminPassword && adminPassword.length >= 12) {
    const existing = await db.one('SELECT id FROM users WHERE email = $1', [adminEmail])
    if (!existing) {
      await createUser(db, {
        id: randomUUID(),
        email: adminEmail,
        username: usernameFromEmail(adminEmail),
        password: adminPassword,
        role: 'admin',
        grade: 12,
        dob: '1990-01-01',
      })
    }
  }

  if (!seedDemo) return

  const demoEmail = 'student@mpacademy.co.za'
  const existingDemo = await db.one<{ id: string }>('SELECT id FROM users WHERE email = $1', [demoEmail])
  if (!existingDemo) {
    await createUser(db, {
      id: 'usr_demo_student',
      email: demoEmail,
      username: 'mp_student',
      password: 'MPstudent#2026',
      role: 'student',
      grade: 11,
      dob: '2009-05-14',
    })
  }
  const existingAdmin = await db.one('SELECT id FROM users WHERE email = $1', ['admin@mpacademy.co.za'])
  if (!existingAdmin) {
    await createUser(db, {
      id: 'usr_local_admin',
      email: 'admin@mpacademy.co.za',
      username: 'mp_admin',
      password: 'MPadmin#2026',
      role: 'admin',
      grade: 12,
      dob: '1988-03-01',
    })
  }

  const demo = await db.one<{ id: string }>('SELECT id FROM users WHERE email = $1', [demoEmail])
  if (!demo) return
  const demoId = demo.id

  const attemptCount = await db.one<{ count: number }>('SELECT count(*)::int AS count FROM attempts WHERE user_id = $1', [demoId])
  if (Number(attemptCount?.count ?? 0) > 0) return

  const bank = getQuestionBank()
  const now = Date.now()
  const insertAttempt = async (input: {
    id: string
    subject: SubjectSlug
    kind: 'entrance' | 'quiz'
    topic: string | null
    grade: Grade
    ids: string[]
    score: number | null
    status: 'submitted' | 'expired'
    submittedAt: string
    attemptNumber: number
    answers?: Record<string, number>
    feedback?: Record<string, unknown>
  }) => {
    const startedAt = new Date(new Date(input.submittedAt).getTime() - 18 * 60 * 1000).toISOString()
    const expiresAt = new Date(new Date(input.submittedAt).getTime() + 2 * 60 * 1000).toISOString()
    await db.query(
      `INSERT INTO attempts (id, user_id, subject, kind, topic, grade, question_ids, answers, started_at, expires_at, submitted_at, status, score, max_score, attempt_number, feedback)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9, $10, $11, $12, $13, 20, $14, $15::jsonb)
       ON CONFLICT (id) DO NOTHING`,
      [
        input.id, demoId, input.subject, input.kind, input.topic, input.grade, JSON.stringify(input.ids),
        JSON.stringify(input.answers ?? {}), startedAt, expiresAt, input.submittedAt, input.status, input.score,
        input.attemptNumber, JSON.stringify(input.feedback ?? null),
      ],
    )
  }
  const passageAttempt = (subject: SubjectSlug, grade: Grade, score: number, submittedAt: string, id: string) => {
    const ids = bank.filter((q) => q.subject === subject && q.grade === grade).slice(0, 10).map((q) => q.id)
    return insertAttempt({ id, subject, kind: 'entrance', topic: null, grade, ids, score, status: 'submitted', submittedAt, attemptNumber: 1 })
  }

  await db.query(
    `INSERT INTO entrance_choices (user_id, subjects, chosen_at) VALUES ($1, $2::jsonb, $3) ON CONFLICT (user_id) DO NOTHING`,
    [demoId, JSON.stringify(['mathematics', 'physics']), daysAgo(36)],
  )
  await passageAttempt('mathematics', 11, 16, daysAgo(35), 'att_demo_ent_mat')
  await passageAttempt('physics', 11, 14, daysAgo(34), 'att_demo_ent_phy')
  await passageAttempt('life-sciences', 11, 8, daysAgo(5), 'att_demo_ent_lfs')

  const quizzes: Array<{ subject: SubjectSlug; topic: string; score: number; correct: number; days: number; id: string }> = [
    { subject: 'mathematics', topic: 'Functions & Graphs', score: 18, correct: 9, days: 12, id: 'att_demo_quiz_mat' },
    { subject: 'physics', topic: 'Mechanics', score: 14, correct: 7, days: 8, id: 'att_demo_quiz_phy' },
    { subject: 'life-sciences', topic: 'Cells & Molecular Life', score: 8, correct: 4, days: 4, id: 'att_demo_quiz_lfs' },
  ]
  for (const quiz of quizzes) {
    const built = makeSeededQuiz(bank, quiz.subject, 11, quiz.topic, 10, quiz.correct)
    await insertAttempt({
      id: quiz.id, subject: quiz.subject, kind: 'quiz', topic: quiz.topic, grade: 11, ids: built.ids,
      score: quiz.score, status: 'submitted', submittedAt: daysAgo(quiz.days), attemptNumber: 1,
      answers: built.answers, feedback: built.feedback,
    })
  }

  for (const slug of ['mathematics-g11-functions-graphs', 'physics-g11-mechanics']) {
    const lessonId = lessonIds.get(slug)
    if (lessonId) {
      await db.query(
        `INSERT INTO lesson_progress (user_id, lesson_id, completed_at) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [demoId, lessonId, new Date(now - 6 * 24 * 60 * 60 * 1000).toISOString()],
      )
    }
  }
}

export async function seedDatabase(db: Db, options: { demoAccounts?: boolean } = {}): Promise<void> {
  await seedQuestions(db)
  const lessonIds = await seedLessons(db)
  await seedDemoAccounts(db, lessonIds, options.demoAccounts ?? false)
}
