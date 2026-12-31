import { randomUUID } from 'node:crypto'
import {
  BILLING_RULES,
  MANUAL_PAYMENT_METHODS,
  SUBJECT_BY_SLUG,
  formatZar,
  type ManualPaymentMethod,
  type SubjectSlug,
} from '@/lib/constants'
import {
  addMonthsClamped,
  buildEscalationLadder,
  dateOnlyInSouthAfrica,
  daysBetweenDates,
  escalationStepForPeriod,
  feeIncreasePolicy,
  monthlyAmountCents,
  monthsBetweenDates,
  nextUnpaidPeriodIndex,
  reminderDateFor,
  reminderIsDue,
  renewalEntryForPeriod,
  renewalPaymentState,
  type EscalationTier,
  type FeeIncreasePolicy,
  type RenewalPaymentState,
} from '@/lib/billing'
import { AppError } from '@/lib/errors'
import { formatDate } from '@/lib/format'
import { requireStudent, type SessionUser } from './auth.server'
import { getDb, type Db } from './db.server'
import { consumeRateLimit, getBaseUrl, isProduction, sendEmail } from './email.server'
import { toSummary, type PaymentRow, type PaymentSummary } from './payment.server'

type ProgrammeAnchor = {
  paymentId: string
  applicationId: string
  subjects: SubjectSlug[]
  baseAmountCents: number
  anchorDate: string
  paidAt: string
}

type ReminderRow = {
  id: string
  period_index: number
  due_date: string
  amount_cents: number
  email_status: string
  sent_at: string | Date
}

export type RenewalPeriodView = {
  periodIndex: number
  periodStart: string
  dueDate: string
  amountCents: number
  escalationSteps: number
  status: RenewalPaymentState
  daysUntilDue: number
  reminderDate: string
  reminderSentAt: string | null
  paidAt: string | null
  payment: PaymentSummary | null
}

export type RenewalReminderLog = {
  periodIndex: number
  dueDate: string
  amountCents: number
  sentAt: string
  emailStatus: string
}

export type RenewalOverview = {
  hasProgramme: boolean
  anchorDate: string | null
  baseAmountCents: number
  currentAmountCents: number
  currentPeriodIndex: number
  nextDue: RenewalPeriodView | null
  schedule: RenewalPeriodView[]
  ladder: EscalationTier[]
  nextIncrease: { date: string; amountCents: number; currentAmountCents: number } | null
  increasePolicy: FeeIncreasePolicy | null
  reminders: RenewalReminderLog[]
  rules: {
    reminderDaysBefore: number
    increaseAfterMonths: number
    increaseRatePercent: number
    increasePolicyStartsOn: string
    lastMinuteFeeCents: number
    lastMinuteWindowHours: number
  }
}

function sanitiseSubjects(value: unknown): SubjectSlug[] {
  let items: unknown = value
  if (typeof value === 'string') {
    try { items = JSON.parse(value) } catch { items = [] }
  }
  if (!Array.isArray(items)) return []
  return items.filter((item): item is SubjectSlug => typeof item === 'string' && item in SUBJECT_BY_SLUG)
}

function toIso(value: string | Date | null): string | null {
  if (!value) return null
  return value instanceof Date ? value.toISOString() : new Date(value).toISOString()
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char] ?? char)
}

function renewalRules() {
  return {
    reminderDaysBefore: BILLING_RULES.reminderDaysBefore,
    increaseAfterMonths: BILLING_RULES.increaseAfterMonths,
    increaseRatePercent: Math.round(BILLING_RULES.increaseRate * 100),
    increasePolicyStartsOn: BILLING_RULES.increasePolicyStartsOn,
    lastMinuteFeeCents: BILLING_RULES.lastMinuteHelpFeeZar * 100,
    lastMinuteWindowHours: BILLING_RULES.lastMinuteWindowHours,
  }
}

async function loadProgrammeAnchor(db: Db, userId: string): Promise<ProgrammeAnchor | null> {
  const row = await db.one<PaymentRow>(
    `SELECT * FROM payments
     WHERE user_id = $1 AND kind = 'programme' AND status = 'paid' AND paid_at IS NOT NULL
     ORDER BY paid_at ASC, created_at ASC LIMIT 1`,
    [userId],
  )
  if (!row || !row.paid_at) return null
  return {
    paymentId: row.id,
    applicationId: row.application_id,
    subjects: sanitiseSubjects(row.subjects),
    baseAmountCents: row.amount_cents,
    anchorDate: dateOnlyInSouthAfrica(row.paid_at),
    paidAt: toIso(row.paid_at) ?? new Date().toISOString(),
  }
}

async function paidRenewalPeriods(db: Db, userId: string): Promise<Set<number>> {
  const rows = await db.query<{ period_index: number }>(
    `SELECT DISTINCT period_index FROM payments
     WHERE user_id = $1 AND kind = 'renewal' AND status = 'paid' AND period_index IS NOT NULL`,
    [userId],
  )
  return new Set(rows.map((row) => Number(row.period_index)))
}

async function sendRemindersForLearners(
  db: Db,
  learners: Array<{ userId: string; email: string; name: string; anchor: ProgrammeAnchor }>,
  now: Date,
): Promise<{ checked: number; sent: number; failed: number }> {
  let sent = 0
  let failed = 0
  const today = dateOnlyInSouthAfrica(now)

  for (const learner of learners) {
    const paidPeriods = await paidRenewalPeriods(db, learner.userId)
    const periodIndex = nextUnpaidPeriodIndex(paidPeriods)
    const entry = renewalEntryForPeriod(learner.anchor.anchorDate, learner.anchor.baseAmountCents, periodIndex)
    if (!reminderIsDue(entry.dueDate, today)) continue

    // Claim the reminder first so a cron run and an in-app check can never email twice.
    const claim = await db.one<{ id: string }>(
      `INSERT INTO renewal_reminders (id, user_id, payment_id, period_index, due_date, amount_cents, email_status)
       VALUES ($1, $2, $3, $4, $5, $6, 'pending')
       ON CONFLICT (payment_id, period_index) DO NOTHING
       RETURNING id`,
      [randomUUID(), learner.userId, learner.anchor.paymentId, periodIndex, entry.dueDate, entry.amountCents],
    )
    if (!claim) continue

    const dueLabel = formatDate(`${entry.dueDate}T12:00:00+02:00`)
    const daysUntilDue = daysBetweenDates(today, entry.dueDate)
    const amountLabel = formatZar(entry.amountCents / 100)
    const subjectLabel = learner.anchor.subjects.map((slug) => SUBJECT_BY_SLUG[slug].name).join(' + ') || 'MP Academy programme'
    const paymentsUrl = `${getBaseUrl()}/account/payments`
    const dueLine = daysUntilDue > 0
      ? `due in ${daysUntilDue} day${daysUntilDue === 1 ? '' : 's'} on ${dueLabel}`
      : daysUntilDue === 0
        ? `due today, ${dueLabel}`
        : `overdue since ${dueLabel}`
    const stepsBefore = escalationStepForPeriod(learner.anchor.anchorDate, periodIndex - 1)
    const increaseLine = entry.escalationSteps > stepsBefore
      ? ` Your monthly fee has increased by ${renewalRules().increaseRatePercent}% from this payment and stays fixed at ${amountLabel} from here on.`
      : ''
    const subject = `Payment reminder: ${amountLabel} monthly renewal ${dueLine}`
    const text = [
      `Hi ${learner.name},`,
      `This is your reminder that your MP Academy monthly renewal of ${amountLabel} is ${dueLine}.`,
      `Programme: ${subjectLabel}.${increaseLine}`,
      `Pay securely by card, or by PayShap, bank transfer or cash, on your payments page: ${paymentsUrl}`,
      `We email this reminder ${BILLING_RULES.reminderDaysBefore} days before every monthly payment date. If you have already paid, you can ignore this message.`,
    ].join('\n\n')
    const html = [
      `<p>Hi ${escapeHtml(learner.name)},</p>`,
      `<p>This is your reminder that your MP Academy monthly renewal of <strong>${escapeHtml(amountLabel)}</strong> is <strong>${escapeHtml(dueLine)}</strong>.</p>`,
      `<p>Programme: ${escapeHtml(subjectLabel)}.${escapeHtml(increaseLine)}</p>`,
      `<p><a href="${escapeHtml(paymentsUrl)}">Pay on your payments page</a> by card, or by PayShap, bank transfer or cash.</p>`,
      `<p>We email this reminder ${BILLING_RULES.reminderDaysBefore} days before every monthly payment date. If you have already paid, you can ignore this message.</p>`,
    ].join('')

    const status = await sendEmail({
      db,
      userId: learner.userId,
      to: learner.email,
      kind: 'renewal_reminder',
      subject,
      text,
      html,
    })
    if (status === 'sent') sent += 1
    else if (status === 'failed') failed += 1
    await db.query(`UPDATE renewal_reminders SET email_status = $1 WHERE id = $2`, [status, claim.id])
  }

  return { checked: learners.length, sent, failed }
}

/**
 * Cron entry point: emails every paid learner whose next monthly renewal is due within
 * 3 days (or already overdue) and has not had a reminder for that month yet.
 */
export async function runRenewalReminders(options?: { now?: Date }): Promise<{ checked: number; sent: number; failed: number }> {
  const db = await getDb()
  const now = options?.now ?? new Date()
  const rows = await db.query<PaymentRow & { email: string; username: string | null }>(
    `SELECT p.*, u.email, u.username
     FROM payments p JOIN users u ON u.id = p.user_id
     WHERE p.kind = 'programme' AND p.status = 'paid' AND p.paid_at IS NOT NULL`,
  )
  const learners = rows.map((row) => ({
    userId: row.user_id,
    email: row.email,
    name: row.username ?? row.email.split('@')[0] ?? 'learner',
    anchor: {
      paymentId: row.id,
      applicationId: row.application_id,
      subjects: sanitiseSubjects(row.subjects),
      baseAmountCents: row.amount_cents,
      anchorDate: dateOnlyInSouthAfrica(row.paid_at as string | Date),
      paidAt: toIso(row.paid_at) ?? new Date().toISOString(),
    },
  }))
  return sendRemindersForLearners(db, learners, now)
}

async function sendReminderForUser(db: Db, anchor: ProgrammeAnchor, user: SessionUser, now: Date): Promise<void> {
  try {
    await sendRemindersForLearners(
      db,
      [{ userId: user.id, email: user.email, name: user.username ?? user.email.split('@')[0] ?? 'learner', anchor }],
      now,
    )
  } catch (error) {
    console.error('[renewals] Could not send renewal reminder:', error)
  }
}

export async function getRenewalOverview(options?: { now?: Date }): Promise<RenewalOverview> {
  const user = await requireStudent()
  const db = await getDb()
  const now = options?.now ?? new Date()
  const anchor = await loadProgrammeAnchor(db, user.id)
  const rules = renewalRules()

  if (!anchor) {
    return {
      hasProgramme: false,
      anchorDate: null,
      baseAmountCents: 0,
      currentAmountCents: 0,
      currentPeriodIndex: 0,
      nextDue: null,
      schedule: [],
      ladder: [],
      nextIncrease: null,
      increasePolicy: null,
      reminders: [],
      rules,
    }
  }

  // Opportunistic send so reminders go out even on deployments without a cron runner.
  await sendReminderForUser(db, anchor, user, now)

  const today = dateOnlyInSouthAfrica(now)
  const currentPeriodIndex = monthsBetweenDates(anchor.anchorDate, today)
  const currentAmountCents = monthlyAmountCents(anchor.anchorDate, anchor.baseAmountCents, currentPeriodIndex)
  const renewals = await db.query<PaymentRow>(
    `SELECT * FROM payments WHERE user_id = $1 AND kind = 'renewal' ORDER BY created_at DESC`,
    [user.id],
  )
  const paidByPeriod = new Map<number, PaymentRow>()
  const pendingByPeriod = new Map<number, PaymentRow>()
  for (const row of renewals) {
    if (row.period_index === null || row.period_index === undefined) continue
    const period = Number(row.period_index)
    if (row.status === 'paid' && !paidByPeriod.has(period)) paidByPeriod.set(period, row)
    if (row.status === 'pending' && !pendingByPeriod.has(period)) pendingByPeriod.set(period, row)
  }
  const reminderRows = await db.query<ReminderRow>(
    `SELECT * FROM renewal_reminders WHERE payment_id = $1 ORDER BY period_index ASC`,
    [anchor.paymentId],
  )
  const reminderByPeriod = new Map(reminderRows.map((row) => [Number(row.period_index), row]))

  const nextUnpaid = nextUnpaidPeriodIndex(new Set(paidByPeriod.keys()))
  const schedule: RenewalPeriodView[] = Array.from({ length: 6 }, (_, offset) => {
    const periodIndex = nextUnpaid + offset
    const entry = renewalEntryForPeriod(anchor.anchorDate, anchor.baseAmountCents, periodIndex)
    const paidRow = paidByPeriod.get(periodIndex)
    const pendingRow = pendingByPeriod.get(periodIndex)
    const reminder = reminderByPeriod.get(periodIndex)
    const paymentRow = paidRow ?? pendingRow ?? null
    return {
      periodIndex,
      periodStart: entry.periodStart,
      dueDate: entry.dueDate,
      amountCents: entry.amountCents,
      escalationSteps: entry.escalationSteps,
      status: renewalPaymentState({
        dueDate: entry.dueDate,
        today,
        paid: Boolean(paidRow),
        pending: Boolean(pendingRow),
      }),
      daysUntilDue: daysBetweenDates(today, entry.dueDate),
      reminderDate: reminderDateFor(entry.dueDate),
      reminderSentAt: reminder ? toIso(reminder.sent_at) : null,
      paidAt: paidRow ? toIso(paidRow.paid_at) : null,
      payment: paymentRow ? toSummary(paymentRow) : null,
    }
  })

  const increasePolicy = feeIncreasePolicy(anchor.anchorDate)
  const increaseStartsAtPeriod = BILLING_RULES.increaseAfterMonths
  const nextIncrease = increasePolicy === 'one_off' && currentPeriodIndex < increaseStartsAtPeriod
    ? {
        date: addMonthsClamped(anchor.anchorDate, increaseStartsAtPeriod),
        amountCents: monthlyAmountCents(anchor.anchorDate, anchor.baseAmountCents, increaseStartsAtPeriod),
        currentAmountCents: monthlyAmountCents(anchor.anchorDate, anchor.baseAmountCents, increaseStartsAtPeriod - 1),
      }
    : null

  const recentReminders = await db.query<ReminderRow>(
    `SELECT * FROM renewal_reminders WHERE user_id = $1 ORDER BY sent_at DESC LIMIT 6`,
    [user.id],
  )

  return {
    hasProgramme: true,
    anchorDate: anchor.anchorDate,
    baseAmountCents: anchor.baseAmountCents,
    currentAmountCents,
    currentPeriodIndex,
    nextDue: schedule[0] ?? null,
    schedule,
    ladder: buildEscalationLadder(anchor.anchorDate, anchor.baseAmountCents),
    nextIncrease,
    increasePolicy,
    reminders: recentReminders.map((row) => ({
      periodIndex: Number(row.period_index),
      dueDate: typeof row.due_date === 'string' ? row.due_date.slice(0, 10) : new Date(row.due_date).toISOString().slice(0, 10),
      amountCents: row.amount_cents,
      sentAt: toIso(row.sent_at) ?? new Date().toISOString(),
      emailStatus: row.email_status,
    })),
    rules,
  }
}

export function defaultChargeProvider(): 'stripe' | 'development' | 'manual' {
  if (process.env.STRIPE_SECRET_KEY) return 'stripe'
  return isProduction() ? 'manual' : 'development'
}

export async function insertPendingCharge(
  db: Db,
  input: {
    userId: string
    applicationId: string
    subjects: SubjectSlug[]
    amountCents: number
    provider: 'stripe' | 'development' | 'manual'
    kind: 'renewal' | 'last_minute'
    periodIndex: number | null
    dueDate: string | null
    chargeRef: string | null
    payerNote?: string | null
  },
): Promise<PaymentRow> {
  const id = randomUUID()
  await db.query(
    `INSERT INTO payments (id, user_id, application_id, subjects, amount_cents, currency, status, provider, kind, period_index, due_date, charge_ref, payer_note)
     VALUES ($1, $2, $3, $4::jsonb, $5, 'ZAR', 'pending', $6, $7, $8, $9, $10, $11)`,
    [
      id, input.userId, input.applicationId, JSON.stringify(input.subjects), input.amountCents, input.provider,
      input.kind, input.periodIndex, input.dueDate, input.chargeRef, input.payerNote ?? null,
    ],
  )
  const row = await db.one<PaymentRow>(`SELECT * FROM payments WHERE id = $1`, [id])
  if (!row) throw new AppError('PAYMENT_FAILED', 'The charge could not be created. Please try again.')
  return row
}

/**
 * Creates (or reuses) the pending payment for the next unpaid renewal month. The amount is
 * always recalculated on the server from the first programme payment and the fee increase policy.
 */
export async function createRenewalCharge(input: { periodIndex: number }): Promise<PaymentSummary> {
  const user = await requireStudent()
  const db = await getDb()
  const anchor = await loadProgrammeAnchor(db, user.id)
  if (!anchor) {
    throw new AppError('NO_PROGRAMME', 'Monthly renewals start after your first programme payment.')
  }
  const paidPeriods = await paidRenewalPeriods(db, user.id)
  const nextUnpaid = nextUnpaidPeriodIndex(paidPeriods)
  if (input.periodIndex < nextUnpaid) {
    throw new AppError('ALREADY_PAID', 'That renewal month is already paid.')
  }
  if (input.periodIndex > nextUnpaid) {
    throw new AppError('PAY_IN_ORDER', 'Pay the next renewal month first — you can only pay one month ahead of your schedule.')
  }

  const entry = renewalEntryForPeriod(anchor.anchorDate, anchor.baseAmountCents, input.periodIndex)
  const existing = await db.one<PaymentRow>(
    `SELECT * FROM payments
     WHERE user_id = $1 AND kind = 'renewal' AND period_index = $2 AND status = 'pending'
     ORDER BY created_at DESC LIMIT 1`,
    [user.id, input.periodIndex],
  )
  if (existing && existing.amount_cents === entry.amountCents) {
    return toSummary(existing)
  }
  if (existing) {
    await db.query(`UPDATE payments SET status = 'cancelled' WHERE id = $1 AND status = 'pending'`, [existing.id])
  }

  const row = await insertPendingCharge(db, {
    userId: user.id,
    applicationId: anchor.applicationId,
    subjects: anchor.subjects,
    amountCents: entry.amountCents,
    provider: defaultChargeProvider(),
    kind: 'renewal',
    periodIndex: input.periodIndex,
    dueDate: entry.dueDate,
    chargeRef: null,
  })
  return toSummary(row)
}

async function createStripeCheckoutForCharge(input: {
  payment: PaymentRow
  email: string
  productName: string
}): Promise<{ sessionId: string; url: string }> {
  const stripeSecret = process.env.STRIPE_SECRET_KEY
  if (!stripeSecret) throw new AppError('PAYMENT_NOT_CONFIGURED', 'Card payment is not configured yet. Pay by PayShap, bank transfer or cash instead.')
  const baseUrl = getBaseUrl()
  const form = new URLSearchParams()
  form.set('mode', 'payment')
  form.set('success_url', `${baseUrl}/account/payments?paid=1`)
  form.set('cancel_url', `${baseUrl}/account/payments?cancelled=1`)
  form.set('customer_email', input.email)
  form.set('client_reference_id', input.payment.id)
  form.set('line_items[0][quantity]', '1')
  form.set('line_items[0][price_data][currency]', 'zar')
  form.set('line_items[0][price_data][unit_amount]', String(input.payment.amount_cents))
  form.set('line_items[0][price_data][product_data][name]', input.productName)
  form.set('metadata[paymentId]', input.payment.id)
  form.set('metadata[kind]', input.payment.kind ?? 'renewal')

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
    console.error('[renewals] Stripe Checkout session creation failed:', response.status, session.error?.message)
    throw new AppError('PAYMENT_START_FAILED', 'The secure payment page could not be opened. Please try again in a moment.')
  }
  return { sessionId: session.id, url: session.url }
}

export type ChargeCheckoutResult = {
  paymentId: string
  amountCents: number
  provider: 'stripe' | 'development'
  checkoutUrl: string | null
  dev: boolean
}

/**
 * Starts card checkout for a pending renewal or last-minute charge. The charge row is looked up
 * by id and must belong to the signed-in learner; amount and currency stay server-side.
 */
export async function startChargeCheckout(input: { paymentId: string }): Promise<ChargeCheckoutResult> {
  const user = await requireStudent()
  const db = await getDb()
  const limit = await consumeRateLimit(db, `chargecheckout:${user.id}`, 30, 60 * 60 * 1000)
  if (!limit.allowed) throw new AppError('RATE_LIMITED', 'Too many payment attempts. Please wait a little and try again.')

  let payment = await db.one<PaymentRow>(`SELECT * FROM payments WHERE id = $1 AND user_id = $2`, [input.paymentId, user.id])
  if (!payment) throw new AppError('NOT_FOUND', 'That payment could not be found.')
  if (payment.kind !== 'renewal' && payment.kind !== 'last_minute') {
    throw new AppError('INVALID_PROVIDER', 'Use the programme payment button for your application fee.')
  }
  if (payment.status === 'paid') throw new AppError('ALREADY_PAID', 'This payment is already paid.')
  if (payment.status !== 'pending') throw new AppError('INVALID_STATE', 'This charge is no longer awaiting payment.')

  const stripeSecret = process.env.STRIPE_SECRET_KEY
  if (payment.provider === 'manual') {
    const nextProvider = stripeSecret ? 'stripe' : isProduction() ? null : 'development'
    if (!nextProvider) {
      throw new AppError('PAYMENT_NOT_CONFIGURED', 'Card payment is not configured yet. Pay by PayShap, bank transfer or cash instead.')
    }
    await db.query(`UPDATE payments SET status = 'cancelled' WHERE id = $1 AND status = 'pending'`, [payment.id])
    payment = await insertPendingCharge(db, {
      userId: user.id,
      applicationId: payment.application_id,
      subjects: sanitiseSubjects(payment.subjects),
      amountCents: payment.amount_cents,
      provider: nextProvider,
      kind: payment.kind as 'renewal' | 'last_minute',
      periodIndex: payment.period_index,
      dueDate: payment.due_date ? String(payment.due_date).slice(0, 10) : null,
      chargeRef: payment.charge_ref,
    })
  }

  if (payment.provider !== 'stripe') {
    return {
      paymentId: payment.id,
      amountCents: payment.amount_cents,
      provider: 'development',
      checkoutUrl: null,
      dev: true,
    }
  }

  if (payment.checkout_url) {
    return {
      paymentId: payment.id,
      amountCents: payment.amount_cents,
      provider: 'stripe',
      checkoutUrl: payment.checkout_url,
      dev: false,
    }
  }

  const subjects = sanitiseSubjects(payment.subjects)
  const subjectLabel = subjects.map((slug) => SUBJECT_BY_SLUG[slug].name).join(' + ')
  const productName = payment.kind === 'last_minute'
    ? 'MP Academy — last-minute assignment help'
    : `MP Academy monthly renewal — ${subjectLabel}${payment.period_index ? ` (month ${payment.period_index + 1})` : ''}`

  try {
    const session = await createStripeCheckoutForCharge({ payment, email: user.email, productName })
    await db.query(`UPDATE payments SET provider_ref = $1, checkout_url = $2 WHERE id = $3`, [session.sessionId, session.url, payment.id])
    return { paymentId: payment.id, amountCents: payment.amount_cents, provider: 'stripe', checkoutUrl: session.url, dev: false }
  } catch (error) {
    if (error instanceof AppError) throw error
    console.error('[renewals] Stripe request failed:', error)
    await db.query(`UPDATE payments SET status = 'failed' WHERE id = $1 AND status = 'pending'`, [payment.id])
    throw new AppError('PAYMENT_START_FAILED', 'The secure payment page could not be opened. Please try again in a moment.')
  }
}

/** Records a PayShap, bank transfer or cash payment for a pending renewal or last-minute charge. */
export async function submitChargeManual(input: {
  paymentId: string
  method: ManualPaymentMethod
  reference: string
  note?: string
}): Promise<{ paymentId: string; status: 'pending' }> {
  const user = await requireStudent()
  const db = await getDb()
  const limit = await consumeRateLimit(db, `manualcharge:${user.id}`, 30, 60 * 60 * 1000)
  if (!limit.allowed) throw new AppError('RATE_LIMITED', 'Too many payment submissions. Please wait a little and try again.')

  const method = MANUAL_PAYMENT_METHODS.find((item) => item.value === input.method)?.value
  if (!method) throw new AppError('INVALID_METHOD', 'Choose PayShap, bank transfer or cash.')
  const reference = input.reference.trim().slice(0, 80)
  if (reference.length < 2) {
    throw new AppError('INVALID_REFERENCE', 'Enter the student ID or referral code you used as your payment reference.')
  }
  const note = (input.note ?? '').trim().slice(0, 300) || null

  const payment = await db.one<PaymentRow>(`SELECT * FROM payments WHERE id = $1 AND user_id = $2`, [input.paymentId, user.id])
  if (!payment) throw new AppError('NOT_FOUND', 'That payment could not be found.')
  if (payment.kind !== 'renewal' && payment.kind !== 'last_minute') {
    throw new AppError('INVALID_PROVIDER', 'Use the programme payment form for your application fee.')
  }
  if (payment.status === 'paid') throw new AppError('ALREADY_PAID', 'This payment is already paid.')
  if (payment.status !== 'pending') throw new AppError('INVALID_STATE', 'This charge is no longer awaiting payment.')

  await db.query(
    `UPDATE payments
     SET provider = 'manual', manual_method = $1, payment_reference = $2, payer_note = $3, checkout_url = NULL, provider_ref = NULL
     WHERE id = $4 AND status = 'pending'`,
    [method, reference, note, payment.id],
  )
  return { paymentId: payment.id, status: 'pending' }
}
