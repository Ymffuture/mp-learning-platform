import { describe, expect, it } from 'vitest'
import {
  addDaysToDate,
  addMonthsClamped,
  buildEscalationLadder,
  buildRenewalSchedule,
  classifyLastMinuteHelp,
  daysBetweenDates,
  escalationStepForPeriod,
  monthlyAmountCents,
  monthsBetweenDates,
  nextUnpaidPeriodIndex,
  reminderDateFor,
  reminderIsDue,
  renewalPaymentState,
} from '@/lib/billing'

const R = (rand: number) => rand * 100

describe('monthly renewal schedule', () => {
  it('renews on the same day each month from the first payment', () => {
    const schedule = buildRenewalSchedule('2026-01-15', R(370), 1, 4)
    expect(schedule.map((entry) => entry.dueDate)).toEqual([
      '2026-02-15',
      '2026-03-15',
      '2026-04-15',
      '2026-05-15',
    ])
    expect(schedule.map((entry) => entry.periodIndex)).toEqual([1, 2, 3, 4])
  })

  it('clamps month-end payment dates to shorter months', () => {
    expect(addMonthsClamped('2026-01-31', 1)).toBe('2026-02-28')
    expect(addMonthsClamped('2028-01-31', 1)).toBe('2028-02-29')
    expect(addMonthsClamped('2026-03-31', 1)).toBe('2026-04-30')
    expect(addMonthsClamped('2026-01-31', 2)).toBe('2026-03-31')
  })

  it('keeps the original day after a clamped month', () => {
    const schedule = buildRenewalSchedule('2026-01-31', R(370), 1, 3)
    expect(schedule.map((entry) => entry.dueDate)).toEqual(['2026-02-28', '2026-03-31', '2026-04-30'])
  })
})

describe('15% fee increase every 3 months', () => {
  it('applies the first increase on month 4 (period index 3)', () => {
    expect(escalationStepForPeriod(0)).toBe(0)
    expect(escalationStepForPeriod(2)).toBe(0)
    expect(escalationStepForPeriod(3)).toBe(1)
    expect(escalationStepForPeriod(5)).toBe(1)
    expect(escalationStepForPeriod(6)).toBe(2)
  })

  it('compounds 15% increases on the rounded monthly fee', () => {
    expect(monthlyAmountCents(R(370), 0)).toBe(R(370))
    expect(monthlyAmountCents(R(370), 1)).toBe(R(370))
    expect(monthlyAmountCents(R(370), 2)).toBe(R(370))
    expect(monthlyAmountCents(R(370), 3)).toBe(R(426))
    expect(monthlyAmountCents(R(370), 6)).toBe(R(490))
    expect(monthlyAmountCents(R(370), 9)).toBe(R(564))
  })

  it('builds escalation tiers with start and end dates', () => {
    const ladder = buildEscalationLadder('2026-01-15', R(370), 3)
    expect(ladder).toEqual([
      { steps: 0, monthsFrom: 1, monthsTo: 3, amountCents: R(370), startsOn: '2026-01-15', endsOn: '2026-04-14' },
      { steps: 1, monthsFrom: 4, monthsTo: 6, amountCents: R(426), startsOn: '2026-04-15', endsOn: '2026-07-14' },
      { steps: 2, monthsFrom: 7, monthsTo: 9, amountCents: R(490), startsOn: '2026-07-15', endsOn: '2026-10-14' },
    ])
  })

  it('applies to new students three months after their own first programme payment', () => {
    const start = '2026-12-30'
    const ladder = buildEscalationLadder(start, R(370), 2)
    expect(ladder).toEqual([
      { steps: 0, monthsFrom: 1, monthsTo: 3, amountCents: R(370), startsOn: '2026-12-30', endsOn: '2027-03-29' },
      { steps: 1, monthsFrom: 4, monthsTo: 6, amountCents: R(426), startsOn: '2027-03-30', endsOn: '2027-06-29' },
    ])
    // Renewals for a learner who joins today: months 1-3 stay at base, the month 4 renewal is +15%.
    expect(buildRenewalSchedule(start, R(370), 1, 4).map((entry) => entry.amountCents)).toEqual([
      R(370),
      R(370),
      R(426),
      R(426),
    ])
  })

  it('finds the current programme month from the start date', () => {
    expect(monthsBetweenDates('2026-01-15', '2026-01-14')).toBe(0)
    expect(monthsBetweenDates('2026-01-15', '2026-01-15')).toBe(0)
    expect(monthsBetweenDates('2026-01-15', '2026-04-14')).toBe(2)
    expect(monthsBetweenDates('2026-01-15', '2026-04-15')).toBe(3)
    expect(monthsBetweenDates('2026-01-31', '2026-02-28')).toBe(0)
    expect(monthsBetweenDates('2026-01-31', '2026-03-31')).toBe(2)
  })
})

describe('payment reminder 3 days before payment', () => {
  it('sets the reminder date three days before the due date', () => {
    expect(reminderDateFor('2026-03-15')).toBe('2026-03-12')
    expect(daysBetweenDates('2026-03-12', '2026-03-15')).toBe(3)
  })

  it('triggers only from the reminder date onwards', () => {
    expect(reminderIsDue('2026-03-15', '2026-03-11')).toBe(false)
    expect(reminderIsDue('2026-03-15', '2026-03-12')).toBe(true)
    expect(reminderIsDue('2026-03-15', '2026-03-14')).toBe(true)
    expect(reminderIsDue('2026-03-15', '2026-03-20')).toBe(true)
  })

  it('handles month boundaries for reminder dates', () => {
    expect(addDaysToDate('2026-03-01', -3)).toBe('2026-02-26')
  })
})

describe('renewal status', () => {
  it('marks paid, pending, due soon and overdue periods', () => {
    expect(renewalPaymentState({ dueDate: '2026-03-15', today: '2026-03-01', paid: true, pending: false })).toBe('paid')
    expect(renewalPaymentState({ dueDate: '2026-03-15', today: '2026-03-01', paid: false, pending: true })).toBe('pending')
    expect(renewalPaymentState({ dueDate: '2026-03-15', today: '2026-03-01', paid: false, pending: false })).toBe('upcoming')
    expect(renewalPaymentState({ dueDate: '2026-03-15', today: '2026-03-12', paid: false, pending: false })).toBe('due_soon')
    expect(renewalPaymentState({ dueDate: '2026-03-15', today: '2026-03-16', paid: false, pending: false })).toBe('overdue')
    expect(renewalPaymentState({ dueDate: '2026-03-15', today: '2026-03-20', paid: false, pending: true })).toBe('pending')
  })

  it('finds the next unpaid renewal month', () => {
    expect(nextUnpaidPeriodIndex(new Set())).toBe(1)
    expect(nextUnpaidPeriodIndex(new Set([1, 2]))).toBe(3)
    expect(nextUnpaidPeriodIndex(new Set([1, 3]))).toBe(2)
  })
})

describe('last-minute assignment help fee', () => {
  const now = new Date('2026-03-10T10:00:00+02:00')

  it('charges R23.00 when school work is due within 24 hours', () => {
    expect(classifyLastMinuteHelp('2026-03-10T18:00:00+02:00', now)).toMatchObject({ lastMinute: true, feeCents: R(23) })
    expect(classifyLastMinuteHelp('2026-03-11T09:59:00+02:00', now)).toMatchObject({ lastMinute: true, feeCents: R(23) })
  })

  it('does not charge when work is due more than 24 hours away', () => {
    expect(classifyLastMinuteHelp('2026-03-11T10:01:00+02:00', now).lastMinute).toBe(false)
    expect(classifyLastMinuteHelp('2026-03-15T10:00:00+02:00', now).lastMinute).toBe(false)
  })
})
