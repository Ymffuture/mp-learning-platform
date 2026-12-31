import { randomUUID } from 'node:crypto'
import {
  ASSESSMENT_RULES,
  MANUAL_PAYMENT_METHODS,
  SUBJECTS,
  SUBJECT_BY_SLUG,
  formatZar,
  type ManualPaymentMethod,
  type PaymentKind,
  type SubjectSlug,
} from '@/lib/constants'
import { priceInCents } from '@/lib/domain'
import { AppError } from '@/lib/errors'
import { applicationDataSchema, type ApplicationData } from '@/lib/schemas'
import { signWebhookPayload, verifyWebhookSignature } from '@/lib/signing'
import { requireAdmin, requireStudent } from './auth.server'
import { decryptString, getWebhookSecret } from './crypto.server'
import { getReferenceCode } from './reference.server'
import { getDb, type Db } from './db.server'
import { consumeRateLimit, getBaseUrl, isProduction, sendEmail } from './email.server'

export type PaymentRow = {
  id: string
  user_id: string
  application_id: string
  subjects: unknown
  amount_cents: number
  currency: string
  status: 'pending' | 'paid' | 'failed' | 'cancelled'
  provider: string | null
  provider_ref: string | null
  checkout_url: string | null
  manual_method: string | null
  payment_reference: string | null
  payer_note: string | null
  review_note: string | null
  reviewed_by: string | null
  reviewed_at: string | Date | null
  created_at: string | Date
  paid_at: string | Date | null
  webhook_events: unknown
  kind: string | null
  period_index: number | null
  due_date: string | Date | null
  charge_ref: string | null
}

function parseJson<T>(value: unknown, fallback: T): T {
  if (value === null || value === undefined) return fallback
  if (typeof value === 'string') {
    try { return JSON.parse(value) as T } catch { return fallback }
  }
  return value as T
}

function toIso(value: string | Date | null): string | null {
  if (!value) return null
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

function canUseDevPayments(): boolean {
  return process.env.NODE_ENV !== 'production'
}

function sanitiseSubjects(value: unknown): SubjectSlug[] {
  const items = parseJson<unknown>(value, [])
  if (!Array.isArray(items)) return []
  return items.filter((item): item is SubjectSlug => typeof item === 'string' && item in SUBJECT_BY_SLUG)
}

export type PaymentSummary = {
  id: string
  applicationId: string
  subjects: SubjectSlug[]
  amountCents: number
  currency: string
  status: PaymentRow['status']
  provider: string | null
  checkoutUrl: string | null
  manualMethod: ManualPaymentMethod | null
  paymentReference: string | null
  payerNote: string | null
  reviewNote: string | null
  reviewedAt: string | null
  createdAt: string | null
  paidAt: string | null
  kind: PaymentKind
  periodIndex: number | null
  dueDate: string | null
  chargeRef: string | null
}

function sanitiseManualMethod(value: string | null): ManualPaymentMethod | null {
  return MANUAL_PAYMENT_METHODS.find((method) => method.value === value)?.value ?? null
}

function sanitiseKind(value: string | null | undefined): PaymentKind {
  return value === 'renewal' || value === 'last_minute' ? value : 'programme'
}

function toDateOnly(value: string | Date | null): string | null {
  if (!value) return null
  if (typeof value === 'string') return value.slice(0, 10)
  return value.toISOString().slice(0, 10)
}

export function toSummary(row: PaymentRow): PaymentSummary {
  return {
    id: row.id,
    applicationId: row.application_id,
    subjects: sanitiseSubjects(row.subjects),
    amountCents: row.amount_cents,
    currency: row.currency,
    status: row.status,
    provider: row.provider,
    checkoutUrl: row.status === 'pending' ? row.checkout_url : null,
    manualMethod: sanitiseManualMethod(row.manual_method ?? null),
    paymentReference: row.payment_reference ?? null,
    payerNote: row.payer_note ?? null,
    reviewNote: row.review_note ?? null,
    reviewedAt: toIso(row.reviewed_at ?? null),
    createdAt: toIso(row.created_at),
    paidAt: toIso(row.paid_at),
    kind: sanitiseKind(row.kind),
    periodIndex: row.period_index ?? null,
    dueDate: toDateOnly(row.due_date ?? null),
    chargeRef: row.charge_ref ?? null,
  }
}

async function loadApplicationForPayment(db: Db, userId: string, applicationId: string) {
  const application = await db.one<{
    id: string; user_id: string; status: string; encrypted_data: string | null
  }>(`SELECT id, user_id, status, encrypted_data FROM applications WHERE id = $1 AND user_id = $2`, [applicationId, userId])
  if (!application) throw new AppError('NOT_FOUND', 'That application could not be found.')
  let data: ApplicationData | null = null
  try {
    const parsed = applicationDataSchema.safeParse(JSON.parse(decryptString(application.encrypted_data ?? '')))
    if (parsed.success) data = parsed.data
  } catch {
    data = null
  }
  if (!data) throw new AppError('APPLICATION_UNAVAILABLE', 'Your application details could not be read. Contact admissions.')
  return { application, data }
}

async function passedSubjectsFor(db: Db, userId: string): Promise<SubjectSlug[]> {
  const rows = await db.query<{ subject: SubjectSlug }>(
    `SELECT DISTINCT subject FROM attempts
     WHERE user_id = $1 AND kind = 'entrance' AND status = 'submitted' AND score >= $2`,
    [userId, ASSESSMENT_RULES.passScore],
  )
  return rows.map((row) => row.subject)
}

async function resolvePayableSubjects(db: Db, userId: string, data: ApplicationData) {
  const passed = await passedSubjectsFor(db, userId)
  if (!data.subjectsChosen.every((subject) => passed.includes(subject))) {
    throw new AppError('SUBJECT_NOT_PASSED', 'You can only pay for subjects in which you passed the entrance paper.')
  }
  const subjects = [...data.subjectsChosen].sort((a, b) => SUBJECTS.findIndex((s) => s.slug === a) - SUBJECTS.findIndex((s) => s.slug === b))
  const amountCents = priceInCents(subjects)
  if (!Number.isInteger(amountCents) || amountCents <= 0) {
    throw new AppError('INVALID_AMOUNT', 'The programme fee could not be calculated. Contact admissions.')
  }
  return { subjects, amountCents }
}

export type PaymentIntent = {
  paymentId: string
  amountCents: number
  currency: string
  checkoutUrl: string | null
  provider: 'stripe' | 'development' | 'manual'
  dev: boolean
  submittedSubjects: SubjectSlug[]
}

export async function createPaymentIntent(input: { applicationId: string }): Promise<PaymentIntent> {
  const user = await requireStudent()
  const db = await getDb()
  const { application, data } = await loadApplicationForPayment(db, user.id, input.applicationId)

  if (application.status !== 'submitted') {
    if (application.status === 'under_review' || application.status === 'accepted') {
      throw new AppError('ALREADY_PROCESSING', 'This application has already moved into review. No further payment is needed.')
    }
    throw new AppError('INVALID_STATE', 'Submit your application before making a payment.')
  }

  const paid = await db.one<PaymentRow>(`SELECT * FROM payments WHERE application_id = $1 AND kind = 'programme' AND status = 'paid' LIMIT 1`, [application.id])
  if (paid) {
    return {
      paymentId: paid.id,
      amountCents: paid.amount_cents,
      currency: paid.currency,
      checkoutUrl: null,
      provider: paid.provider === 'stripe' ? 'stripe' : paid.provider === 'manual' ? 'manual' : 'development',
      dev: false,
      submittedSubjects: sanitiseSubjects(paid.subjects),
    }
  }

  const { subjects, amountCents } = await resolvePayableSubjects(db, user.id, data)
  const stripeSecret = process.env.STRIPE_SECRET_KEY
  const provider = stripeSecret ? 'stripe' : 'development'
  if (!stripeSecret && isProduction()) {
    throw new AppError('PAYMENT_NOT_CONFIGURED', 'Online payment is not configured yet. Please contact admissions to arrange payment.')
  }

  const existingPending = await db.one<PaymentRow>(
    `SELECT * FROM payments WHERE application_id = $1 AND kind = 'programme' AND status = 'pending' ORDER BY created_at DESC LIMIT 1`,
    [application.id],
  )
  if (
    existingPending &&
    existingPending.amount_cents === amountCents &&
    existingPending.currency === 'ZAR' &&
    existingPending.provider === provider &&
    (provider === 'development' || existingPending.checkout_url)
  ) {
    return {
      paymentId: existingPending.id,
      amountCents,
      currency: existingPending.currency,
      checkoutUrl: existingPending.checkout_url,
      provider,
      dev: provider === 'development',
      submittedSubjects: subjects,
    }
  }
  if (existingPending) {
    await db.query(`UPDATE payments SET status = 'cancelled' WHERE id = $1 AND status = 'pending'`, [existingPending.id])
  }

  const paymentId = randomUUID()
  await db.query(
    `INSERT INTO payments (id, user_id, application_id, subjects, amount_cents, currency, status, provider)
     VALUES ($1, $2, $3, $4::jsonb, $5, 'ZAR', 'pending', $6)`,
    [paymentId, user.id, application.id, JSON.stringify(subjects), amountCents, provider],
  )

  if (!stripeSecret) {
    return { paymentId, amountCents, currency: 'ZAR', checkoutUrl: null, provider: 'development', dev: true, submittedSubjects: subjects }
  }

  const baseUrl = getBaseUrl()
  const subjectLabel = subjects.map((slug) => SUBJECT_BY_SLUG[slug].name).join(' + ')
  const form = new URLSearchParams()
  form.set('mode', 'payment')
  form.set('success_url', `${baseUrl}/account/payments?paid=1`)
  form.set('cancel_url', `${baseUrl}/account/payments?cancelled=1`)
  form.set('customer_email', data.email)
  form.set('client_reference_id', paymentId)
  form.set('line_items[0][quantity]', '1')
  form.set('line_items[0][price_data][currency]', 'zar')
  form.set('line_items[0][price_data][unit_amount]', String(amountCents))
  form.set('line_items[0][price_data][product_data][name]', `MP Academy programme — ${subjectLabel}`)
  form.set('metadata[paymentId]', paymentId)
  form.set('metadata[applicationId]', application.id)

  try {
    const response = await fetch('https://api.stripe.com/v1/checkout/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${stripeSecret}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: form.toString(),
    })
    const session = (await response.json()) as { id?: string; url?: string; error?: { message?: string } }
    if (!response.ok || !session.id || !session.url) {
      console.error('[payments] Stripe Checkout session creation failed:', response.status, session.error?.message)
      await db.query(`UPDATE payments SET status = 'failed' WHERE id = $1 AND status = 'pending'`, [paymentId])
      throw new AppError('PAYMENT_START_FAILED', 'The secure payment page could not be opened. Please try again in a moment.')
    }
    await db.query(`UPDATE payments SET provider_ref = $1, checkout_url = $2 WHERE id = $3`, [session.id, session.url, paymentId])
    return { paymentId, amountCents, currency: 'ZAR', checkoutUrl: session.url, provider: 'stripe', dev: false, submittedSubjects: subjects }
  } catch (error) {
    if (error instanceof AppError) throw error
    console.error('[payments] Stripe request failed:', error)
    await db.query(`UPDATE payments SET status = 'failed' WHERE id = $1 AND status = 'pending'`, [paymentId])
    throw new AppError('PAYMENT_START_FAILED', 'The secure payment page could not be opened. Please try again in a moment.')
  }
}

export type ManualPaymentSubmission = {
  paymentId: string
  amountCents: number
  currency: string
  status: 'pending'
}

/**
 * Learners who pay by PayShap, EFT or cash submit the reference they used (student ID or
 * referral code). The amount is always recalculated on the server; staff approval is required
 * before the record becomes paid.
 */
export async function submitManualPayment(input: {
  applicationId: string
  method: ManualPaymentMethod
  reference: string
  note?: string
}): Promise<ManualPaymentSubmission> {
  const user = await requireStudent()
  const db = await getDb()
  const limit = await consumeRateLimit(db, `manualpay:${user.id}`, 20, 60 * 60 * 1000)
  if (!limit.allowed) throw new AppError('RATE_LIMITED', 'Too many payment submissions. Please wait a little and try again.')

  const method = MANUAL_PAYMENT_METHODS.find((item) => item.value === input.method)?.value
  if (!method) throw new AppError('INVALID_METHOD', 'Choose PayShap, bank transfer or cash.')
  const reference = input.reference.trim().slice(0, 80)
  if (reference.length < 2) {
    throw new AppError('INVALID_REFERENCE', 'Enter the student ID or referral code you used as your payment reference.')
  }
  const note = (input.note ?? '').trim().slice(0, 300) || null

  const { application, data } = await loadApplicationForPayment(db, user.id, input.applicationId)
  if (application.status !== 'submitted') {
    if (application.status === 'under_review' || application.status === 'accepted') {
      throw new AppError('ALREADY_PROCESSING', 'This application has already moved into review. No further payment is needed.')
    }
    throw new AppError('INVALID_STATE', 'Submit your application before making a payment.')
  }

  const paid = await db.one<PaymentRow>(`SELECT * FROM payments WHERE application_id = $1 AND kind = 'programme' AND status = 'paid' LIMIT 1`, [application.id])
  if (paid) throw new AppError('ALREADY_PROCESSING', 'This application has already been paid. No further payment is needed.')

  const { subjects, amountCents } = await resolvePayableSubjects(db, user.id, data)

  const existingPending = await db.one<PaymentRow>(
    `SELECT * FROM payments WHERE application_id = $1 AND kind = 'programme' AND status = 'pending' ORDER BY created_at DESC LIMIT 1`,
    [application.id],
  )
  if (existingPending) {
    if (existingPending.provider === 'manual' && existingPending.amount_cents === amountCents && existingPending.currency === 'ZAR') {
      await db.query(
        `UPDATE payments SET manual_method = $1, payment_reference = $2, payer_note = $3 WHERE id = $4 AND status = 'pending'`,
        [method, reference, note, existingPending.id],
      )
      await db.query(
        `UPDATE payments SET status = 'cancelled' WHERE application_id = $1 AND kind = 'programme' AND status = 'pending' AND id <> $2`,
        [application.id, existingPending.id],
      )
      return { paymentId: existingPending.id, amountCents, currency: 'ZAR', status: 'pending' }
    }
    await db.query(`UPDATE payments SET status = 'cancelled' WHERE application_id = $1 AND kind = 'programme' AND status = 'pending'`, [application.id])
  }

  const paymentId = randomUUID()
  await db.query(
    `INSERT INTO payments (id, user_id, application_id, subjects, amount_cents, currency, status, provider, manual_method, payment_reference, payer_note)
     VALUES ($1, $2, $3, $4::jsonb, $5, 'ZAR', 'pending', 'manual', $6, $7, $8)`,
    [paymentId, user.id, application.id, JSON.stringify(subjects), amountCents, method, reference, note],
  )
  return { paymentId, amountCents, currency: 'ZAR', status: 'pending' }
}

export async function listMyPayments(): Promise<{ payments: PaymentSummary[] }> {
  const user = await requireStudent()
  const db = await getDb()
  const rows = await db.query<PaymentRow>(`SELECT * FROM payments WHERE user_id = $1 ORDER BY created_at DESC LIMIT 30`, [user.id])
  return { payments: rows.map(toSummary) }
}

export type WebhookResult = { status: number; body: { received?: boolean; error?: string; ignored?: boolean; duplicate?: boolean } }

function extractEvent(payload: Record<string, unknown>, headerKind: 'stripe' | 'dev'): {
  eventId: string
  type: string
  paymentId: string | null
  amountCents: number | null
  currency: string | null
  providerRef: string | null
} | null {
  const eventId = typeof payload.id === 'string' ? payload.id : ''
  const type = typeof payload.type === 'string' ? payload.type : ''
  if (!eventId || !type) return null

  if (headerKind === 'dev') {
    if (type !== 'payment_intent.succeeded') return { eventId, type, paymentId: null, amountCents: null, currency: null, providerRef: null }
    const data = (payload.data as { paymentId?: unknown; amountCents?: unknown; currency?: unknown } | undefined) ?? {}
    return {
      eventId,
      type,
      paymentId: typeof data.paymentId === 'string' ? data.paymentId : null,
      amountCents: typeof data.amountCents === 'number' ? data.amountCents : null,
      currency: typeof data.currency === 'string' ? data.currency : null,
      providerRef: null,
    }
  }

  const obj = ((payload.data as { object?: Record<string, unknown> } | undefined)?.object) ?? {}
  const metadata = (obj.metadata as Record<string, unknown> | undefined) ?? {}
  const paymentId = typeof metadata.paymentId === 'string' ? metadata.paymentId : null
  if (type === 'checkout.session.completed') {
    return {
      eventId,
      type,
      paymentId,
      amountCents: typeof obj.amount_total === 'number' ? obj.amount_total : null,
      currency: typeof obj.currency === 'string' ? obj.currency : null,
      providerRef: typeof obj.id === 'string' ? obj.id : null,
    }
  }
  if (type === 'payment_intent.succeeded') {
    return {
      eventId,
      type,
      paymentId,
      amountCents: typeof obj.amount_received === 'number' ? obj.amount_received : typeof obj.amount === 'number' ? obj.amount : null,
      currency: typeof obj.currency === 'string' ? obj.currency : null,
      providerRef: typeof obj.id === 'string' ? obj.id : null,
    }
  }
  return { eventId, type, paymentId, amountCents: null, currency: null, providerRef: null }
}

async function appendRejectedEvent(db: Db, paymentId: string, event: Record<string, unknown>): Promise<void> {
  await db.query(
    `UPDATE payments SET webhook_events = COALESCE(webhook_events, '[]'::jsonb) || $1::jsonb WHERE id = $2`,
    [JSON.stringify([event]), paymentId],
  )
}

/**
 * Single fulfillment path for all payment notifications. A payment becomes paid only after a
 * valid HMAC signature, a matching provider, a matching amount in cents and currency ZAR.
 */
export async function handlePaymentWebhook(
  rawBody: string,
  signatureHeader: string | null,
  headerKind: 'stripe' | 'dev',
  nowSeconds: number = Math.floor(Date.now() / 1000),
): Promise<WebhookResult> {
  if (headerKind === 'dev' && !canUseDevPayments()) {
    return { status: 404, body: { error: 'Not found' } }
  }
  let secret = ''
  if (headerKind === 'stripe') {
    secret = process.env.STRIPE_WEBHOOK_SECRET ?? (canUseDevPayments() ? getWebhookSecret() : '')
  } else {
    secret = getWebhookSecret()
  }
  if (!secret) return { status: 400, body: { error: 'Webhook verification is not configured.' } }

  const verification = verifyWebhookSignature(rawBody, signatureHeader, secret, { nowSeconds })
  if (!verification.valid) {
    return { status: 400, body: { error: verification.reason === 'expired' ? 'Webhook timestamp is outside the allowed window.' : 'Invalid webhook signature.' } }
  }

  let payload: Record<string, unknown>
  try {
    payload = JSON.parse(rawBody) as Record<string, unknown>
  } catch {
    return { status: 400, body: { error: 'Invalid JSON payload.' } }
  }
  const event = extractEvent(payload, headerKind)
  if (!event) return { status: 400, body: { error: 'Event payload is missing required fields.' } }
  if (!event.paymentId) return { status: 200, body: { received: true, ignored: true } }
  if (event.amountCents === null || !event.currency) {
    return { status: 400, body: { error: 'Payment event is missing amount or currency.' } }
  }

  const db = await getDb()
  const payment = await db.one<PaymentRow>(`SELECT * FROM payments WHERE id = $1`, [event.paymentId])
  if (!payment) return { status: 404, body: { error: 'Payment not found.' } }
  if (payment.provider !== 'stripe' && payment.provider !== 'development') {
    return { status: 400, body: { error: 'This payment is verified manually and does not accept provider notifications.' } }
  }

  const expectedKind = payment.provider === 'stripe' ? 'stripe' : 'dev'
  if (expectedKind !== headerKind) {
    return { status: 400, body: { error: 'Webhook provider does not match this payment.' } }
  }
  if (
    expectedKind === 'stripe' &&
    event.type === 'checkout.session.completed' &&
    payment.provider_ref &&
    event.providerRef !== payment.provider_ref
  ) {
    return { status: 400, body: { error: 'Webhook checkout session does not match this payment.' } }
  }

  const events = parseJson<Array<Record<string, unknown>>>(payment.webhook_events, [])
  if (events.some((item) => item.id === event.eventId)) {
    return { status: 200, body: { received: true, duplicate: true } }
  }

  const receivedAt = new Date(nowSeconds * 1000).toISOString()
  if (event.amountCents === null || event.amountCents !== payment.amount_cents || event.currency.toUpperCase() !== payment.currency.toUpperCase()) {
    await appendRejectedEvent(db, payment.id, {
      id: event.eventId, type: event.type, amountCents: event.amountCents, currency: event.currency, receivedAt, outcome: 'rejected_mismatch',
    })
    console.warn('[payments] Rejected webhook because amount or currency did not match payment', payment.id)
    return { status: 400, body: { error: 'Payment amount or currency does not match the authorised payment.' } }
  }

  if (payment.status === 'paid') {
    return { status: 200, body: { received: true, duplicate: true } }
  }
  if (payment.status !== 'pending') {
    return { status: 409, body: { error: 'Payment is no longer awaiting confirmation.' } }
  }

  const successEvent = {
    id: event.eventId, type: event.type, amountCents: event.amountCents, currency: payment.currency, receivedAt,
    providerRef: event.providerRef, outcome: 'paid',
  }
  const updated = await db.one<{ id: string }>(
    `UPDATE payments
     SET status = 'paid', paid_at = now(), provider_ref = COALESCE(provider_ref, $1),
         webhook_events = COALESCE(webhook_events, '[]'::jsonb) || $2::jsonb
     WHERE id = $3 AND status = 'pending'
     RETURNING id`,
    [event.providerRef, JSON.stringify([successEvent]), payment.id],
  )
  if (!updated) return { status: 200, body: { received: true, duplicate: true } }
  return { status: 200, body: { received: true } }
}

export async function simulateDevPayment(input: { paymentId: string }): Promise<{ status: 'paid' }> {
  if (!canUseDevPayments()) throw new AppError('NOT_FOUND', 'Not found.')
  const user = await requireStudent()
  const db = await getDb()
  const limit = await consumeRateLimit(db, `devpay:${user.id}`, 20, 60 * 60 * 1000)
  if (!limit.allowed) throw new AppError('RATE_LIMITED', 'Too many simulated payment attempts. Please wait.')
  const payment = await db.one<PaymentRow>(`SELECT * FROM payments WHERE id = $1 AND user_id = $2`, [input.paymentId, user.id])
  if (!payment) throw new AppError('NOT_FOUND', 'That payment could not be found.')
  if (payment.provider !== 'development') throw new AppError('INVALID_PROVIDER', 'This payment must be completed with the payment provider.')
  if (payment.status === 'paid') return { status: 'paid' }
  if (payment.status !== 'pending') throw new AppError('INVALID_STATE', 'This payment is no longer pending.')

  const payload = JSON.stringify({
    id: `evt_dev_${randomUUID()}`,
    type: 'payment_intent.succeeded',
    data: { paymentId: payment.id, amountCents: payment.amount_cents, currency: payment.currency },
  })
  const timestamp = Math.floor(Date.now() / 1000)
  const header = signWebhookPayload(payload, getWebhookSecret(), timestamp)
  const result = await handlePaymentWebhook(payload, header, 'dev', timestamp)
  if (result.status !== 200 || !result.body.received) {
    throw new AppError('PAYMENT_FAILED', result.body.error ?? 'The development payment notification was rejected.')
  }
  return { status: 'paid' }
}

export type AdminPayment = PaymentSummary & {
  applicantEmail: string
  applicationStatus: string
  reviewerEmail: string | null
  appReference: string
}

export async function adminListPayments(): Promise<{ payments: AdminPayment[] }> {
  await requireAdmin()
  const db = await getDb()
  const rows = await db.query<PaymentRow & { applicant_email: string; application_status: string; reviewer_email: string | null }>(
    `SELECT p.*, u.email AS applicant_email, a.status AS application_status, r.email AS reviewer_email
     FROM payments p JOIN users u ON u.id = p.user_id JOIN applications a ON a.id = p.application_id
     LEFT JOIN users r ON r.id = p.reviewed_by
     ORDER BY p.created_at DESC LIMIT 100`,
  )
  return {
    payments: await Promise.all(rows.map(async (row) => ({
      ...toSummary(row),
      appReference: await getReferenceCode(db, row.application_id),
      applicantEmail: row.applicant_email,
      applicationStatus: row.application_status,
      reviewerEmail: row.reviewer_email ?? null,
    }))),
  }
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char)
}

/**
 * Manual payments (PayShap, EFT, cash) are only settled by an administrator after they have
 * matched the submitted student ID / referral code reference to money received. Card webhooks
 * and the development simulator can never settle these records.
 */
export async function adminReviewManualPayment(input: {
  paymentId: string
  decision: 'approve' | 'reject'
  note?: string
}): Promise<{ status: 'paid' | 'cancelled' }> {
  const admin = await requireAdmin()
  const db = await getDb()
  const payment = await db.one<PaymentRow & { applicant_email: string }>(
    `SELECT p.*, u.email AS applicant_email FROM payments p JOIN users u ON u.id = p.user_id WHERE p.id = $1`,
    [input.paymentId],
  )
  if (!payment) throw new AppError('NOT_FOUND', 'That payment could not be found.')
  if (payment.provider !== 'manual') {
    throw new AppError('INVALID_PROVIDER', 'Only PayShap, bank transfer or cash payments can be approved from this page.')
  }
  if (payment.status === 'paid' && input.decision === 'approve') return { status: 'paid' }
  if (payment.status !== 'pending') throw new AppError('INVALID_STATE', 'This payment is no longer awaiting approval.')

  const note = (input.note ?? '').trim().slice(0, 300)
  const nextStatus = input.decision === 'approve' ? 'paid' : 'cancelled'
  const updated = await db.one<{ id: string }>(
    `UPDATE payments
     SET status = $1,
         paid_at = CASE WHEN $1 = 'paid' THEN now() ELSE paid_at END,
         reviewed_by = $2,
         reviewed_at = now(),
         review_note = $3
     WHERE id = $4 AND status = 'pending'
     RETURNING id`,
    [nextStatus, admin.id, note || null, payment.id],
  )
  if (!updated) throw new AppError('INVALID_STATE', 'This payment is no longer awaiting approval.')

  const reference = await getReferenceCode(db, payment.application_id)
  const approved = input.decision === 'approve'
  const kind = sanitiseKind(payment.kind)
  const copy = approved
    ? kind === 'renewal'
      ? {
          subject: 'Your MP Academy monthly renewal is confirmed',
          message: `We have verified your monthly renewal payment of ${formatZar(payment.amount_cents / 100)}. Your programme renewal${payment.period_index ? ` for month ${payment.period_index + 1}` : ''} is paid.`,
        }
      : kind === 'last_minute'
        ? {
            subject: 'Your MP Academy last-minute help request is confirmed',
            message: `We have verified your last-minute assignment help payment of ${formatZar(payment.amount_cents / 100)}. Your tutor has been alerted in your tutor chat.`,
          }
        : {
            subject: 'Your MP Academy payment has been approved',
            message: `We have verified your payment of ${formatZar(payment.amount_cents / 100)}. Your application can now move into review.`,
          }
    : {
        subject: 'We could not verify your MP Academy payment',
        message: kind === 'programme'
          ? 'We could not match your payment to a received PayShap, bank transfer or cash payment. Please check your details and submit the payment again, or contact admissions.'
          : 'We could not match this payment to money received. Please check your details and submit the payment again, or contact admissions.',
      }
  await sendEmail({
    db,
    userId: payment.user_id,
    to: payment.applicant_email,
    kind: `payment_manual_${input.decision}`,
    subject: copy.subject,
    text: `${copy.message}${note ? `\n\nMessage from admissions: ${note}` : ''}\n\nReference: ${reference}`,
    html: `<p>${escapeHtml(copy.message)}</p>${note ? `<p><strong>Message from admissions:</strong> ${escapeHtml(note)}</p>` : ''}<p>Reference: ${escapeHtml(reference)}</p>`,
  }).catch((error) => console.error('[payments] Manual review email failed:', error))

  console.info(`[payments] ${admin.email} ${approved ? 'approved' : 'rejected'} manual payment ${payment.id}`)
  return { status: nextStatus }
}
