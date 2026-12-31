import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { CalendarClock, MailCheck, TrendingUp } from 'lucide-react'
import { BILLING_RULES, formatZar } from '@/lib/constants'
import { formatDate } from '@/lib/format'
import { getRenewalOverviewFn } from '@/server/renewal.functions'

function dateAtNoon(date: string): string {
  return `${date}T12:00:00+02:00`
}

/**
 * Profile fee schedule: monthly renewal date, the one-off 15% increase new students get after
 * 3 months, and the email reminder sent 3 days before each payment. Figures come from the server.
 */
export function FeeSchedulePanel({ enabled }: { enabled: boolean }) {
  const fetchRenewal = useServerFn(getRenewalOverviewFn)
  const { data: result, isPending } = useQuery({
    queryKey: ['renewal-overview'],
    queryFn: () => fetchRenewal(),
    enabled,
    staleTime: 0,
  })
  const overview = result && result.ok ? result.data : null
  const reminderDays = overview?.rules.reminderDaysBefore ?? BILLING_RULES.reminderDaysBefore
  const increaseAfter = overview?.rules.increaseAfterMonths ?? BILLING_RULES.increaseAfterMonths
  const increaseRate = overview?.rules.increaseRatePercent ?? Math.round(BILLING_RULES.increaseRate * 100)
  const policyStartsOn = overview?.rules.increasePolicyStartsOn ?? BILLING_RULES.increasePolicyStartsOn

  if (!enabled) return null

  const nextIncrease = overview?.nextIncrease ?? null
  const nextDue = overview?.nextDue ?? null
  const renewalDay = overview?.anchorDate ? Number(overview.anchorDate.slice(8, 10)) : null

  return (
    <section className="panel mt-6 overflow-hidden" aria-labelledby="profile-fees-heading">
      <div className="flex items-start gap-3 border-b border-line p-5 sm:p-6">
        <span className="flex h-10 w-10 flex-none items-center justify-center border border-line bg-paper text-teal-deep" aria-hidden="true">
          <TrendingUp size={18} />
        </span>
        <div>
          <p className="eyebrow">Fees &amp; increases</p>
          <h2 id="profile-fees-heading" className="mt-1 text-xl font-semibold">Your monthly fee</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#4f6679]">
            {overview?.increasePolicy === 'grandfathered'
              ? `Your programme fee renews every month on your payment date and stays fixed — no further increases. We email you a reminder ${reminderDays} days before every payment.`
              : `Your programme fee renews every month on your payment date. New students pay the starting fee for ${increaseAfter} months, then a one-off ${increaseRate}% increase that stays fixed. We email you a reminder ${reminderDays} days before every payment.`}
          </p>
        </div>
      </div>

      {isPending && enabled ? (
        <div className="p-5 sm:p-6">
          <p className="text-sm text-[#52697c]">Loading your fee schedule…</p>
        </div>
      ) : !overview?.hasProgramme ? (
        <div className="p-5 sm:p-6">
          <p className="font-display text-sm font-semibold text-navy">Your schedule appears after your first payment.</p>
          <p className="mt-1 text-sm leading-relaxed text-[#52697c]">
            Once your programme payment is verified, your monthly renewal date and {increaseRate}% increase schedule are
            shown here automatically.
          </p>
          <Link to="/account/payments" className="btn btn-secondary btn-sm mt-4">
            <span>Go to payments</span>
            <span className="btn-chevron" aria-hidden="true">→</span>
          </Link>
        </div>
      ) : (
        <>
          <div className="grid gap-px border-b border-line bg-line sm:grid-cols-3">
            <div className="bg-white p-5">
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-[#63798b]">Current monthly fee</p>
              <p className="mt-2 font-display text-2xl font-semibold text-navy">
                {formatZar(overview.currentAmountCents / 100)}
              </p>
              <p className="mt-1 text-xs text-[#63798b]">
                {renewalDay ? `Renews on day ${renewalDay} each month (or the last day of shorter months).` : 'Renews monthly.'}
              </p>
            </div>
            <div className="bg-white p-5">
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-[#63798b]">Next increase</p>
              {nextIncrease ? (
                <>
                  <p className="mt-2 font-display text-2xl font-semibold text-navy">+{increaseRate}%</p>
                  <p className="mt-1 text-xs text-[#63798b]">
                    Once on {formatDate(dateAtNoon(nextIncrease.date))}: {formatZar(nextIncrease.currentAmountCents / 100)} →{' '}
                    <strong className="text-navy">{formatZar(nextIncrease.amountCents / 100)}</strong>, then fixed
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-[#63798b]">
                  {overview.increasePolicy === 'grandfathered'
                    ? `None — you keep the fee you are on (${formatZar(overview.currentAmountCents / 100)}).`
                    : `None — the one-off increase is applied and your fee stays at ${formatZar(overview.currentAmountCents / 100)}.`}
                </p>
              )}
            </div>
            <div className="bg-white p-5">
              <p className="text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-[#63798b]">Next payment</p>
              {nextDue ? (
                <>
                  <p className="mt-2 font-display text-2xl font-semibold text-navy">{formatZar(nextDue.amountCents / 100)}</p>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-[#63798b]">
                    <MailCheck size={13} className="flex-none text-teal-deep" aria-hidden="true" />
                    Due {formatDate(dateAtNoon(nextDue.dueDate))} · reminder {formatDate(dateAtNoon(nextDue.reminderDate))}
                  </p>
                </>
              ) : (
                <p className="mt-2 text-sm text-[#63798b]">All renewal months are paid.</p>
              )}
            </div>
          </div>

          <div className="p-5 sm:p-6">
            <p className="eyebrow flex items-center gap-2">
              <CalendarClock size={14} aria-hidden="true" /> Fee schedule
            </p>
            <div className="mt-3 overflow-x-auto">
              <table className="table-clean min-w-[520px]">
                <thead>
                  <tr>
                    <th>Programme months</th>
                    <th>Dates</th>
                    <th>Monthly fee</th>
                    <th>Change</th>
                  </tr>
                </thead>
                <tbody>
                  {overview.ladder.map((tier) => (
                    <tr key={tier.steps}>
                      <td className="text-sm font-medium text-navy">
                        {tier.monthsTo === null ? `Months ${tier.monthsFrom}+` : `Months ${tier.monthsFrom}–${tier.monthsTo}`}
                      </td>
                      <td className="text-sm">
                        {tier.endsOn === null
                          ? `From ${formatDate(dateAtNoon(tier.startsOn))}`
                          : `${formatDate(dateAtNoon(tier.startsOn))} – ${formatDate(dateAtNoon(tier.endsOn))}`}
                      </td>
                      <td className="whitespace-nowrap font-display text-sm font-semibold text-navy">
                        {formatZar(tier.amountCents / 100)}
                      </td>
                      <td>
                        <span className={tier.steps === 0 ? 'tag' : 'tag tag-gold'}>
                          {tier.steps === 0
                            ? tier.monthsTo === null ? 'Fixed fee' : 'Starting fee'
                            : tier.monthsTo === null ? `+${increaseRate}% then fixed` : `+${increaseRate}%`}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="max-w-xl text-xs leading-relaxed text-[#63798b]">
                {overview.increasePolicy === 'grandfathered'
                  ? `You started before ${formatDate(dateAtNoon(policyStartsOn))}, so your monthly fee stays at ${formatZar(overview.currentAmountCents / 100)} with no further increases.`
                  : `The ${increaseRate}% increase applies once, ${increaseAfter} months after your first programme payment, and your fee then stays fixed. Students who started before ${formatDate(dateAtNoon(policyStartsOn))} keep the fee they are on.`}{' '}
                Reminder emails go out {reminderDays} days before each payment date.
              </p>
              <Link to="/account/payments" className="btn btn-secondary btn-sm">
                <span>View payment schedule</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            </div>
          </div>
        </>
      )}
    </section>
  )
}
