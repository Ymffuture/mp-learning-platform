import { createHash, randomBytes, randomUUID } from 'node:crypto'
import { verify } from '@node-rs/argon2'
import { deleteCookie, getCookie, setCookie } from '@tanstack/react-start/server'
import { avatarSourceFor, avatarSrc, type AvatarSource } from '@/lib/avatar'
import type { Grade } from '@/lib/constants'
import { AppError } from '@/lib/errors'
import type {
  forgotPasswordSchema,
  resendVerificationSchema,
  signInSchema,
  signUpSchema,
} from '@/lib/schemas'
import { normaliseUsername } from '@/lib/username'
import type { z } from 'zod'
import { getDb, type Db } from './db.server'
import {
  canReturnDevLinks,
  consumeRateLimit,
  getBaseUrl,
  getClientKey,
  isEmailConfigured,
  isProduction,
  sendEmail,
} from './email.server'
import { hashPassword } from './seed.server'

export const SESSION_COOKIE = 'mp_session'
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000
const VERIFY_TTL_MS = 24 * 60 * 60 * 1000
const RESET_TTL_MS = 30 * 60 * 1000

export type SessionUser = {
  id: string
  email: string
  username: string | null
  avatarUrl: string | null
  avatarSource: AvatarSource
  role: 'student' | 'admin'
  grade: Grade
}

export type SessionUserRow = {
  id: string
  email: string
  username: string | null
  role: 'student' | 'admin'
  grade: Grade
  avatar_path: string | null
  avatar_url: string | null
}

export const SESSION_USER_COLUMNS = 'id, email, username, role, grade, avatar_path, avatar_url'

export function toSessionUser(row: SessionUserRow): SessionUser {
  return {
    id: row.id,
    email: row.email,
    username: row.username ?? null,
    role: row.role,
    grade: row.grade,
    avatarUrl: avatarSrc({ id: row.id, avatarPath: row.avatar_path, avatarUrl: row.avatar_url }),
    avatarSource: avatarSourceFor({ avatarPath: row.avatar_path, avatarUrl: row.avatar_url }),
  }
}

export type UserRow = {
  id: string
  email: string
  username: string | null
  password_hash: string | null
  role: 'student' | 'admin'
  grade: Grade
  date_of_birth: string
  email_verified_at: string | null
  avatar_path: string | null
  avatar_url: string | null
}

let dummyHashPromise: Promise<string> | null = null

function dummyHash(): Promise<string> {
  if (!dummyHashPromise) dummyHashPromise = hashPassword('not-a-real-account-password-2026')
  return dummyHashPromise
}

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex')
}

function cookieOptions() {
  return {
    httpOnly: true,
    secure: true,
    sameSite: 'none' as const,
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  }
}

export async function issueSessionToken(db: Db, userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString()
  await db.query(
    `INSERT INTO sessions (id, user_id, expires_at) VALUES ($1, $2, $3)`,
    [sha256(token), userId, expiresAt],
  )
  await db.query(`DELETE FROM sessions WHERE user_id = $1 AND expires_at <= now()`, [userId])
  return token
}

export function sessionSetCookieHeader(token: string): string {
  const maxAge = Math.floor(SESSION_TTL_MS / 1000)
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=${maxAge}`
}

export async function createSession(db: Db, userId: string): Promise<void> {
  const token = await issueSessionToken(db, userId)
  setCookie(SESSION_COOKIE, token, cookieOptions())
}

export async function destroySession(): Promise<void> {
  const token = getCookie(SESSION_COOKIE)
  if (token) {
    const db = await getDb()
    await db.query(`DELETE FROM sessions WHERE id = $1`, [sha256(token)])
  }
  deleteCookie(SESSION_COOKIE, { path: '/', httpOnly: true, secure: true, sameSite: 'none' })
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const token = getCookie(SESSION_COOKIE)
  if (!token) return null
  const db = await getDb()
  const row = await db.one<SessionUserRow>(
    `SELECT u.id, u.email, u.username, u.role, u.grade, u.avatar_path, u.avatar_url
     FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.id = $1 AND s.expires_at > now() AND u.email_verified_at IS NOT NULL`,
    [sha256(token)],
  )
  return row ? toSessionUser(row) : null
}

export async function requireUser(): Promise<SessionUser> {
  const user = await getCurrentUser()
  if (!user) throw new AppError('UNAUTHENTICATED', 'Sign in to continue.')
  return user
}

export async function requireStudent(): Promise<SessionUser> {
  const user = await requireUser()
  if (user.role !== 'student') {
    throw new AppError('STUDENT_ONLY', 'This area is for student accounts.')
  }
  return user
}

export async function requireAdmin(): Promise<SessionUser> {
  const user = await requireUser()
  if (user.role !== 'admin') {
    throw new AppError('FORBIDDEN', 'You do not have access to the admin workspace.')
  }
  return user
}

async function issueToken(db: Db, userId: string, kind: 'verify_email' | 'reset_password', ttlMs: number): Promise<string> {
  const raw = randomBytes(32).toString('base64url')
  await db.query(
    `UPDATE auth_tokens SET used_at = now() WHERE user_id = $1 AND kind = $2 AND used_at IS NULL`,
    [userId, kind],
  )
  await db.query(
    `INSERT INTO auth_tokens (id, user_id, kind, token_hash, expires_at) VALUES ($1, $2, $3, $4, $5)`,
    [randomUUID(), userId, kind, sha256(raw), new Date(Date.now() + ttlMs).toISOString()],
  )
  return raw
}

async function consumeToken(
  db: Db,
  raw: string,
  kind: 'verify_email' | 'reset_password',
): Promise<{ userId: string }> {
  const row = await db.one<{ user_id: string }>(
    `UPDATE auth_tokens SET used_at = now()
     WHERE token_hash = $1 AND kind = $2 AND used_at IS NULL AND expires_at > now()
     RETURNING user_id`,
    [sha256(raw), kind],
  )
  if (!row) {
    throw new AppError('INVALID_TOKEN', 'This link is invalid or has expired. Request a new one and try again.')
  }
  return { userId: row.user_id }
}

async function assertNotLimited(db: Db, key: string, limit: number, windowMs: number, message: string): Promise<void> {
  const result = await consumeRateLimit(db, key, limit, windowMs)
  if (!result.allowed) {
    throw new AppError('RATE_LIMITED', `${message} Try again in ${Math.ceil(result.retryAfterSeconds / 60)} minutes.`)
  }
}

type SignUpInput = z.infer<typeof signUpSchema>
type SignInInput = z.infer<typeof signInSchema>
type ForgotInput = z.infer<typeof forgotPasswordSchema>
type ResendInput = z.infer<typeof resendVerificationSchema>

export async function signUp(input: SignUpInput): Promise<{ devVerifyUrl?: string }> {
  const db = await getDb()
  await assertNotLimited(db, getClientKey('signup'), 5, 60 * 60 * 1000, 'Too many sign-up attempts.')

  if (isProduction() && !isEmailConfigured()) {
    throw new AppError(
      'EMAIL_NOT_CONFIGURED',
      'Email delivery is not configured, so we cannot verify new accounts yet. Please contact admissions.',
    )
  }

  const email = input.email.toLowerCase()
  const username = normaliseUsername(input.username)
  const existing = await db.one<{ id: string }>('SELECT id FROM users WHERE email = $1', [email])
  if (existing) {
    throw new AppError('EMAIL_IN_USE', 'An account with this email already exists. Sign in or reset your password.')
  }
  const existingUsername = await db.one<{ id: string }>('SELECT id FROM users WHERE lower(username) = $1', [username])
  if (existingUsername) {
    throw new AppError('USERNAME_TAKEN', 'That username is already taken. Try another one.')
  }

  const userId = randomUUID()
  const passwordHash = await hashPassword(input.password)
  try {
    await db.query(
      `INSERT INTO users (id, email, username, password_hash, role, grade, date_of_birth)
       VALUES ($1, $2, $3, $4, 'student', $5, $6)`,
      [userId, email, username, passwordHash, input.grade, input.dateOfBirth],
    )
  } catch (error) {
    const pgError = error as { code?: string; constraint?: string }
    if (pgError.code === '23505') {
      if ((pgError.constraint ?? '').includes('username')) {
        throw new AppError('USERNAME_TAKEN', 'That username is already taken. Try another one.')
      }
      if ((pgError.constraint ?? '').includes('email')) {
        throw new AppError('EMAIL_IN_USE', 'An account with this email already exists. Sign in or reset your password.')
      }
    }
    throw error
  }

  const raw = await issueToken(db, userId, 'verify_email', VERIFY_TTL_MS)
  const verifyUrl = `${getBaseUrl()}/account/verify-email?token=${encodeURIComponent(raw)}`
  const status = await sendEmail({
    db,
    userId,
    to: email,
    kind: 'verify_email',
    subject: 'Confirm your MP Academy email',
    text: `Welcome to MP Academy. Verify your email within 24 hours: ${verifyUrl}\n\nIf you did not create this account, you can ignore this message.`,
    html: `<p>Welcome to MP Academy.</p><p>Confirm your email address to activate your account. This link expires in 24 hours.</p><p><a href="${verifyUrl}">Verify my email</a></p><p>If you did not create this account, you can ignore this message.</p>`,
  })
  if (status !== 'sent' && !canReturnDevLinks()) {
    throw new AppError('EMAIL_FAILED', 'We could not send your verification email. Please try again shortly.')
  }
  return { devVerifyUrl: canReturnDevLinks() ? verifyUrl : undefined }
}

export async function resendVerification(input: ResendInput): Promise<{ devVerifyUrl?: string }> {
  const db = await getDb()
  const email = input.email.toLowerCase()
  await assertNotLimited(db, getClientKey('resend'), 5, 60 * 60 * 1000, 'Too many link requests.')
  await assertNotLimited(db, `resend:${email}`, 3, 60 * 60 * 1000, 'Too many link requests for this email.')

  const user = await db.one<UserRow>('SELECT * FROM users WHERE email = $1', [email])
  if (!user || user.email_verified_at) return {}

  if (isProduction() && !isEmailConfigured()) {
    throw new AppError('EMAIL_NOT_CONFIGURED', 'Email delivery is not configured yet. Please contact admissions.')
  }

  const raw = await issueToken(db, user.id, 'verify_email', VERIFY_TTL_MS)
  const verifyUrl = `${getBaseUrl()}/account/verify-email?token=${encodeURIComponent(raw)}`
  await sendEmail({
    db,
    userId: user.id,
    to: email,
    kind: 'verify_email',
    subject: 'Your new MP Academy verification link',
    text: `Here is your new verification link. It expires in 24 hours: ${verifyUrl}`,
    html: `<p>Here is your new verification link. It expires in 24 hours.</p><p><a href="${verifyUrl}">Verify my email</a></p>`,
  })
  return { devVerifyUrl: canReturnDevLinks() ? verifyUrl : undefined }
}

export async function verifyEmail(rawToken: string): Promise<SessionUser> {
  const db = await getDb()
  const { userId } = await consumeToken(db, rawToken, 'verify_email')
  const updated = await db.one<SessionUserRow>(
    `UPDATE users SET email_verified_at = now(), updated_at = now()
     WHERE id = $1 RETURNING ${SESSION_USER_COLUMNS}`,
    [userId],
  )
  if (!updated) throw new AppError('INVALID_TOKEN', 'This verification link is no longer valid.')
  await createSession(db, userId)
  return toSessionUser(updated)
}

export async function signIn(input: SignInInput): Promise<SessionUser> {
  const db = await getDb()
  const email = input.email.toLowerCase()
  await assertNotLimited(
    db,
    `${getClientKey('signin')}:${email}`,
    10,
    15 * 60 * 1000,
    'Too many sign-in attempts.',
  )

  const user = await db.one<UserRow>('SELECT * FROM users WHERE email = $1', [email])
  const hashToCheck = user?.password_hash ?? (await dummyHash())
  let valid = false
  try {
    valid = await verify(hashToCheck, input.password)
  } catch {
    valid = false
  }
  if (!user || !valid) {
    throw new AppError('INVALID_CREDENTIALS', 'Email or password is incorrect.')
  }
  if (!user.email_verified_at) {
    throw new AppError('EMAIL_NOT_VERIFIED', 'Verify your email before signing in. You can request a new link below.')
  }

  await createSession(db, user.id)
  return toSessionUser(user)
}

export async function forgotPassword(input: ForgotInput): Promise<{ devResetUrl?: string }> {
  const db = await getDb()
  const email = input.email.toLowerCase()
  await assertNotLimited(db, getClientKey('forgot'), 8, 60 * 60 * 1000, 'Too many reset requests.')
  await assertNotLimited(db, `forgot:${email}`, 3, 60 * 60 * 1000, 'Too many reset requests for this email.')

  const user = await db.one<UserRow>('SELECT * FROM users WHERE email = $1', [email])
  if (!user || !user.email_verified_at) return {}

  const raw = await issueToken(db, user.id, 'reset_password', RESET_TTL_MS)
  const resetUrl = `${getBaseUrl()}/account/reset-password?token=${encodeURIComponent(raw)}`
  await sendEmail({
    db,
    userId: user.id,
    to: email,
    kind: 'reset_password',
    subject: 'Reset your MP Academy password',
    text: `Use this single-use link within 30 minutes to reset your password: ${resetUrl}\n\nIf you did not ask for this, ignore this email; your password stays the same.`,
    html: `<p>Use the single-use link below within 30 minutes to reset your password.</p><p><a href="${resetUrl}">Reset my password</a></p><p>If you did not ask for this, ignore this email; your password stays the same.</p>`,
  })
  return { devResetUrl: canReturnDevLinks() ? resetUrl : undefined }
}

export async function resetPassword(rawToken: string, newPassword: string): Promise<void> {
  const db = await getDb()
  const { userId } = await consumeToken(db, rawToken, 'reset_password')
  const passwordHash = await hashPassword(newPassword)
  await db.query(`UPDATE users SET password_hash = $1, updated_at = now() WHERE id = $2`, [passwordHash, userId])
  await db.query(`DELETE FROM sessions WHERE user_id = $1`, [userId])
  await db.query(
    `UPDATE auth_tokens SET used_at = now() WHERE user_id = $1 AND kind = 'reset_password' AND used_at IS NULL`,
    [userId],
  )
}
