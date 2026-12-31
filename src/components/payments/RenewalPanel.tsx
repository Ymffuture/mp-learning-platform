import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { CalendarClock, MailCheck, TrendingUp } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/PageHeader'
import { formatZar } from '@/lib/constants'
import { formatDate, formatDateTime } from '@/lib/format'
import type { RenewalOverview, RenewalPeriodView } from '@/server/renewal.server'
import { createRenewalChargeFn } from '@/server/renewal.functions'
import { ChargePaymentActions } from './ChargePaymentActions'

function dateAtNoon(date: string): string {
  return `${date}T12:00:00+02:00`
}

function statusTag(item: RenewalPeriodView): { label: string; className: string } {
  if (item.status === 'paid') return { label: 'Paid', className: 'tag tag-teal' }
  if (item.status === 'pending') return { label: 'Payment pending', className: 'tag tag-gold' }
  if (item.status === 'overdue') {
    const days = Math.abs(item.daysUntilDue)
    return { label: `Overdue by ${days} day${days === 1 ? '' : 's'}`, className: 'tag tag-red' }
  }
  if (item.status === 'due_soon') {
    if (item.daysUntilDue === 0) return { label: 'Due today', className: 'tag tag-gold' }
    return { label: `Due in ${item.daysUntilDue} day${item.daysUntilDue === 1 ? '' : 's'}`, className: 'tag tag-gold' }
  }
  return { label: `Due in ${item.daysUntilDue} days`, className: 'tag' }
}

function dueSummary(item: RenewalPeriodView): string {
  if (item.status === 'paid') return item.paidAt ? `Paid on ${formatDate(item.paidAt)}` : 'Paid'
  if (item.status === 'pending') return 'A payment for this month is in progress and awaiting confirmation.'
  if (item.daysUntilDue < 0) {
    const days = Math.abs(item.daysUntilDue)
    return `This payment is overdue by ${days} day${days === 1 ? '' : 's'}. Pay it to keep your programme active.`
  }
  if (item.daysUntilDue === 0) return 'This payment is due today.'
  return `This payment is due in ${item.daysUntilDue} day${item.daysUntilDue === 1 ? '' : 's'}.`
}

/**
 * Monthly programme renewal: the next payment, the 3-day email reminder, and the one-off 15%
 * increase new students get after three months. Every amount comes from the server schedule.
 */
export function RenewalPanel({
  overview,
  studentReference,
}: {
  overview: RenewalOverview | null
  studentReference?: string
}) {
  const queryClient = useQueryClient()
  const createCharge = useServerFn(createRenewalChargeFn)
  const [error, setError] = useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: (periodIndex: number) => createCharge({ data: { periodIndex } }),
    onSuccess: async (response) => {
      if (!response.ok) {
        setError(response.error)
        return
      }
      setError(null)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-payments'] }),
        queryClient.invalidateQueries({ queryKey: ['renewal-overview'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-payments'] }),
      ])
    },
    onError: () => setError('Could not start this renewal payment. Check your connection and try again.'),
  })

  if (!overview || !overview.hasProgramme || !overview.nextDue) return null

  const next = overview.nextDue
  const nextTag = statusTag(next)
  const pending = next.payment && next.payment.status === 'pending' ? next.payment : null
  const increase = overview.nextIncrease
  const rules = overview.rules

  return (
    <section className="panel mt-10 overflow-hidden" aria-labelledby="renewal-heading">
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-line px-5 py-5 sm:px-6">
        <div>
          <p className="eyebrow flex items-center gap-2">
            <CalendarClock size={14} aria-hidden="true" /> Monthly renewal
          </p>
          <h2 id="renewal-heading" className="mt-1 text-2xl font-semibold">Your programme renews every month.</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#52697c]">
            Your first payment covered month 1. From month 2, your fee renews on the same day each month. We email a
            reminder {rules.reminderDaysBefore} days before every payment date.
          </p>
        </div>
        <span className="tag">Server calculated</span>
      </div>

      <div className="grid gap-px bg-line sm:grid-cols-3">
        <div className="bg-white p-5">
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-[#63798b]">Next payment</p>
          <p className="mt-2 font-display text-3xl font-semibold text-navy">{formatZar(next.amountCents / 100)}</p>
          <p className="mt-1 text-sm text-[#52697c]">
            Month {next.periodIndex + 1} · due {formatDate(dateAtNoon(next.dueDate))}
          </p>
        </div>
        <div className="bg-white p-5">
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-[#63798b]">Email reminder</p>
          <p className="mt-2 flex items-center gap-2 font-display text-lg font-semibold text-navy">
            <MailCheck size={18} className="flex-none text-teal-deep" aria-hidden="true" />
            {next.reminderSentAt
              ? 'Sent'
              : `${rules.reminderDaysBefore} days before`}
          </p>
          <p className="mt-1 text-sm text-[#52697c]">
            {next.reminderSentAt
              ? `Reminded ${formatDateTime(next.reminderSentAt)} for ${formatDate(dateAtNoon(next.dueDate))}.`
              : `Scheduled for ${formatDate(dateAtNoon(next.reminderDate))}.`}
          </p>
        </div>
        <div className="bg-white p-5">
          <p className="text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-[#63798b]">Fee increase</p>
          <p className="mt-2 flex items-center gap-2 font-display text-lg font-semibold text-navy">
            <TrendingUp size={18} className="flex-none text-teal-deep" aria-hidden="true" />
            {overview.increasePolicy === 'one_off' && increase
              ? `One-off +${rules.increaseRatePercent}% after ${rules.increaseAfterMonths} months`
              : `Fixed at ${formatZar(overview.currentAmountCents / 100)}`}
          </p>
          {overview.increasePolicy === 'grandfathered' ? (
            <p className="mt-1 text-sm text-[#52697c]">No further increases — you keep the fee you are on.</p>
          ) : increase ? (
            <p className="mt-1 text-sm text-[#52697c]">
              Next on {formatDate(dateAtNoon(increase.date))}: {formatZar(increase.currentAmountCents / 100)} →{' '}
              <strong className="text-navy">{formatZar(increase.amountCents / 100)}</strong>, then fixed.
            </p>
          ) : (
            <p className="mt-1 text-sm text-[#52697c]">
              The one-off {rules.increaseRatePercent}% increase is applied — your fee stays the same from here on.
            </p>
          )}
        </div>
      </div>

      <div className="border-t border-line p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow">Month {next.periodIndex + 1}</p>
            <p className="mt-1 text-sm leading-relaxed text-[#456174]">{dueSummary(next)}</p>
          </div>
          <span className={`${nextTag.className} flex-none`}>{nextTag.label}</span>
        </div>

        {error && (
          <div className="mt-4">
            <Notice tone="danger" title="Renewal payment did not start">{error}</Notice>
          </div>
        )}

        {pending && pending.id ? (
          <div className="mt-5">
            <ChargePaymentActions
              key={pending.id}
              paymentId={pending.id}
              amountCents={pending.amountCents}
              provider={pending.provider}
              checkoutUrl={pending.checkoutUrl}
              manualMethod={pending.manualMethod}
              paymentReference={pending.paymentReference}
              payerNote={pending.payerNote}
              studentReference={studentReference}
            />
          </div>
        ) : (
          <div className="mt-5">
            <Button
              block
              loading={createMutation.isPending}
              onClick={() => {
                setError(null)
                createMutation.mutate(next.periodIndex)
              }}
            >
              <span>
                Pay {formatZar(next.amountCents / 100)} for month {next.periodIndex + 1}
              </span>
            </Button>
            <p className="mt-2 text-xs leading-relaxed text-[#63798b]">
              Pay by card, PayShap, bank transfer or cash. You pay one month at a time — the next month opens as soon as
              this one is paid.
            </p>
          </div>
        )}
      </div>

      <div className="border-t border-line px-5 py-5 sm:px-6">
        <p className="eyebrow">Upcoming schedule</p>
        <ul className="mt-3 divide-y divide-mist border-y border-line">
          {overview.schedule.map((item) => {
            const tag = statusTag(item)
            const isNext = item.periodIndex === next.periodIndex
            return (
              <li
                key={item.periodIndex}
                className={`flex flex-wrap items-center justify-between gap-3 py-3 text-sm ${isNext ? 'bg-[#f7fbfa]' : ''}`}
              >
                <span className="min-w-0 flex-1">
                  <span className="block font-medium text-navy">Month {item.periodIndex + 1}</span>
                  <span className="mt-0.5 block text-xs text-[#63798b]">
                    Due {formatDate(dateAtNoon(item.dueDate))}
                    {item.escalationSteps > 0
                      ? overview.increasePolicy === 'grandfathered'
                        ? ` · includes ${item.escalationSteps} × ${rules.increaseRatePercent}% increase`
                        : ` · includes the one-off ${rules.increaseRatePercent}% increase`
                      : ''}
                  </span>
                </span>
                <span className="font-display font-semibold text-navy">{formatZar(item.amountCents / 100)}</span>
                <span className={`${tag.className} flex-none`}>{tag.label}</span>
              </li>
            )
          })}
        </ul>
        <p className="mt-3 text-xs leading-relaxed text-[#63798b]">
          {overview.increasePolicy === 'grandfathered'
            ? `You started before the new fee rule, so your monthly fee stays at ${formatZar(overview.currentAmountCents / 100)} with no further increases.`
            : `Your first ${rules.increaseAfterMonths} months are charged at the base fee. On month ${rules.increaseAfterMonths + 1} — three months after your first programme payment — the fee rises by ${rules.increaseRatePercent}% once and then stays fixed. This one-off increase applies to students who start from ${formatDate(dateAtNoon(rules.increasePolicyStartsOn))}.`}{' '}
          The amount above is always what the server charges.
        </p>
      </div>
    </section>
  )
}
