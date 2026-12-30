import { BILLING_RULES } from './constants'

const SA_TIME_ZONE = 'Africa/Johannesburg'
const DAY_MS = 24 * 60 * 60 * 1000

export type RenewalScheduleEntry = {
  periodIndex: number
  periodStart: string
  dueDate: string
  amountCents: number
  escalationSteps: number
}

export type EscalationTier = {
  steps: number
  monthsFrom: number
  monthsTo: number
  amountCents: number
  startsOn: string
  endsOn: string
}

export type RenewalPaymentState = 'paid' | 'pending' | 'overdue' | 'due_soon' | 'upcoming'

function pad(value: number): string {
  return String(value).padStart(2, '0')
}

function parseDateOnly(date: string): { year: number; month: number; day: number } {
  const [year, month, day] = date.split('-').map(Number)
  if (!year || !month || !day) throw new Error(`Invalid date: ${date}`)
  return { year, month, day }
}

/** Calendar date in South Africa (YYYY-MM-DD) for a timestamp or Date. */
export function dateOnlyInSouthAfrica(value: Date | string): string {
  const date = value instanceof Date ? value : new Date(value)
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: SA_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const year = parts.find((part) => part.type === 'year')?.value ?? '1970'
  const month = parts.find((part) => part.type === 'month')?.value ?? '01'
  const day = parts.find((part) => part.type === 'day')?.value ?? '01'
  return `${year}-${month}-${day}`
}

export function addDaysToDate(date: string, days: number): string {
  const { year, month, day } = parseDateOnly(date)
  const next = new Date(Date.UTC(year, month - 1, day) + days * DAY_MS)
  return `${next.getUTCFullYear()}-${pad(next.getUTCMonth() + 1)}-${pad(next.getUTCDate())}`
}

/** Adds calendar months, clamping the day to the end of shorter months (31 Jan + 1 month = 28/29 Feb). */
export function addMonthsClamped(date: string, months: number): string {
  const { year, month, day } = parseDateOnly(date)
  const totalMonths = year * 12 + (month - 1) + months
  const nextYear = Math.floor(totalMonths / 12)
  const nextMonth = (totalMonths % 12) + 1
  const lastDay = new Date(Date.UTC(nextYear, nextMonth, 0)).getUTCDate()
  return `${nextYear}-${pad(nextMonth)}-${pad(Math.min(day, lastDay))}`
}

export function daysBetweenDates(from: string, to: string): number {
  const a = parseDateOnly(from)
  const b = parseDateOnly(to)
  return Math.round((Date.UTC(b.year, b.month - 1, b.day) - Date.UTC(a.year, a.month - 1, a.day)) / DAY_MS)
}

export function monthsBetweenDates(from: string, to: string): number {
  const a = parseDateOnly(from)
  const b = parseDateOnly(to)
  let months = (b.year - a.year) * 12 + (b.month - a.month)
  if (b.day < a.day) months -= 1
  return Math.max(0, months)
}

function roundToRandCents(cents: number): number {
  return Math.round(cents / 100) * 100
}

/** Each completed 3-month block adds a 15% increase, compounded on the rounded monthly fee. */
export function escalationStepForPeriod(periodIndex: number): number {
  if (periodIndex <= 0) return 0
  return Math.floor(periodIndex / BILLING_RULES.increaseEveryMonths)
}

export function monthlyAmountCents(baseAmountCents: number, periodIndex: number): number {
  const increasePercent = Math.round(BILLING_RULES.increaseRate * 100)
  let amount = roundToRandCents(baseAmountCents)
  const steps = escalationStepForPeriod(periodIndex)
  for (let step = 0; step < steps; step += 1) {
    // Integer percentage maths avoids float drift on exact half-rand results (e.g. 490 × 1.15 = 563.5).
    amount = roundToRandCents(Math.round((amount * (100 + increasePercent)) / 100))
  }
  return amount
}

/**
 * Renewal periods start at index 1 (the second month of the programme; the initial programme
 * payment covers month 1). The due date is the same day each month as the first payment,
 * clamped to the end of shorter months.
 */
export function renewalEntryForPeriod(anchorDate: string, baseAmountCents: number, periodIndex: number): RenewalScheduleEntry {
  const dueDate = addMonthsClamped(anchorDate, periodIndex * BILLING_RULES.renewalEveryMonths)
  return {
    periodIndex,
    periodStart: dueDate,
    dueDate,
    amountCents: monthlyAmountCents(baseAmountCents, periodIndex),
    escalationSteps: escalationStepForPeriod(periodIndex),
  }
}

export function buildRenewalSchedule(
  anchorDate: string,
  baseAmountCents: number,
  fromPeriod: number,
  count: number,
): RenewalScheduleEntry[] {
  return Array.from({ length: count }, (_, index) =>
    renewalEntryForPeriod(anchorDate, baseAmountCents, fromPeriod + index),
  )
}

export function reminderDateFor(dueDate: string): string {
  return addDaysToDate(dueDate, -BILLING_RULES.reminderDaysBefore)
}

/** True once today has reached the reminder date (3 days before the due date). */
export function reminderIsDue(dueDate: string, today: string): boolean {
  return daysBetweenDates(reminderDateFor(dueDate), today) >= 0
}

export function renewalPaymentState(input: {
  dueDate: string
  today: string
  paid: boolean
  pending: boolean
}): RenewalPaymentState {
  if (input.paid) return 'paid'
  if (input.pending) return 'pending'
  const daysUntilDue = daysBetweenDates(input.today, input.dueDate)
  if (daysUntilDue < 0) return 'overdue'
  if (daysUntilDue <= BILLING_RULES.reminderDaysBefore) return 'due_soon'
  return 'upcoming'
}

/** The first tier starts on the programme start date; each later tier covers the next 3 months. */
export function buildEscalationLadder(anchorDate: string, baseAmountCents: number, tiers = 4): EscalationTier[] {
  return Array.from({ length: tiers }, (_, steps) => {
    const monthsFrom = steps * BILLING_RULES.increaseEveryMonths + 1
    const monthsTo = monthsFrom + BILLING_RULES.increaseEveryMonths - 1
    const startsOn = addMonthsClamped(anchorDate, monthsFrom - 1)
    const endsOn = addDaysToDate(addMonthsClamped(anchorDate, monthsTo), -1)
    return {
      steps,
      monthsFrom,
      monthsTo,
      amountCents: monthlyAmountCents(baseAmountCents, monthsFrom - 1),
      startsOn,
      endsOn,
    }
  })
}

/**
 * Last-minute assignment help costs R23.00 per request and only applies when the school work is
 * due within the next 24 hours. Work further out is handled through the normal tutor chat.
 */
export function classifyLastMinuteHelp(dueAt: Date | string, now: Date = new Date()): {
  lastMinute: boolean
  feeCents: number
  hoursUntilDue: number
} {
  const due = dueAt instanceof Date ? dueAt : new Date(dueAt)
  const hoursUntilDue = (due.getTime() - now.getTime()) / (60 * 60 * 1000)
  return {
    lastMinute: hoursUntilDue <= BILLING_RULES.lastMinuteWindowHours,
    feeCents: BILLING_RULES.lastMinuteHelpFeeZar * 100,
    hoursUntilDue,
  }
}

export function nextUnpaidPeriodIndex(paidPeriods: ReadonlySet<number>): number {
  let index = 1
  while (paidPeriods.has(index)) index += 1
  return index
}
