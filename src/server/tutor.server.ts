import { createHash, randomUUID } from 'node:crypto'
import { avatarSrc } from '@/lib/avatar'
import { BILLING_RULES, formatZar, type SubjectSlug } from '@/lib/constants'
import { classifyLastMinuteHelp } from '@/lib/billing'
import type { ChatRole } from '@/lib/chat'
import { AppError } from '@/lib/errors'
import { formatDateTime } from '@/lib/format'
import { getCurrentUser, requireAdmin, requireStudent, requireUser, SESSION_COOKIE } from './auth.server'
import { getTypingState, notifyThread, setTypingState } from './chat-bus.server'
import { getDb, type Db } from './db.server'
import { consumeRateLimit } from './email.server'
import { defaultChargeProvider, insertPendingCharge } from './renewal.server'

const PRESENCE_ONLINE_WINDOW_MS = 2 * 60 * 1000
const TUTOR_FALLBACK_NAME = 'MP Academy tutor'

type ThreadRow = {
  id: string
  student_id: string
  tutor_id: string | null
  student_last_read_at: string | Date | null
  tutor_last_read_at: string | Date | null
  last_message_at: string | Date | null
  created_at: string | Date
}

type MessageRow = {
  id: string
  sender_role: ChatRole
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
  role: ChatRole
  body: string
  createdAt: string
  senderName: string
}

export type ChatPresence = {
  online: boolean
  lastSeenAt: string | null
}

export type ChatPeerProfile = {
  id: string | null
  name: string
  username: string | null
  avatarUrl: string | null
}

export type ChatReadState = {
  studentLastReadAt: string | null
  tutorLastReadAt: string | null
}

export type ChatLiveState = {
  readState: ChatReadState
  presence: Record<ChatRole, ChatPresence>
  typing: Record<ChatRole, boolean>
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

export type MyTutorChat = {
  threadId: string
  messages: TutorChatMessage[]
  tutor: ChatPeerProfile
  live: ChatLiveState
  helpRequests: TutorHelpRequest[]
  rules: { feeCents: number; windowHours: number }
}

export type AdminTutorThreadSummary = {
  id: string
  studentId: string
  studentName: string
  studentEmail: string
  grade: number
  studentOnline: boolean
  studentLastSeenAt: string | null
  studentAvatarUrl: string | null
  awaitingReplyCount: number
  messageCount: number
  lastMessage: string | null
  lastMessageAt: string | null
  recentHelpRequests: number
  unassigned: boolean
}

export type AdminTutorThread = {
  thread: {
    id: string
    studentId: string
    studentName: string
    studentEmail: string
    grade: number
    avatarUrl: string | null
    online: boolean
    lastSeenAt: string | null
  }
  messages: TutorChatMessage[]
  helpRequests: TutorHelpRequest[]
  live: ChatLiveState
}

export type ChatStreamAccess = {
  role: ChatRole
  threadId: string
  studentId: string
  tutorId: string | null
}

export type ChatStreamSnapshot = {
  role: ChatRole
  threadId: string
  messages: TutorChatMessage[]
  live: ChatLiveState
}

export type ChatStreamUpdate = {
  messages: TutorChatMessage[]
  live: ChatLiveState
}

/** Messages from the other side that are still waiting for your reply, shown as a nav badge. */
export type ChatNotificationSummary = {
  count: number
  threads: number
  latest: { body: string; createdAt: string; fromName: string } | null
}

type PendingSummaryRow = {
  pending_count: number
  thread_count: number
  last_body: string | null
  last_created_at: string | Date | null
  last_username: string | null
  last_email: string | null
}

const PENDING_SUMMARY_COLUMNS = `count(*)::int AS pending_count,
            count(DISTINCT p.thread_id)::int AS thread_count,
            (array_agg(p.body ORDER BY p.created_at DESC, p.id DESC))[1] AS last_body,
            (array_agg(p.created_at ORDER BY p.created_at DESC, p.id DESC))[1] AS last_created_at,
            (array_agg(u.username ORDER BY p.created_at DESC, p.id DESC))[1] AS last_username,
            (array_agg(u.email ORDER BY p.created_at DESC, p.id DESC))[1] AS last_email`

// Only messages that arrived after the reader's own latest message count, so a badge clears when
// they answer rather than when they merely open the chat.
const STUDENT_PENDING_SQL = `
  WITH my_threads AS (
    SELECT id FROM tutor_threads WHERE student_id = $1
  ),
  last_own AS (
    SELECT created_at, id FROM tutor_messages
    WHERE thread_id IN (SELECT id FROM my_threads) AND sender_role = 'student'
    ORDER BY created_at DESC, id DESC
    LIMIT 1
  ),
  pending AS (
    SELECT m.id, m.thread_id, m.body, m.created_at, m.sender_id
    FROM tutor_messages m
    WHERE m.thread_id IN (SELECT id FROM my_threads)
      AND m.sender_role = 'tutor'
      AND (
        NOT EXISTS (SELECT 1 FROM last_own)
        OR m.created_at > (SELECT created_at FROM last_own)
        OR (m.created_at = (SELECT created_at FROM last_own) AND m.id > (SELECT id FROM last_own))
      )
  )
  SELECT ${PENDING_SUMMARY_COLUMNS}
  FROM pending p JOIN users u ON u.id = p.sender_id`

const TUTOR_PENDING_SQL = `
  WITH my_threads AS (
    SELECT id FROM tutor_threads WHERE tutor_id = $1 OR tutor_id IS NULL
  ),
  last_own AS (
    SELECT DISTINCT ON (thread_id) thread_id, created_at, id
    FROM tutor_messages
    WHERE thread_id IN (SELECT id FROM my_threads) AND sender_role = 'tutor'
    ORDER BY thread_id, created_at DESC, id DESC
  ),
  pending AS (
    SELECT m.id, m.thread_id, m.body, m.created_at, m.sender_id
    FROM tutor_messages m
    LEFT JOIN last_own lo ON lo.thread_id = m.thread_id
    WHERE m.thread_id IN (SELECT id FROM my_threads)
      AND m.sender_role = 'student'
      AND (
        lo.thread_id IS NULL
        OR m.created_at > lo.created_at
        OR (m.created_at = lo.created_at AND m.id > lo.id)
      )
  )
  SELECT ${PENDING_SUMMARY_COLUMNS}
  FROM pending p JOIN users u ON u.id = p.sender_id`

function toIso(value: string | Date | null): string | null {
  if (!value) return null
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

function isWithinOnlineWindow(iso: string | null): boolean {
  return Boolean(iso && Date.now() - new Date(iso).getTime() <= PRESENCE_ONLINE_WINDOW_MS)
}

function displayName(username: string | null, email: string): string {
  if (username) return `@${username}`
  return email.split('@')[0] ?? 'learner'
}

function tutorDisplayName(username: string | null, email: string | null): string {
  if (username) return `@${username}`
  if (email) return email.split('@')[0] ?? TUTOR_FALLBACK_NAME
  return TUTOR_FALLBACK_NAME
}

/** Picks the admin who tutors this learner: lightest load first, then whoever was most recently online. */
async function pickTutorId(db: Db): Promise<string | null> {
  const row = await db.one<{ id: string }>(
    `SELECT u.id
     FROM users u
     LEFT JOIN tutor_threads t ON t.tutor_id = u.id
     LEFT JOIN tutor_presence p ON p.user_id = u.id
     WHERE u.role = 'admin'
     GROUP BY u.id, u.created_at
     ORDER BY count(t.id) ASC, max(p.last_seen_at) DESC NULLS LAST, u.created_at ASC
     LIMIT 1`,
  )
  return row?.id ?? null
}

async function ensureThread(db: Db, studentId: string): Promise<ThreadRow> {
  let thread = await db.one<ThreadRow>(`SELECT * FROM tutor_threads WHERE student_id = $1`, [studentId])
  if (thread && thread.tutor_id) return thread
  const tutorId = thread?.tutor_id ?? (await pickTutorId(db))
  if (!thread) {
    await db.query(
      `INSERT INTO tutor_threads (id, student_id, tutor_id) VALUES ($1, $2, $3) ON CONFLICT (student_id) DO NOTHING`,
      [randomUUID(), studentId, tutorId],
    )
    thread = await db.one<ThreadRow>(`SELECT * FROM tutor_threads WHERE student_id = $1`, [studentId])
    if (!thread) throw new AppError('INTERNAL', 'Your tutor chat could not be opened. Please try again.')
    return thread
  }
  if (tutorId) {
    await db.query(`UPDATE tutor_threads SET tutor_id = $1 WHERE id = $2 AND tutor_id IS NULL`, [tutorId, thread.id])
    thread.tutor_id = tutorId
  }
  return thread
}

/** A tutor can open and reply to their own conversations, or claim one that no tutor owns yet. */
async function claimThread(db: Db, threadId: string, adminId: string): Promise<ThreadRow> {
  const thread = await db.one<ThreadRow>(`SELECT * FROM tutor_threads WHERE id = $1`, [threadId])
  if (!thread) throw new AppError('NOT_FOUND', 'That conversation could not be found.')
  if (thread.tutor_id && thread.tutor_id !== adminId) {
    throw new AppError('FORBIDDEN', 'This conversation is assigned to another tutor.')
  }
  if (!thread.tutor_id) {
    await db.query(`UPDATE tutor_threads SET tutor_id = $1 WHERE id = $2 AND tutor_id IS NULL`, [adminId, threadId])
    thread.tutor_id = adminId
  }
  return thread
}

function mapMessageRow(row: MessageRow): TutorChatMessage {
  return {
    id: row.id,
    role: row.sender_role,
    body: row.body,
    createdAt: toIso(row.created_at) ?? new Date().toISOString(),
    senderName: row.sender_role === 'tutor' ? tutorDisplayName(row.username, row.email) : displayName(row.username, row.email),
  }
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
  return rows.reverse().map(mapMessageRow)
}

export async function loadNewChatMessages(
  threadId: string,
  after: { createdAt: string; id: string } | null,
): Promise<TutorChatMessage[]> {
  const db = await getDb()
  const rows = after
    ? await db.query<MessageRow>(
        `SELECT m.id, m.sender_role, m.body, m.created_at, u.username, u.email
         FROM tutor_messages m JOIN users u ON u.id = m.sender_id
         WHERE m.thread_id = $1
           AND (m.created_at > $2::timestamptz OR (m.created_at = $2::timestamptz AND m.id > $3))
         ORDER BY m.created_at ASC, m.id ASC
         LIMIT 100`,
        [threadId, after.createdAt, after.id],
      )
    : await db.query<MessageRow>(
        `SELECT m.id, m.sender_role, m.body, m.created_at, u.username, u.email
         FROM tutor_messages m JOIN users u ON u.id = m.sender_id
         WHERE m.thread_id = $1
         ORDER BY m.created_at ASC, m.id ASC
         LIMIT 200`,
        [threadId],
      )
  return rows.map(mapMessageRow)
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

async function touchPresence(db: Db, userId: string): Promise<void> {
  await db.query(
    `INSERT INTO tutor_presence (user_id, last_seen_at) VALUES ($1, now())
     ON CONFLICT (user_id) DO UPDATE SET last_seen_at = now()`,
    [userId],
  )
}

async function presenceFor(db: Db, userId: string | null): Promise<ChatPresence> {
  if (!userId) return { online: false, lastSeenAt: null }
  const row = await db.one<{ last_seen_at: string | Date | null }>(
    `SELECT last_seen_at FROM tutor_presence WHERE user_id = $1`,
    [userId],
  )
  const lastSeenAt = toIso(row?.last_seen_at ?? null)
  return { online: isWithinOnlineWindow(lastSeenAt), lastSeenAt }
}

async function loadTutorProfile(db: Db, tutorId: string | null): Promise<ChatPeerProfile> {
  if (!tutorId) return { id: null, name: TUTOR_FALLBACK_NAME, username: null, avatarUrl: null }
  const row = await db.one<{
    id: string
    username: string | null
    email: string
    avatar_path: string | null
    avatar_url: string | null
  }>(`SELECT id, username, email, avatar_path, avatar_url FROM users WHERE id = $1`, [tutorId])
  if (!row) return { id: tutorId, name: TUTOR_FALLBACK_NAME, username: null, avatarUrl: null }
  return {
    id: row.id,
    name: tutorDisplayName(row.username, row.email),
    username: row.username,
    avatarUrl: avatarSrc(row),
  }
}

function readStateFrom(row: Pick<ThreadRow, 'student_last_read_at' | 'tutor_last_read_at'>): ChatReadState {
  return {
    studentLastReadAt: toIso(row.student_last_read_at),
    tutorLastReadAt: toIso(row.tutor_last_read_at),
  }
}

async function liveStateFromThread(db: Db, thread: ThreadRow): Promise<ChatLiveState> {
  const [student, tutor] = await Promise.all([presenceFor(db, thread.student_id), presenceFor(db, thread.tutor_id)])
  return {
    readState: readStateFrom(thread),
    presence: { student, tutor },
    typing: getTypingState(thread.id),
  }
}

async function loadFreshThread(db: Db, threadId: string): Promise<ThreadRow> {
  const thread = await db.one<ThreadRow>(`SELECT * FROM tutor_threads WHERE id = $1`, [threadId])
  if (!thread) throw new AppError('NOT_FOUND', 'That conversation could not be found.')
  return thread
}

/** Learner view: their own thread with their assigned tutor, plus live presence and read receipts. */
export async function getMyTutorChat(): Promise<MyTutorChat> {
  const user = await requireStudent()
  const db = await getDb()
  const thread = await ensureThread(db, user.id)
  const fresh = await loadFreshThread(db, thread.id)
  const [messages, tutor, live, helpRequests] = await Promise.all([
    loadMessages(db, thread.id),
    loadTutorProfile(db, fresh.tutor_id),
    liveStateFromThread(db, fresh),
    loadHelpRequests(db, user.id),
  ])
  return {
    threadId: thread.id,
    messages,
    tutor,
    live,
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
  setTypingState(thread.id, 'student', false)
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
  setTypingState(thread.id, 'student', false)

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

/** Learner heartbeat: keeps them marked online for their tutor while the chat is open. */
export async function studentChatHeartbeat(): Promise<{ at: string }> {
  const user = await requireStudent()
  const db = await getDb()
  await touchPresence(db, user.id)
  return { at: new Date().toISOString() }
}

/** Tutor heartbeat: keeps the tutor marked online while their inbox is open. */
export async function tutorHeartbeat(): Promise<{ at: string }> {
  const admin = await requireAdmin()
  const db = await getDb()
  await touchPresence(db, admin.id)
  return { at: new Date().toISOString() }
}

/** Marks every tutor message as read for the learner (blue ticks on the tutor's screen). */
export async function markStudentChatRead(): Promise<ChatReadState> {
  const user = await requireStudent()
  const db = await getDb()
  const thread = await ensureThread(db, user.id)
  await db.query(`UPDATE tutor_threads SET student_last_read_at = now() WHERE id = $1`, [thread.id])
  const fresh = await loadFreshThread(db, thread.id)
  notifyThread(thread.id)
  return readStateFrom(fresh)
}

export async function adminMarkTutorThreadRead(input: { threadId: string }): Promise<ChatReadState> {
  const admin = await requireAdmin()
  const db = await getDb()
  const thread = await claimThread(db, input.threadId, admin.id)
  await db.query(`UPDATE tutor_threads SET tutor_last_read_at = now() WHERE id = $1`, [thread.id])
  const fresh = await loadFreshThread(db, thread.id)
  notifyThread(thread.id)
  return readStateFrom(fresh)
}

/** "Typing…" state for the composer, stored in memory and pushed to the other side over the stream. */
export async function setChatTyping(input: { typing: boolean; threadId?: string }): Promise<{ ok: true }> {
  const user = await requireUser()
  const db = await getDb()
  if (user.role === 'student') {
    const thread = await ensureThread(db, user.id)
    setTypingState(thread.id, 'student', input.typing)
    return { ok: true }
  }
  if (!input.threadId) throw new AppError('NOT_FOUND', 'Choose a conversation first.')
  const thread = await claimThread(db, input.threadId, user.id)
  setTypingState(thread.id, 'tutor', input.typing)
  return { ok: true }
}

export async function adminListTutorThreads(): Promise<{ threads: AdminTutorThreadSummary[]; tutorOnline: boolean }> {
  const admin = await requireAdmin()
  const db = await getDb()
  await touchPresence(db, admin.id)
  const rows = await db.query<
    ThreadRow & {
      username: string | null
      email: string
      grade: number
      avatar_path: string | null
      avatar_url: string | null
      message_count: number
      awaiting_reply_count: number
      last_message: string | null
      recent_help_requests: number
      student_last_seen_at: string | Date | null
    }
  >(
    `SELECT t.*, u.username, u.email, u.grade, u.avatar_path, u.avatar_url,
            (SELECT count(*)::int FROM tutor_messages m WHERE m.thread_id = t.id) AS message_count,
            (SELECT count(*)::int FROM tutor_messages m
             WHERE m.thread_id = t.id AND m.sender_role = 'student'
               AND NOT EXISTS (
                 SELECT 1 FROM tutor_messages r
                 WHERE r.thread_id = t.id AND r.sender_role = 'tutor'
                   AND (r.created_at > m.created_at OR (r.created_at = m.created_at AND r.id > m.id))
               )) AS awaiting_reply_count,
            (SELECT m.body FROM tutor_messages m WHERE m.thread_id = t.id ORDER BY m.created_at DESC LIMIT 1) AS last_message,
            (SELECT max(p.last_seen_at) FROM tutor_presence p WHERE p.user_id = t.student_id) AS student_last_seen_at,
            (SELECT count(*)::int FROM last_minute_help_requests r
             WHERE r.student_id = t.student_id AND r.created_at > now() - interval '2 days') AS recent_help_requests
     FROM tutor_threads t JOIN users u ON u.id = t.student_id
     WHERE t.tutor_id = $1 OR t.tutor_id IS NULL
     ORDER BY COALESCE(t.last_message_at, t.created_at) DESC
     LIMIT 100`,
    [admin.id],
  )
  const ownPresence = await presenceFor(db, admin.id)
  return {
    tutorOnline: ownPresence.online,
    threads: rows.map((row) => {
      const studentLastSeenAt = toIso(row.student_last_seen_at ?? null)
      return {
        id: row.id,
        studentId: row.student_id,
        studentName: displayName(row.username, row.email),
        studentEmail: row.email,
        grade: Number(row.grade),
        studentOnline: isWithinOnlineWindow(studentLastSeenAt),
        studentLastSeenAt,
        studentAvatarUrl: avatarSrc(row),
        awaitingReplyCount: Number(row.awaiting_reply_count ?? 0),
        messageCount: Number(row.message_count ?? 0),
        lastMessage: row.last_message,
        lastMessageAt: toIso(row.last_message_at ?? row.created_at),
        recentHelpRequests: Number(row.recent_help_requests ?? 0),
        unassigned: !row.tutor_id,
      }
    }),
  }
}

export async function adminGetTutorThread(input: { threadId: string }): Promise<AdminTutorThread> {
  const admin = await requireAdmin()
  const db = await getDb()
  const thread = await claimThread(db, input.threadId, admin.id)
  await db.query(`UPDATE tutor_threads SET tutor_last_read_at = now() WHERE id = $1`, [thread.id])
  const row = await db.one<{
    id: string
    username: string | null
    email: string
    grade: number
    avatar_path: string | null
    avatar_url: string | null
  }>(`SELECT id, username, email, grade, avatar_path, avatar_url FROM users WHERE id = $1`, [thread.student_id])
  if (!row) throw new AppError('NOT_FOUND', 'That learner could not be found.')
  const fresh = await loadFreshThread(db, thread.id)
  const [messages, helpRequests, live] = await Promise.all([
    loadMessages(db, thread.id),
    loadHelpRequests(db, thread.student_id, 6),
    liveStateFromThread(db, fresh),
  ])
  return {
    thread: {
      id: fresh.id,
      studentId: thread.student_id,
      studentName: displayName(row.username, row.email),
      studentEmail: row.email,
      grade: Number(row.grade),
      avatarUrl: avatarSrc(row),
      online: live.presence.student.online,
      lastSeenAt: live.presence.student.lastSeenAt,
    },
    messages,
    helpRequests,
    live,
  }
}

export async function adminSendTutorMessage(input: { threadId: string; body: string }): Promise<TutorChatMessage> {
  const admin = await requireAdmin()
  const db = await getDb()
  const limit = await consumeRateLimit(db, `tutortutor:${admin.id}`, 120, 5 * 60 * 1000)
  if (!limit.allowed) throw new AppError('RATE_LIMITED', 'You are replying very quickly. Take a short pause and try again.')
  const thread = await claimThread(db, input.threadId, admin.id)
  const id = randomUUID()
  await db.query(
    `INSERT INTO tutor_messages (id, thread_id, sender_id, sender_role, body) VALUES ($1, $2, $3, 'tutor', $4)`,
    [id, thread.id, admin.id, input.body],
  )
  await db.query(`UPDATE tutor_threads SET last_message_at = now(), tutor_last_read_at = now() WHERE id = $1`, [thread.id])
  setTypingState(thread.id, 'tutor', false)
  return {
    id,
    role: 'tutor',
    body: input.body,
    createdAt: new Date().toISOString(),
    senderName: tutorDisplayName(admin.username, admin.email),
  }
}

async function streamAccessForUser(
  user: { id: string; role: 'student' | 'admin' },
  requestedThreadId: string | null,
): Promise<ChatStreamAccess> {
  const db = await getDb()
  if (user.role === 'student') {
    const thread = await ensureThread(db, user.id)
    return { role: 'student', threadId: thread.id, studentId: user.id, tutorId: thread.tutor_id }
  }
  if (!requestedThreadId) throw new AppError('NOT_FOUND', 'Choose a conversation first.')
  const thread = await claimThread(db, requestedThreadId, user.id)
  return { role: 'tutor', threadId: thread.id, studentId: thread.student_id, tutorId: user.id }
}

function sessionTokenFromRequest(request: Request): string | null {
  const header = request.headers.get('cookie')
  if (!header) return null
  for (const part of header.split(';')) {
    const separator = part.indexOf('=')
    if (separator < 0) continue
    if (part.slice(0, separator).trim() !== SESSION_COOKIE) continue
    const value = part.slice(separator + 1).trim()
    return value ? decodeURIComponent(value) : null
  }
  return null
}

/** Authenticates the SSE route handler from the session cookie on the raw request. */
export async function getChatStreamAccess(request: Request, requestedThreadId: string | null): Promise<ChatStreamAccess> {
  const token = sessionTokenFromRequest(request)
  if (!token) throw new AppError('UNAUTHENTICATED', 'Sign in to open the chat.')
  const db = await getDb()
  const user = await db.one<{ id: string; role: 'student' | 'admin' }>(
    `SELECT u.id, u.role FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = $1 AND s.expires_at > now() AND u.email_verified_at IS NOT NULL`,
    [createHash('sha256').update(token).digest('hex')],
  )
  if (!user) throw new AppError('UNAUTHENTICATED', 'Sign in to open the chat.')
  return streamAccessForUser(user, requestedThreadId)
}

/** Pull-based fallback for the live stream: the same snapshot the SSE route sends on connect. */
export async function syncChatState(input: { threadId?: string }): Promise<ChatStreamSnapshot> {
  const user = await requireUser()
  const access = await streamAccessForUser(
    { id: user.id, role: user.role === 'admin' ? 'admin' : 'student' },
    input.threadId ?? null,
  )
  return loadChatStreamSnapshot(access)
}

export async function loadChatStreamSnapshot(access: ChatStreamAccess): Promise<ChatStreamSnapshot> {
  const db = await getDb()
  const thread = await loadFreshThread(db, access.threadId)
  const [messages, live] = await Promise.all([loadMessages(db, access.threadId), liveStateFromThread(db, thread)])
  return { role: access.role, threadId: access.threadId, messages, live }
}

function mapPendingSummary(row: PendingSummaryRow | null, viewerRole: ChatRole): ChatNotificationSummary {
  const count = Number(row?.pending_count ?? 0)
  if (!row || count <= 0) return { count: 0, threads: 0, latest: null }
  const createdAt = toIso(row.last_created_at)
  return {
    count,
    threads: Number(row.thread_count ?? 0),
    latest: createdAt
      ? {
          body: row.last_body ?? '',
          createdAt,
          fromName:
            viewerRole === 'student'
              ? tutorDisplayName(row.last_username, row.last_email)
              : displayName(row.last_username, row.last_email ?? ''),
        }
      : null,
  }
}

/**
 * The number behind the nav badge: peer messages still waiting for this user's reply. Reading the
 * chat does not clear it — replying does, on any device.
 */
export async function getChatNotificationSummary(): Promise<ChatNotificationSummary> {
  const user = await getCurrentUser()
  if (!user) return { count: 0, threads: 0, latest: null }
  const db = await getDb()
  if (user.role === 'student') {
    const row = await db.one<PendingSummaryRow>(STUDENT_PENDING_SQL, [user.id])
    return mapPendingSummary(row, 'student')
  }
  const row = await db.one<PendingSummaryRow>(TUTOR_PENDING_SQL, [user.id])
  return mapPendingSummary(row, 'tutor')
}

export async function readChatLiveState(access: ChatStreamAccess): Promise<ChatLiveState> {
  const db = await getDb()
  const thread = await loadFreshThread(db, access.threadId)
  return liveStateFromThread(db, thread)
}
