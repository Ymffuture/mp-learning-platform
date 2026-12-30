import { randomUUID } from 'node:crypto'
import { ASSESSMENT_RULES } from '@/lib/constants'
import { AppError } from '@/lib/errors'
import { getCurrentUser, requireStudent } from './auth.server'
import { decryptBuffer, encryptBuffer } from './crypto.server'
import { getDb, type Db } from './db.server'
import { consumeRateLimit } from './email.server'
import {
  downloadDocumentObject,
  isObjectStorageConfigured,
  removeDocumentObject,
  uploadDocumentObject,
} from './storage.server'

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024
export type UploadKind = 'id' | 'results' | 'consent'
export const UPLOAD_KINDS: UploadKind[] = ['id', 'results', 'consent']

export type UploadMeta = {
  id: string
  kind: UploadKind
  originalName: string
  mime: string
  sizeBytes: number
  createdAt: string
}

type UploadRow = {
  id: string
  user_id: string
  application_id: string | null
  kind: UploadKind
  original_name: string
  mime: string
  size_bytes: number
  content_encrypted: string | null
  storage_path: string | null
  created_at: string | Date
}

function toIso(value: string | Date): string {
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

function metaFromRow(row: UploadRow): UploadMeta {
  return {
    id: row.id,
    kind: row.kind,
    originalName: row.original_name,
    mime: row.mime,
    sizeBytes: row.size_bytes,
    createdAt: toIso(row.created_at),
  }
}

function detectMime(bytes: Buffer): 'application/pdf' | 'image/jpeg' | 'image/png' | null {
  if (bytes.length >= 5 && bytes.subarray(0, 5).toString('latin1') === '%PDF-') return 'application/pdf'
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg'
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47 &&
    bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a
  ) return 'image/png'
  return null
}

export function sanitiseFilename(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? 'document'
  const cleaned = base.replace(/[^A-Za-z0-9._ -]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 160)
  return cleaned || 'document'
}

async function passedSubjectsFor(db: Db, userId: string): Promise<string[]> {
  const rows = await db.query<{ subject: string }>(
    `SELECT DISTINCT subject FROM attempts
     WHERE user_id = $1 AND kind = 'entrance' AND status = 'submitted' AND score >= $2`,
    [userId, ASSESSMENT_RULES.passScore],
  )
  return rows.map((row) => row.subject)
}

export async function uploadDocument(input: {
  kind: UploadKind
  originalName: string
  mime: string
  dataBase64: string
}): Promise<UploadMeta> {
  const user = await requireStudent()
  const db = await getDb()

  if (!UPLOAD_KINDS.includes(input.kind)) throw new AppError('INVALID_KIND', 'Choose a valid document type.')
  const eligibility = await passedSubjectsFor(db, user.id)
  if (eligibility.length < 1) {
    throw new AppError('REGISTRATION_LOCKED', 'Uploads unlock once you have passed an entrance paper for the subject you want to study.')
  }
  const existing = await db.one<{ status: string }>(`SELECT status FROM applications WHERE user_id = $1`, [user.id])
  if (existing && existing.status !== 'draft') {
    throw new AppError('APPLICATION_LOCKED', 'Your application has already been submitted and can no longer be changed.')
  }

  const limit = await consumeRateLimit(db, `upload:${user.id}`, 24, 60 * 60 * 1000)
  if (!limit.allowed) throw new AppError('RATE_LIMITED', 'Too many uploads in a short time. Please wait and try again.')

  if (typeof input.dataBase64 !== 'string' || input.dataBase64.length === 0 || input.dataBase64.length > Math.ceil(MAX_UPLOAD_BYTES * 1.4)) {
    throw new AppError('FILE_TOO_LARGE', 'That file is too large. Upload a PDF, JPG or PNG no larger than 5 MB.')
  }
  const cleanedBase64 = input.dataBase64.replace(/^data:[^;]+;base64,/, '').replace(/\s+/g, '')
  if (!/^[A-Za-z0-9+/]+={0,2}$/.test(cleanedBase64)) {
    throw new AppError('INVALID_FILE', 'That file could not be read. Choose a PDF, JPG or PNG and try again.')
  }
  const bytes = Buffer.from(cleanedBase64, 'base64')
  if (bytes.length === 0) throw new AppError('INVALID_FILE', 'That file is empty.')
  if (bytes.length > MAX_UPLOAD_BYTES) {
    throw new AppError('FILE_TOO_LARGE', 'That file is larger than 5 MB. Choose a smaller PDF, JPG or PNG.')
  }

  const actualMime = detectMime(bytes)
  if (!actualMime) {
    throw new AppError('UNSUPPORTED_FILE', 'Only PDF, JPG and PNG documents are accepted. Check that the file is not corrupted.')
  }
  if (input.mime && input.mime !== actualMime && !(input.mime === 'image/jpg' && actualMime === 'image/jpeg')) {
    throw new AppError('UNSUPPORTED_FILE', 'The file content does not match its type. Upload a genuine PDF, JPG or PNG.')
  }

  const id = randomUUID()
  const originalName = sanitiseFilename(input.originalName)
  // Ciphertext goes to Supabase Storage; the uploads row keeps only metadata so documents stay out of the database.
  const encrypted = encryptBuffer(bytes)
  const storagePath = isObjectStorageConfigured() ? `${user.id}/${id}.bin` : null
  if (storagePath) await uploadDocumentObject(storagePath, Buffer.from(encrypted, 'utf8'))
  try {
    await db.query(
      `INSERT INTO uploads (id, user_id, kind, original_name, mime, size_bytes, content_encrypted, storage_path)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
      [id, user.id, input.kind, originalName, actualMime, bytes.length, storagePath ? null : encrypted, storagePath],
    )
  } catch (error) {
    if (storagePath) await removeDocumentObject(storagePath)
    throw error
  }
  const row = await db.one<UploadRow>(`SELECT * FROM uploads WHERE id = $1`, [id])
  if (!row) throw new AppError('UPLOAD_FAILED', 'The upload could not be saved. Please try again.')
  return metaFromRow(row)
}

export async function deleteUpload(input: { id: string }): Promise<void> {
  const user = await requireStudent()
  const db = await getDb()
  const row = await db.one<UploadRow>(`SELECT * FROM uploads WHERE id = $1 AND user_id = $2`, [input.id, user.id])
  if (!row) throw new AppError('NOT_FOUND', 'That document could not be found.')
  if (row.application_id) {
    throw new AppError('APPLICATION_LOCKED', 'Documents attached to a submitted application cannot be removed.')
  }
  const deleted = await db.one<{ id: string }>(
    `DELETE FROM uploads WHERE id = $1 AND user_id = $2 AND application_id IS NULL RETURNING id`,
    [row.id, user.id],
  )
  if (deleted && row.storage_path) await removeDocumentObject(row.storage_path)
}

export async function listDraftUploads(userId: string): Promise<UploadMeta[]> {
  const db = await getDb()
  const rows = await db.query<UploadRow>(
    `SELECT * FROM uploads WHERE user_id = $1 AND application_id IS NULL ORDER BY created_at`,
    [userId],
  )
  return rows.map(metaFromRow)
}

export async function getDocumentForUser(id: string): Promise<{ filename: string; mime: string; bytes: Buffer }> {
  const user = await getCurrentUser()
  if (!user) throw new AppError('UNAUTHENTICATED', 'Sign in to open this document.')
  const db = await getDb()
  const row = await db.one<UploadRow>(`SELECT * FROM uploads WHERE id = $1`, [id])
  if (!row) throw new AppError('NOT_FOUND', 'That document could not be found.')

  const isOwner = row.user_id === user.id
  if (!isOwner) {
    if (user.role !== 'admin') throw new AppError('FORBIDDEN', 'You do not have access to that document.')
    if (!row.application_id) throw new AppError('FORBIDDEN', 'This document has not been submitted as part of an application.')
    const application = await db.one<{ status: string }>(
      `SELECT status FROM applications WHERE id = $1 AND user_id = $2`,
      [row.application_id, row.user_id],
    )
    if (!application || application.status === 'draft') {
      throw new AppError('FORBIDDEN', 'This document has not been submitted as part of an application.')
    }
  }

  let payload: string
  if (row.storage_path) {
    const stored = await downloadDocumentObject(row.storage_path)
    if (!stored) throw new AppError('NOT_FOUND', 'That document could not be found.')
    payload = stored.toString('utf8')
  } else if (row.content_encrypted) {
    payload = row.content_encrypted
  } else {
    throw new AppError('NOT_FOUND', 'That document could not be found.')
  }

  return {
    filename: sanitiseFilename(row.original_name),
    mime: row.mime,
    bytes: decryptBuffer(payload),
  }
}
