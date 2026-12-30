import { randomUUID } from 'node:crypto'
import { ASSESSMENT_RULES, STATUS_LABELS, type ApplicationStatus, type Grade, type SubjectSlug } from '@/lib/constants'
import {
  canSubmitApplication,
  canTransitionApplicationStatus,
  priceForSubjects,
  validateSaId,
} from '@/lib/domain'
import { AppError } from '@/lib/errors'
import { applicationDataSchema, type ApplicationData } from '@/lib/schemas'
import { buildWeeklyTimetable, timetableSummaryLines, type WeeklyTimetable } from '@/lib/timetable'
import { requireAdmin, requireStudent } from './auth.server'
import { decryptString, encryptString } from './crypto.server'
import { getDb, type Db } from './db.server'
import { sendEmail } from './email.server'
import { listDraftUploads, type UploadKind, type UploadMeta } from './uploads.server'

type ApplicationRow = {
  id: string
  user_id: string
  status: 'draft' | 'submitted' | 'under_review' | 'accepted' | 'declined'
  encrypted_data: string | null
  documents: unknown
  status_history: unknown
  submitted_at: string | Date | null
  created_at: string | Date
  updated_at: string | Date
}

type PaymentRow = {
  id: string
  application_id: string
  amount_cents: number
  currency: string
  status: 'pending' | 'paid' | 'failed' | 'cancelled'
  provider: string | null
  manual_method: string | null
  payment_reference: string | null
  payer_note: string | null
  review_note: string | null
  reviewed_by: string | null
  reviewed_at: string | Date | null
  reviewer_email?: string | null
  paid_at: string | Date | null
  created_at: string | Date
}

type HistoryEntry = { status: ApplicationStatus; at: string; note: string }

function toIso(value: string | Date | null): string | null {
  if (!value) return null
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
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

function maskIdNumber(value: string): string {
  const trimmed = value.trim()
  if (trimmed.length <= 4) return '••••'
  return `${'•'.repeat(Math.min(9, trimmed.length - 4))}${trimmed.slice(-4)}`
}

async function passedSubjectsFor(db: Db, userId: string): Promise<SubjectSlug[]> {
  const rows = await db.query<{ subject: SubjectSlug }>(
    `SELECT DISTINCT subject FROM attempts
     WHERE user_id = $1 AND kind = 'entrance' AND status = 'submitted' AND score >= $2`,
    [userId, ASSESSMENT_RULES.passScore],
  )
  return rows.map((row) => row.subject)
}

export type DraftValue = string | number | boolean | string[] | null
export type DraftData = Record<string, DraftValue>

export type RegistrationState = {
  eligible: boolean
  passedSubjects: SubjectSlug[]
  grade: Grade
  userEmail: string
  status: ApplicationRow['status'] | 'none'
  draftData: DraftData | null
  uploads: UploadMeta[]
}

export async function getRegistrationState(): Promise<RegistrationState> {
  const user = await requireStudent()
  const db = await getDb()
  const passedSubjects = await passedSubjectsFor(db, user.id)
  const base: RegistrationState = {
    eligible: passedSubjects.length >= 1,
    passedSubjects,
    grade: user.grade,
    userEmail: user.email,
    status: 'none',
    draftData: null,
    uploads: [],
  }
  if (!base.eligible) return base

  const application = await db.one<ApplicationRow>(`SELECT * FROM applications WHERE user_id = $1`, [user.id])
  const uploads = await listDraftUploads(user.id)
  if (!application) return { ...base, uploads }

  let draftData: DraftData | null = null
  if (application.status === 'draft' && application.encrypted_data) {
    try {
      const parsed = JSON.parse(decryptString(application.encrypted_data)) as Record<string, unknown>
      const cleaned: DraftData = {}
      for (const [key, value] of Object.entries(parsed)) {
        if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean' || value === null) {
          cleaned[key] = value
        } else if (Array.isArray(value) && value.every((item) => typeof item === 'string')) {
          cleaned[key] = value as string[]
        }
      }
      draftData = cleaned
    } catch (error) {
      console.error('[registration] Could not decrypt draft:', error)
    }
  }
  return { ...base, status: application.status, draftData, uploads }
}

export async function saveApplicationDraft(input: { data: Record<string, unknown> }): Promise<{ savedAt: string }> {
  const user = await requireStudent()
  const db = await getDb()
  const passedSubjects = await passedSubjectsFor(db, user.id)
  if (passedSubjects.length < 1) {
    throw new AppError('REGISTRATION_LOCKED', 'Registration unlocks after you pass an entrance paper for the subject you want to study.')
  }
  let serialised: string
  try {
    serialised = JSON.stringify(input.data)
  } catch {
    throw new AppError('INVALID_DRAFT', 'Your draft could not be saved because it contains unsupported data.')
  }
  if (serialised.length > 200_000) {
    throw new AppError('DRAFT_TOO_LARGE', 'Your draft is too large to save. Remove some detail and try again.')
  }
  const encrypted = encryptString(serialised)
  const existing = await db.one<ApplicationRow>(`SELECT * FROM applications WHERE user_id = $1`, [user.id])
  if (existing && existing.status !== 'draft') {
    throw new AppError('APPLICATION_LOCKED', 'Your application has already been submitted and can no longer be edited.')
  }
  if (existing) {
    const updated = await db.one<{ id: string }>(
      `UPDATE applications SET encrypted_data = $1, updated_at = now() WHERE id = $2 AND status = 'draft' RETURNING id`,
      [encrypted, existing.id],
    )
    if (!updated) throw new AppError('APPLICATION_LOCKED', 'Your application has already been submitted.')
  } else {
    await db.query(
      `INSERT INTO applications (id, user_id, status, encrypted_data) VALUES ($1, $2, 'draft', $3)`,
      [randomUUID(), user.id, encrypted],
    )
  }
  return { savedAt: new Date().toISOString() }
}

async function loadOwnedUploads(db: Db, userId: string, ids: string[]): Promise<Array<UploadMeta & { row: { id: string } }>> {
  const unique = [...new Set(ids)]
  if (!unique.length) return []
  const placeholders = unique.map((_, index) => `$${index + 2}`).join(', ')
  const rows = await db.query<{
    id: string; kind: UploadKind; original_name: string; mime: string; size_bytes: number; created_at: string | Date
  }>(
    `SELECT id, kind, original_name, mime, size_bytes, created_at FROM uploads
     WHERE user_id = $1 AND id IN (${placeholders})`,
    [userId, ...unique],
  )
  return rows.map((row) => ({
    id: row.id,
    kind: row.kind,
    originalName: row.original_name,
    mime: row.mime,
    sizeBytes: row.size_bytes,
    createdAt: toIso(row.created_at)!,
    row: { id: row.id },
  }))
}

export async function submitApplication(input: ApplicationData): Promise<{ applicationId: string; reference: string }> {
  const user = await requireStudent()
  const db = await getDb()
  const parsed = applicationDataSchema.safeParse(input)
  if (!parsed.success) {
    throw new AppError('INVALID_APPLICATION', parsed.error.issues[0]?.message ?? 'Please check your application details.')
  }
  const data = parsed.data
  if (data.idType === 'sa_id' && !validateSaId(data.idNumber)) {
    throw new AppError('INVALID_ID', 'The South African ID number does not pass the checksum test. Check the digits and try again.')
  }
  if (data.idType === 'passport' && !/^[A-Za-z0-9]{6,20}$/.test(data.idNumber)) {
    throw new AppError('INVALID_ID', 'Enter a valid passport number (6–20 letters and numbers).')
  }

  const passedSubjects = await passedSubjectsFor(db, user.id)
  if (passedSubjects.length < 1) {
    throw new AppError('REGISTRATION_LOCKED', 'Registration unlocks after you pass an entrance paper for the subject you want to study.')
  }
  if (!data.subjectsChosen.every((subject) => passedSubjects.includes(subject))) {
    throw new AppError('SUBJECT_NOT_PASSED', 'You can only enrol for subjects in which you have passed the entrance paper.')
  }

  const existing = await db.one<ApplicationRow>(`SELECT * FROM applications WHERE user_id = $1`, [user.id])
  const gate = canSubmitApplication({
    passedSubjects,
    hasExistingSubmittedApplication: Boolean(existing && existing.status !== 'draft'),
  })
  if (!gate.allowed) throw new AppError('APPLICATION_LOCKED', gate.message)

  const uploads = await loadOwnedUploads(db, user.id, data.documentIds)
  if (uploads.length !== new Set(data.documentIds).size) {
    throw new AppError('DOCUMENT_MISSING', 'One of your uploaded documents is missing. Upload it again before submitting.')
  }
  const kinds = new Set(uploads.map((upload) => upload.kind))
  if (!kinds.has('id') || !kinds.has('results') || !kinds.has('consent')) {
    throw new AppError(
      'DOCUMENT_REQUIRED',
      'Upload all three supporting documents before submitting: proof of identity, latest results and the consent form.',
    )
  }

  const now = new Date().toISOString()
  const applicationId = existing?.id ?? randomUUID()
  const history: HistoryEntry[] = [{ status: 'submitted', at: now, note: 'Application submitted. Payment and documents are now pending review.' }]
  const documentMeta = uploads.map(({ row: _row, ...meta }) => meta)
  const encrypted = encryptString(JSON.stringify(data))

  if (existing) {
    const updated = await db.one<{ id: string }>(
      `UPDATE applications
       SET status = 'submitted', encrypted_data = $1, documents = $2::jsonb, status_history = $3::jsonb,
           submitted_at = $4, updated_at = $4
       WHERE id = $5 AND user_id = $6 AND status = 'draft'
       RETURNING id`,
      [encrypted, JSON.stringify(documentMeta), JSON.stringify(history), now, applicationId, user.id],
    )
    if (!updated) throw new AppError('APPLICATION_LOCKED', 'Your application has already been submitted.')
  } else {
    await db.query(
      `INSERT INTO applications (id, user_id, status, encrypted_data, documents, status_history, submitted_at)
       VALUES ($1, $2, 'submitted', $3, $4::jsonb, $5::jsonb, $6)`,
      [applicationId, user.id, encrypted, JSON.stringify(documentMeta), JSON.stringify(history), now],
    )
  }

  const idPlaceholders = uploads.map((_, index) => `$${index + 3}`).join(', ')
  await db.query(
    `UPDATE uploads SET application_id = $1 WHERE user_id = $2 AND id IN (${idPlaceholders})`,
    [applicationId, user.id, ...uploads.map((upload) => upload.id)],
  )

  const timetable = buildWeeklyTimetable(data.subjectsChosen, data.currentGrade)
  const timetableText = timetableSummaryLines(timetable).join('\n')
  const timetableHtml = timetable.sessions
    .map(
      (session) =>
        `<li><strong>${session.day} ${session.startTime}–${session.endTime}</strong> (${session.durationMinutes} minutes) — ${session.subjectLabel}: ${session.focus}</li>`,
    )
    .join('')

  await sendEmail({
    db,
    userId: user.id,
    to: data.email,
    kind: 'application_submitted',
    subject: 'Your MP Academy application has been submitted — your weekly timetable is inside',
    text: `We received your application for ${data.subjectsChosen.map((s) => s.replace('-', ' ')).join(' and ')}. Reference: MPA-${applicationId.slice(0, 8).toUpperCase()}.\n\nYour weekly timetable — three sessions a week, 1 to 1.5 hours each (South African time):\n${timetableText}\n\nYour application will be reviewed once your payment has been verified. Track progress under Application Status.`,
    html: `<p>We received your application for <strong>${data.subjectsChosen.map((s) => s.replace('-', ' ')).join(' and ')}</strong>.</p><p>Reference: <strong>MPA-${applicationId.slice(0, 8).toUpperCase()}</strong></p><p><strong>Your weekly timetable</strong> — three sessions a week, 1 to 1.5 hours each (South African time):</p><ul>${timetableHtml}</ul><p>Your application will be reviewed once your payment has been verified. You can track progress under Application Status.</p>`,
  }).catch((error) => console.error('[application] Confirmation email failed:', error))

  return { applicationId, reference: `MPA-${applicationId.slice(0, 8).toUpperCase()}` }
}

export type ApplicationTracking = {
  state: 'none' | 'draft' | 'submitted' | 'under_review' | 'accepted' | 'declined'
  applicationId?: string
  reference?: string
  submittedAt?: string | null
  updatedAt?: string | null
  applicant?: {
    firstName: string
    lastName: string
    email: string
    phone: string
    grade: number
    schoolName: string
    idType: string
    idNumberMasked: string
    dateOfBirth: string
    province: string
  }
  subjectsChosen?: SubjectSlug[]
  timetable?: WeeklyTimetable
  academicYear?: number
  amountDueCents?: number
  payment?: { status: string; amountCents: number; paidAt: string | null; createdAt: string | null } | null
  documents?: UploadMeta[]
  history?: HistoryEntry[]
}

export async function getApplicationStatus(): Promise<ApplicationTracking> {
  const user = await requireStudent()
  const db = await getDb()
  const application = await db.one<ApplicationRow>(`SELECT * FROM applications WHERE user_id = $1`, [user.id])
  if (!application) return { state: 'none' }
  if (application.status === 'draft') return { state: 'draft' }

  let data: ApplicationData | null = null
  try {
    const parsed = applicationDataSchema.safeParse(JSON.parse(decryptString(application.encrypted_data ?? '')))
    if (parsed.success) data = parsed.data
  } catch (error) {
    console.error('[application] Could not decrypt application for status:', error)
  }

  const payment = await db.one<PaymentRow>(
    `SELECT * FROM payments WHERE application_id = $1 AND kind = 'programme' ORDER BY created_at DESC LIMIT 1`,
    [application.id],
  )
  const amountDueCents = data ? priceForSubjects(data.subjectsChosen) * 100 : undefined
  const history = parseJson<HistoryEntry[]>(application.status_history, [])
  const documents = parseJson<UploadMeta[]>(application.documents, [])

  return {
    state: application.status,
    applicationId: application.id,
    reference: `MPA-${application.id.slice(0, 8).toUpperCase()}`,
    submittedAt: toIso(application.submitted_at),
    updatedAt: toIso(application.updated_at),
    applicant: data
      ? {
          firstName: data.firstName,
          lastName: data.lastName,
          email: data.email,
          phone: data.phone,
          grade: data.currentGrade,
          schoolName: data.schoolName,
          idType: data.idType,
          idNumberMasked: maskIdNumber(data.idNumber),
          dateOfBirth: data.dateOfBirth,
          province: data.province,
        }
      : undefined,
    subjectsChosen: data?.subjectsChosen,
    timetable: data ? buildWeeklyTimetable(data.subjectsChosen, data.currentGrade) : undefined,
    academicYear: data?.academicYear,
    amountDueCents,
    payment: payment
      ? {
          status: payment.status,
          amountCents: payment.amount_cents,
          paidAt: toIso(payment.paid_at),
          createdAt: toIso(payment.created_at),
        }
      : null,
    documents,
    history: [...history].sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime()),
  }
}

export type AdminApplication = {
  id: string
  reference: string
  status: ApplicationRow['status']
  submittedAt: string | null
  updatedAt: string | null
  history: HistoryEntry[]
  applicantEmail: string
  userGrade: number
  data: ApplicationData | null
  documents: UploadMeta[]
  payment: PaymentRow | null
  amountDueCents: number | null
}

export async function adminListApplications(): Promise<{ applications: AdminApplication[] }> {
  await requireAdmin()
  const db = await getDb()
  const rows = await db.query<ApplicationRow & { applicant_email: string; user_grade: number }>(
    `SELECT a.*, u.email AS applicant_email, u.grade AS user_grade
     FROM applications a JOIN users u ON u.id = a.user_id
     WHERE a.status <> 'draft'
     ORDER BY a.submitted_at DESC NULLS LAST, a.created_at DESC`,
  )
  const applications: AdminApplication[] = []
  for (const row of rows) {
    let data: ApplicationData | null = null
    try {
      const parsed = applicationDataSchema.safeParse(JSON.parse(decryptString(row.encrypted_data ?? '')))
      if (parsed.success) data = parsed.data
    } catch (error) {
      console.error('[admin] Could not decrypt application', row.id, error)
    }
    const payment = await db.one<PaymentRow>(
      `SELECT p.*, r.email AS reviewer_email
       FROM payments p LEFT JOIN users r ON r.id = p.reviewed_by
       WHERE p.application_id = $1 AND p.kind = 'programme' ORDER BY p.created_at DESC LIMIT 1`,
      [row.id],
    )
    applications.push({
      id: row.id,
      reference: `MPA-${row.id.slice(0, 8).toUpperCase()}`,
      status: row.status,
      submittedAt: toIso(row.submitted_at),
      updatedAt: toIso(row.updated_at),
      history: parseJson<HistoryEntry[]>(row.status_history, []),
      applicantEmail: row.applicant_email,
      userGrade: row.user_grade,
      data,
      documents: parseJson<UploadMeta[]>(row.documents, []),
      payment,
      amountDueCents: data ? priceForSubjects(data.subjectsChosen) * 100 : null,
    })
  }
  return { applications }
}

const STATUS_EMAIL_COPY: Record<'under_review' | 'accepted' | 'declined', { subject: string; message: string }> = {
  under_review: {
    subject: 'Your MP Academy application is under review',
    message: 'Your payment has been verified and your application is now under review by our admissions team. We will let you know as soon as a decision is made.',
  },
  accepted: {
    subject: 'Congratulations — your MP Academy application has been accepted',
    message: 'We are pleased to offer you a place on your chosen MP Academy programme. Sign in to your dashboard to see your application status. Our admissions team will contact you about next steps.',
  },
  declined: {
    subject: 'Update on your MP Academy application',
    message: 'Thank you for taking the time to apply. After careful review, we are unable to offer you a place on this programme at this time. You can contact our admissions team for feedback.',
  },
}

export async function adminUpdateApplicationStatus(input: {
  applicationId: string
  status: 'under_review' | 'accepted' | 'declined'
  note: string
}): Promise<{ status: ApplicationStatus }> {
  const admin = await requireAdmin()
  const db = await getDb()
  const application = await db.one<ApplicationRow & { email: string }>(
    `SELECT a.*, u.email FROM applications a JOIN users u ON u.id = a.user_id WHERE a.id = $1`,
    [input.applicationId],
  )
  if (!application) throw new AppError('NOT_FOUND', 'That application could not be found.')
  if (application.status === 'draft') throw new AppError('INVALID_STATE', 'Draft applications cannot be reviewed.')

  const paid = await db.one<{ id: string }>(
    `SELECT id FROM payments WHERE application_id = $1 AND kind = 'programme' AND status = 'paid' LIMIT 1`,
    [application.id],
  )
  const transition = canTransitionApplicationStatus(application.status, input.status, Boolean(paid))
  if (!transition.allowed) throw new AppError('INVALID_TRANSITION', transition.message)

  const note = input.note.trim().slice(0, 600)
  const at = new Date().toISOString()
  const history = parseJson<HistoryEntry[]>(application.status_history, [])
  const entry: HistoryEntry = {
    status: input.status,
    at,
    note: note || STATUS_LABELS[input.status],
  }
  history.push(entry)

  await db.query(
    `UPDATE applications SET status = $1, status_history = $2::jsonb, updated_at = $3 WHERE id = $4`,
    [input.status, JSON.stringify(history), at, application.id],
  )

  const accountEmail = await db.one<{ email: string }>(`SELECT email FROM users WHERE id = $1`, [application.user_id])
  const recipient = accountEmail?.email ?? application.email
  const copy = STATUS_EMAIL_COPY[input.status]
  await sendEmail({
    db,
    userId: application.user_id,
    to: recipient,
    kind: `application_${input.status}`,
    subject: copy.subject,
    text: `${copy.message}${note ? `\n\nMessage from admissions: ${note}` : ''}\n\nReference: MPA-${application.id.slice(0, 8).toUpperCase()}`,
    html: `<p>${copy.message}</p>${note ? `<p><strong>Message from admissions:</strong> ${note}</p>` : ''}<p>Reference: MPA-${application.id.slice(0, 8).toUpperCase()}</p>`,
  }).catch((error) => console.error('[admin] Status email failed:', error))

  console.info(`[admin] ${admin.email} moved application ${application.id} to ${input.status}`)
  return { status: input.status }
}
