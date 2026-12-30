import { randomUUID } from 'node:crypto'
import { BILLING_RULES, formatZar, type SubjectSlug } from '@/lib/constants'
import { classifyLastMinuteHelp } from '@/lib/billing'
import { AppError } from '@/lib/errors'
import { formatDateTime } from '@/lib/format'
import { requireAdmin, requireStudent } from './auth.server'
import { getDb, type Db } from './db.server'
import { consumeRateLimit } from './email.server'
import { defaultChargeProvider, insertPendingCharge } from './renewal.server'

const PRESENCE_ONLINE_WINDOW_MS = 2 * 60 * 1000
const TUTOR_FALLBACK_NAME = 'MP Academy tutor'

type ThreadRow = {
  id: string
  student_id: string
  student_last_read_at: string | Date | null
  tutor_last_read_at: string | Date | null
  last_message_at: string | Date | null
  created_at: string | Date
}

type MessageRow = {
  id: string
  sender_role: 'student' | 'tutor'
  body: string
  created_at: string | Date
  username: string | null
  email: string
}

type HelpRequestRow = {
  id: string
  assignment_title: string
  due_at: string | Date
  note: string | null
  fee_cents: number
  created_at: string | Date
  payment_id: string | null
  payment_status: 'pending' | 'paid' | 'failed' | 'cancelled' | null
  payment_provider: string | null
  manual_method: string | null
  payment_reference: string | null
  review_note: string | null
}

export type TutorChatMessage = {
  id: string
  role: 'student' | 'tutor'
  body: string
  createdAt: string
  senderName: string
}

export type TutorHelpRequest = {
  id: string
  assignmentTitle: string
  dueAt: string
  note: string | null
  feeCents: number
  createdAt: string
  paymentId: string | null
  paymentStatus: HelpRequestRow['payment_status']
  paymentProvider: string | null
  manualMethod: string | null
  paymentReference: string | null
  reviewNote: string | null
}

export type TutorPresence = {
  online: boolean
  lastSeenAt: string | null
}

export type MyTutorChat = {
  threadId: string
  messages: TutorChatMessage[]
  tutor: TutorPresence
  helpRequests: TutorHelpRequest[]
  rules: { feeCents: number; windowHours: number }
}

export type AdminTutorThreadSummary = {
  id: string
  studentId: string
  studentName: string
  studentEmail: string
  grade: number
  unreadCount: number
  messageCount: number
  lastMessage: string | null
  lastMessageAt: string | null
  recentHelpRequests: number
}

export type AdminTutorThread = {
  thread: {
    id: string
    studentId: string
    studentName: string
    studentEmail: string
    grade: number
  }
  messages: TutorChatMessage[]
  helpRequests: TutorHelpRequest[]
}

function toIso(value: string | Date | null): string | null {
  if (!value) return null
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

function displayName(username: string | null, email: string): string {
  if (username) return `@${username}`
  return email.split('@')[0] ?? 'learner'
}

async function ensureThread(db: Db, studentId: string): Promise<ThreadRow> {
  const existing = await db.one<ThreadRow>(`SELECT * FROM tutor_threads WHERE student_id = $1`, [studentId])
  if (existing) return existing
  await db.query(
    `INSERT INTO tutor_threads (id, student_id) VALUES ($1, $2) ON CONFLICT (student_id) DO NOTHING`,
    [randomUUID(), studentId],
  )
  const created = await db.one<ThreadRow>(`SELECT * FROM tutor_threads WHERE student_id = $1`, [studentId])
  if (!created) throw new AppError('INTERNAL', 'Your tutor chat could not be opened. Please try again.')
  return created
}

async function loadMessages(db: Db, threadId: string, limit = 200): Promise<TutorChatMessage[]> {
  const rows = await db.query<MessageRow>(
    `SELECT m.id, m.sender_role, m.body, m.created_at, u.username, u.email
     FROM tutor_messages m JOIN users u ON u.id = m.sender_id
     WHERE m.thread_id = $1
     ORDER BY m.created_at DESC, m.id DESC
     LIMIT $2`,
    [threadId, limit],
  )
  return rows.reverse().map((row) => ({
    id: row.id,
    role: row.sender_role,
    body: row.body,
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    senderName: row.sender_role === 'tutor' ? (row.username ? `@${row.username}` : TUTOR_FALLBACK_NAME) : displayName(row.username, row.email),
  }))
}

function mapHelpRequest(row: HelpRequestRow): TutorHelpRequest {
  return {
    id: row.id,
    assignmentTitle: row.assignment_title,
    dueAt: toIso(row.due_at) ?? new Date().toISOString(),
    note: row.note,
    feeCents: row.fee_cents,
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    paymentId: row.payment_id,
    paymentStatus: row.payment_status,
    paymentProvider: row.payment_provider,
    manualMethod: row.manual_method,
    paymentReference: row.payment_reference,
    reviewNote: row.review_note,
  }
}

async function loadHelpRequests(db: Db, studentId: string, limit = 10): Promise<TutorHelpRequest[]> {
  const rows = await db.query<HelpRequestRow>(
    `SELECT r.id, r.assignment_title, r.due_at, r.note, r.fee_cents, r.created_at, r.payment_id,
            p.status AS payment_status, p.provider AS payment_provider, p.manual_method,
            p.payment_reference, p.review_note
     FROM last_minute_help_requests r
     LEFT JOIN payments p ON p.id = r.payment_id
     WHERE r.student_id = $1
     ORDER BY r.created_at DESC LIMIT $2`,
    [studentId, limit],
  )
  return rows.map(mapHelpRequest)
}

async function getTutorPresence(db: Db): Promise<TutorPresence> {
  const row = await db.one<{ last_seen_at: string | Date | null }>(
    `SELECT max(tp.last_seen_at) AS last_seen_at
     FROM tutor_presence tp JOIN users u ON u.id = tp.user_id
     WHERE u.role = 'admin'`,
  )
  const lastSeenAt = toIso(row?.last_seen_at ?? null)
  const online = Boolean(lastSeenAt && Date.now() - new Date(lastSeenAt).getTime() <= PRESENCE_ONLINE_WINDOW_MS)
  return { online, lastSeenAt }
}

/** Learner view: their own thread with a human tutor, plus the tutor's online/offline state. */
export async function getMyTutorChat(): Promise<MyTutorChat> {
  const user = await requireStudent()
  const db = await getDb()
  const thread = await ensureThread(db, user.id)
  await db.query(`UPDATE tutor_threads SET student_last_read_at = now() WHERE id = $1`, [thread.id])
  const [messages, tutor, helpRequests] = await Promise.all([
    loadMessages(db, thread.id),
    getTutorPresence(db),
    loadHelpRequests(db, user.id),
  ])
  return {
    threadId: thread.id,
    messages,
    tutor,
    helpRequests,
    rules: {
      feeCents: BILLING_RULES.lastMinuteHelpFeeZar * 100,
      windowHours: BILLING_RULES.lastMinuteWindowHours,
    },
  }
}

export async function sendStudentTutorMessage(input: { body: string }): Promise<TutorChatMessage> {
  const user = await requireStudent()
  const db = await getDb()
  const limit = await consumeRateLimit(db, `tutorstudent:${user.id}`, 30, 5 * 60 * 1000)
  if (!limit.allowed) throw new AppError('RATE_LIMITED', 'You are sending messages very quickly. Take a short pause and try again.')
  const thread = await ensureThread(db, user.id)
  const id = randomUUID()
  await db.query(
    `INSERT INTO tutor_messages (id, thread_id, sender_id, sender_role, body) VALUES ($1, $2, $3, 'student', $4)`,
    [id, thread.id, user.id, input.body],
  )
  await db.query(`UPDATE tutor_threads SET last_message_at = now(), student_last_read_at = now() WHERE id = $1`, [thread.id])
  return {
    id,
    role: 'student',
    body: input.body,
    createdAt: new Date().toISOString(),
    senderName: displayName(user.username, user.email),
  }
}

/**
 * Last-minute school assignment help costs R23.00 per request and only applies when the work is
 * due within 24 hours. Each request posts to the tutor chat and creates a pending R23.00 charge.
 */
export async function requestLastMinuteHelp(input: {
  assignmentTitle: string
  dueAt: string
  note?: string
}): Promise<{ requestId: string; paymentId: string; amountCents: number; threadId: string }> {
  const user = await requireStudent()
  const db = await getDb()
  const limit = await consumeRateLimit(db, `lastminute:${user.id}`, 10, 60 * 60 * 1000)
  if (!limit.allowed) throw new AppError('RATE_LIMITED', 'Too many last-minute requests in the last hour. Please wait a little and try again.')

  const dueDate = new Date(input.dueAt)
  if (Number.isNaN(dueDate.getTime())) throw new AppError('INVALID_DUE_DATE', 'Choose a valid due date and time.')
  const now = new Date()
  if (dueDate.getTime() < now.getTime() - 7 * 24 * 60 * 60 * 1000) {
    throw new AppError('DUE_DATE_TOO_OLD', 'That due date is more than a week ago. Message your tutor in the chat above instead.')
  }
  const feeCents = BILLING_RULES.lastMinuteHelpFeeZar * 100
  const classification = classifyLastMinuteHelp(dueDate, now)
  if (!classification.lastMinute) {
    throw new AppError(
      'NOT_LAST_MINUTE',
      `That work is due more than ${BILLING_RULES.lastMinuteWindowHours} hours away. Message your tutor in the chat above — that is included in your programme. The ${formatZar(feeCents / 100)} fee only applies to work due within ${BILLING_RULES.lastMinuteWindowHours} hours.`,
    )
  }

  const programme = await db.one<{ application_id: string; subjects: unknown }>(
    `SELECT application_id, subjects FROM payments
     WHERE user_id = $1 AND kind = 'programme' AND status = 'paid'
     ORDER BY paid_at ASC LIMIT 1`,
    [user.id],
  )
  if (!programme) {
    throw new AppError('NO_PROGRAMME', 'Last-minute help is available to enrolled learners once the programme payment is verified.')
  }
  let subjects: SubjectSlug[] = []
  if (typeof programme.subjects === 'string') {
    try { subjects = JSON.parse(programme.subjects) as SubjectSlug[] } catch { subjects = [] }
  } else if (Array.isArray(programme.subjects)) {
    subjects = programme.subjects as SubjectSlug[]
  }
  if (!subjects.length) subjects = ['mathematics']

  const thread = await ensureThread(db, user.id)
  const requestId = randomUUID()
  const note = (input.note ?? '').trim() || null
  const dueLabel = formatDateTime(dueDate)
  const messageId = randomUUID()
  const messageBody = [
    `Last-minute help requested: ${input.assignmentTitle}`,
    `Due: ${dueLabel}`,
    ...(note ? [note] : []),
    `A ${formatZar(feeCents / 100)} last-minute fee applies to this request.`,
  ].join('\n')
  await db.query(
    `INSERT INTO tutor_messages (id, thread_id, sender_id, sender_role, body) VALUES ($1, $2, $3, 'student', $4)`,
    [messageId, thread.id, user.id, messageBody],
  )
  await db.query(`UPDATE tutor_threads SET last_message_at = now(), student_last_read_at = now() WHERE id = $1`, [thread.id])

  const payment = await insertPendingCharge(db, {
    userId: user.id,
    applicationId: programme.application_id,
    subjects,
    amountCents: feeCents,
    provider: defaultChargeProvider(),
    kind: 'last_minute',
    periodIndex: null,
    dueDate: null,
    chargeRef: requestId,
    payerNote: `Last-minute help: ${input.assignmentTitle}`.slice(0, 300),
  })

  await db.query(
    `INSERT INTO last_minute_help_requests (id, student_id, thread_id, payment_id, assignment_title, due_at, note, fee_cents)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [requestId, user.id, thread.id, payment.id, input.assignmentTitle, dueDate.toISOString(), note, feeCents],
  )

  return { requestId, paymentId: payment.id, amountCents: feeCents, threadId: thread.id }
}

/** Tutor heartbeat: keeps the tutor marked online while their inbox is open. */
export async function tutorHeartbeat(): Promise<{ at: string }> {
  const admin = await requireAdmin()
  const db = await getDb()
  await db.query(
    `INSERT INTO tutor_presence (user_id, last_seen_at) VALUES ($1, now())
     ON CONFLICT (user_id) DO UPDATE SET last_seen_at = now()`,
    [admin.id],
  )
  return { at: new Date().toISOString() }
}

export async function adminListTutorThreads(): Promise<{ threads: AdminTutorThreadSummary[]; tutorOnline: boolean }> {
  const admin = await requireAdmin()
  const db = await getDb()
  await db.query(
    `INSERT INTO tutor_presence (user_id, last_seen_at) VALUES ($1, now())
     ON CONFLICT (user_id) DO UPDATE SET last_seen_at = now()`,
    [admin.id],
  )
  const rows = await db.query<
    ThreadRow & {
      username: string | null
      email: string
      grade: number
      message_count: number
      unread_count: number
      last_message: string | null
      recent_help_requests: number
    }
  >(
    `SELECT t.*, u.username, u.email, u.grade,
            (SELECT count(*)::int FROM tutor_messages m WHERE m.thread_id = t.id) AS message_count,
            (SELECT count(*)::int FROM tutor_messages m
             WHERE m.thread_id = t.id AND m.sender_role = 'student'
               AND (t.tutor_last_read_at IS NULL OR m.created_at > t.tutor_last_read_at)) AS unread_count,
            (SELECT m.body FROM tutor_messages m WHERE m.thread_id = t.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
            (SELECT count(*)::int FROM last_minute_help_requests r
             WHERE r.student_id = t.student_id AND r.created_at > now() - interval '2 days') AS recent_help_requests
     FROM tutor_threads t JOIN users u ON u.id = t.student_id
     ORDER BY COALESCE(t.last_message_at, t.created_at) DESC
     LIMIT 100`,
  )
  const presence = await getTutorPresence(db)
  return {
    tutorOnline: presence.online,
    threads: rows.map((row) => ({
      id: row.id,
      studentId: row.student_id,
      studentName: displayName(row.username, row.email),
      studentEmail: row.email,
      grade: Number(row.grade),
      unreadCount: Number(row.unread_count ?? 0),
      messageCount: Number(row.message_count ?? 0),
      lastMessage: row.last_message,
      lastMessageAt: toIso(row.last_message_at ?? row.created_at),
      recentHelpRequests: Number(row.recent_help_requests ?? 0),
    })),
  }
}

export async function adminGetTutorThread(input: { threadId: string }): Promise<AdminTutorThread> {
  await requireAdmin()
  const db = await getDb()
  const row = await db.one<ThreadRow & { username: string | null; email: string; grade: number }>(
    `SELECT t.*, u.username, u.email, u.grade
     FROM tutor_threads t JOIN users u ON u.id = t.student_id
     WHERE t.id = $1`,
    [input.threadId],
  )
  if (!row) throw new AppError('NOT_FOUND', 'That conversation could not be found.')
  await db.query(`UPDATE tutor_threads SET tutor_last_read_at = now() WHERE id = $1`, [row.id])
  const [messages, helpRequests] = await Promise.all([
    loadMessages(db, row.id),
    loadHelpRequests(db, row.student_id, 6),
  ])
  return {
    thread: {
      id: row.id,
      studentId: row.student_id,
      studentName: displayName(row.username, row.email),
      studentEmail: row.email,
      grade: Number(row.grade),
    },
    messages,
    helpRequests,
  }
}

export async function adminSendTutorMessage(input: { threadId: string; body: string }): Promise<TutorChatMessage> {
  const admin = await requireAdmin()
  const db = await getDb()
  const limit = await consumeRateLimit(db, `tutortutor:${admin.id}`, 120, 5 * 60 * 1000)
  if (!limit.allowed) throw new AppError('RATE_LIMITED', 'You are replying very quickly. Take a short pause and try again.')
  const thread = await db.one<ThreadRow>(`SELECT * FROM tutor_threads WHERE id = $1`, [input.threadId])
  if (!thread) throw new AppError('NOT_FOUND', 'That conversation could not be found.')
  const id = randomUUID()
  await db.query(
    `INSERT INTO tutor_messages (id, thread_id, sender_id, sender_role, body) VALUES ($1, $2, $3, 'tutor', $4)`,
    [id, thread.id, admin.id, input.body],
  )
  await db.query(`UPDATE tutor_threads SET last_message_at = now(), tutor_last_read_at = now() WHERE id = $1`, [thread.id])
  return {
    id,
    role: 'tutor',
    body: input.body,
    createdAt: new Date().toISOString(),
    senderName: admin.username ? `@${admin.username}` : TUTOR_FALLBACK_NAME,
  }
}
