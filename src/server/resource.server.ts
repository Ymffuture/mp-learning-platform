import { randomUUID } from 'node:crypto'
import { SUBJECT_SLUGS, type SubjectSlug } from '@/lib/constants'
import { AppError } from '@/lib/errors'
import { paidSubjects, requireAccess } from './access.server'
import { requireAdmin, requireUser } from './auth.server'
import { getDb } from './db.server'
import { downloadAvatarObject, uploadAvatarObject } from './storage.server'

export type ResourceKind = 'question_paper' | 'notes' | 'solution'
export type Resource = { id: string; subject: SubjectSlug; grade: number; kind: ResourceKind; title: string; body: string; fileName: string | null; locked: boolean }
type Row = { id: string; subject: SubjectSlug; grade: number; kind: ResourceKind; title: string; body: string; file_path: string | null; file_name: string | null }

export async function listResources(): Promise<{ isTutor: boolean; resources: Resource[] }> {
  const user = await requireUser()
  const isTutor = user.role === 'admin'
  const db = await getDb()
  const rows = isTutor
    ? await db.query<Row>(`SELECT * FROM tutor_resources ORDER BY created_at DESC`)
    : await db.query<Row>(`SELECT * FROM tutor_resources WHERE grade = $1 ORDER BY created_at DESC`, [user.grade])
  const open = isTutor ? [] : await paidSubjects(db, user.id)
  return {
    isTutor,
    resources: rows.map((row) => {
      const locked = !isTutor && !open.includes(row.subject)
      // Locked content never leaves the server.
      return { id: row.id, subject: row.subject, grade: row.grade, kind: row.kind, title: row.title, body: locked ? '' : row.body, fileName: locked ? null : row.file_name, locked }
    }),
  }
}

export async function createResource(input: { subject: string; grade: number; kind: ResourceKind; title: string; body: string; file?: { name: string; base64: string } }) {
  await requireAdmin()
  if (!(SUBJECT_SLUGS as readonly string[]).includes(input.subject)) throw new AppError('UNKNOWN_SUBJECT', 'Choose a subject.')
  if (!input.body.trim() && !input.file) throw new AppError('EMPTY', 'Add some text or attach a PDF.')
  const id = randomUUID()
  let filePath: string | null = null
  if (input.file) {
    const payload = Buffer.from(input.file.base64, 'base64')
    if (payload.length > 3 * 1024 * 1024 || payload.subarray(0, 5).toString() !== '%PDF-') throw new AppError('BAD_FILE', 'Attach a PDF smaller than 3 MB.')
    filePath = `resources/${id}.pdf`
    await uploadAvatarObject(filePath, payload, 'application/pdf')
  }
  const db = await getDb()
  await db.query(
    `INSERT INTO tutor_resources (id, subject, grade, kind, title, body, file_path, file_name) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
    [id, input.subject, input.grade, input.kind, input.title, input.body, filePath, input.file?.name.replace(/[^\w. -]/g, '_') ?? null],
  )
  return { id }
}

export async function getResourceFile(id: string) {
  const user = await requireUser()
  const db = await getDb()
  const row = await db.one<Row>(`SELECT * FROM tutor_resources WHERE id = $1`, [id])
  if (!row?.file_path) return null
  if (user.role !== 'admin') {
    if (row.grade !== user.grade) return null
    await requireAccess(db, user.id, row.subject)
  }
  const content = await downloadAvatarObject(row.file_path)
  return content ? { content, name: row.file_name ?? 'resource.pdf' } : null
}
