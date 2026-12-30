import { randomUUID } from 'node:crypto'
import { AppError } from '@/lib/errors'
import { normaliseUsername, usernameSchema } from '@/lib/username'
import { getCurrentUser, requireUser, toSessionUser, type SessionUser, type SessionUserRow } from './auth.server'
import { getDb } from './db.server'
import { consumeRateLimit } from './email.server'
import {
  downloadAvatarObject,
  isObjectStorageConfigured,
  removeDocumentObject,
  uploadAvatarObject,
} from './storage.server'

export const MAX_AVATAR_BYTES = 2 * 1024 * 1024

const AVATAR_TYPES = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
} as const

type AvatarMime = keyof typeof AVATAR_TYPES

const AVATAR_MIME_BY_EXT: Record<string, string> = {
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
}

function detectAvatarMime(bytes: Buffer): AvatarMime | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return 'image/png'
  if (
    bytes.length >= 12 &&
    bytes.subarray(0, 4).toString('latin1') === 'RIFF' &&
    bytes.subarray(8, 12).toString('latin1') === 'WEBP'
  ) return 'image/webp'
  return null
}

async function loadSessionUser(userId: string): Promise<SessionUser> {
  const db = await getDb()
  const row = await db.one<SessionUserRow>(
    `SELECT id, email, username, role, grade, avatar_path, avatar_url FROM users WHERE id = $1`,
    [userId],
  )
  if (!row) throw new AppError('NOT_FOUND', 'Your account could not be found.')
  return toSessionUser(row)
}

export async function updateUsername(input: { username: string }): Promise<SessionUser> {
  const user = await requireUser()
  const db = await getDb()
  const parsed = usernameSchema.safeParse(input.username)
  if (!parsed.success) {
    throw new AppError('INVALID_USERNAME', parsed.error.issues[0]?.message ?? 'Enter a valid username.')
  }
  const username = normaliseUsername(parsed.data)
  if (username === user.username) return user

  const limit = await consumeRateLimit(db, `profile:${user.id}`, 20, 60 * 60 * 1000)
  if (!limit.allowed) {
    throw new AppError('RATE_LIMITED', 'Too many profile changes in a short time. Please wait and try again.')
  }

  const taken = await db.one<{ id: string }>(
    `SELECT id FROM users WHERE lower(username) = $1 AND id <> $2`,
    [username, user.id],
  )
  if (taken) throw new AppError('USERNAME_TAKEN', 'That username is already taken. Try another one.')

  try {
    await db.query(`UPDATE users SET username = $1, updated_at = now() WHERE id = $2`, [username, user.id])
  } catch (error) {
    const pgError = error as { code?: string; constraint?: string }
    if (pgError.code === '23505' && (pgError.constraint ?? '').includes('username')) {
      throw new AppError('USERNAME_TAKEN', 'That username is already taken. Try another one.')
    }
    throw error
  }
  return loadSessionUser(user.id)
}

export async function uploadAvatar(input: { mime: string; dataBase64: string }): Promise<SessionUser> {
  const user = await requireUser()
  const db = await getDb()
  if (!isObjectStorageConfigured()) {
    throw new AppError('STORAGE_NOT_CONFIGURED', 'Photo uploads are not available right now. Please contact admissions.')
  }

  const limit = await consumeRateLimit(db, `avatar:${user.id}`, 15, 60 * 60 * 1000)
  if (!limit.allowed) {
    throw new AppError('RATE_LIMITED', 'Too many photo uploads in a short time. Please wait and try again.')
  }

  if (
    typeof input.dataBase64 !== 'string' ||
    input.dataBase64.length === 0 ||
    input.dataBase64.length > Math.ceil(MAX_AVATAR_BYTES * 1.4)
  ) {
    throw new AppError('FILE_TOO_LARGE', 'That photo is too large. Choose a JPG, PNG or WebP under 2 MB.')
  }
  const cleaned = input.dataBase64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '')
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(cleaned)) {
    throw new AppError('INVALID_FILE', 'That photo could not be read. Choose a JPG, PNG or WebP and try again.')
  }
  const bytes = Buffer.from(cleaned, 'base64')
  if (bytes.length === 0) throw new AppError('INVALID_FILE', 'That photo is empty. Choose a JPG, PNG or WebP.')
  if (bytes.length > MAX_AVATAR_BYTES) {
    throw new AppError('FILE_TOO_LARGE', 'That photo is larger than 2 MB. Choose a smaller JPG, PNG or WebP.')
  }
  const actualMime = detectAvatarMime(bytes)
  if (!actualMime) {
    throw new AppError('UNSUPPORTED_FILE', 'Only JPG, PNG and WebP photos are accepted. Check that the file is not corrupted.')
  }
  if (
    input.mime &&
    input.mime !== actualMime &&
    !(input.mime === 'image/jpg' && actualMime === 'image/jpeg')
  ) {
    throw new AppError('UNSUPPORTED_FILE', 'The photo content does not match its type. Choose a genuine JPG, PNG or WebP.')
  }

  const path = `avatars/${user.id}/${randomUUID()}.${AVATAR_TYPES[actualMime]}`
  await uploadAvatarObject(path, bytes, actualMime)

  const previous = await db.one<{ avatar_path: string | null }>(
    `SELECT avatar_path FROM users WHERE id = $1`,
    [user.id],
  )
  try {
    await db.query(`UPDATE users SET avatar_path = $1, updated_at = now() WHERE id = $2`, [path, user.id])
  } catch (error) {
    await removeDocumentObject(path)
    throw error
  }
  if (previous?.avatar_path) await removeDocumentObject(previous.avatar_path)
  return loadSessionUser(user.id)
}

export async function removeAvatar(): Promise<SessionUser> {
  const user = await requireUser()
  const db = await getDb()
  const row = await db.one<{ avatar_path: string | null }>(
    `SELECT avatar_path FROM users WHERE id = $1`,
    [user.id],
  )
  if (row?.avatar_path) {
    await db.query(
      `UPDATE users SET avatar_path = NULL, avatar_url = NULL, updated_at = now() WHERE id = $1`,
      [user.id],
    )
    await removeDocumentObject(row.avatar_path)
  } else {
    await db.query(`UPDATE users SET avatar_url = NULL, updated_at = now() WHERE id = $1`, [user.id])
  }
  return loadSessionUser(user.id)
}

export async function getAvatarImage(userId: string): Promise<{ bytes: Buffer; mime: string }> {
  const viewer = await getCurrentUser()
  if (!viewer) throw new AppError('UNAUTHENTICATED', 'Sign in to view profile photos.')
  if (!isObjectStorageConfigured()) {
    throw new AppError('STORAGE_NOT_CONFIGURED', 'Photo storage is not configured.')
  }
  const db = await getDb()
  const row = await db.one<{ avatar_path: string | null }>(
    `SELECT avatar_path FROM users WHERE id = $1`,
    [userId],
  )
  if (!row?.avatar_path) throw new AppError('NOT_FOUND', 'Profile photo not found.')
  const bytes = await downloadAvatarObject(row.avatar_path)
  if (!bytes) throw new AppError('NOT_FOUND', 'Profile photo not found.')
  const ext = row.avatar_path.split('.').pop()?.toLowerCase() ?? ''
  return { bytes, mime: AVATAR_MIME_BY_EXT[ext] ?? 'application/octet-stream' }
}
