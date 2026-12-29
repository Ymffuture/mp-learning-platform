import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { CheckCircle2, ShieldCheck } from 'lucide-react'
import { Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { STATUS_LABELS, SUBJECT_BY_SLUG, formatZar, type ApplicationStatus } from '@/lib/constants'
import { formatDateTime } from '@/lib/format'
import { requireAdminRoute } from '@/lib/guards'
import { adminListPaymentsFn } from '@/server/payment.functions'

export const Route = createFileRoute('/admin/payments')({
  head: () => ({
    meta: [
      { title: 'Payments | MP Academy Admin' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  beforeLoad: requireAdminRoute,
  loader: ({ context }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['admin-payments'],
      queryFn: () => adminListPaymentsFn(),
    }),
  component: AdminPaymentsPage,
})

function AdminPaymentsPage() {
  const fetchPayments = useServerFn(adminListPaymentsFn)
  const { data: result } = useSuspenseQuery({ queryKey: ['admin-payments'], queryFn: () => fetchPayments() })

  if (!result.ok) {
    return (
      <PageShell>
        <PageHeader eyebrow="Admin workspace" title="Payments" />
        <Notice tone="danger" title="Could not load payments">{result.error}</Notice>
      </PageShell>
    )
  }

  const payments = result.data.payments
  const paid = payments.filter((payment) => payment.status === 'paid')
  const pending = payments.filter((payment) => payment.status === 'pending')
  const unpaid = payments.filter((payment) => payment.status === 'failed' || payment.status === 'cancelled')
  const verifiedTotalCents = paid.reduce((sum, payment) => sum + payment.amountCents, 0)

  return (
    <PageShell>
      <PageHeader
        eyebrow="Admin workspace · Finance"
        title="Payments"
        description="A read-only ledger of payment records. Payments become “paid” only after a signed provider notification has been verified against the server-stored amount and currency — staff cannot mark a payment as paid from this page."
      />

      <div className="mt-7 grid gap-px border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
        <Summary label="Verified payments" value={String(paid.length)} note="Signed webhook accepted" tone="teal" icon={<ShieldCheck size={17} aria-hidden="true" />} />
        <Summary label="Verified total" value={formatZar(verifiedTotalCents / 100)} note="All time, ZAR" tone="teal" />
        <Summary label="Pending" value={String(pending.length)} note="Awaiting provider confirmation" tone="gold" />
        <Summary label="Failed or cancelled" value={String(unpaid.length)} note="Not paid" />
      </div>

      <section className="panel mt-6 overflow-hidden" aria-labelledby="payments-ledger-heading">
        <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <div>
            <p className="eyebrow">Transaction ledger</p>
            <h2 id="payments-ledger-heading" className="mt-1 font-display text-base font-semibold">All payment records</h2>
          </div>
          <span className="text-xs font-medium text-[#63798b]">{payments.length} records</span>
        </div>

        {payments.length === 0 ? (
          <div className="p-6 sm:p-8">
            <p className="font-display font-semibold text-navy">No payments yet.</p>
            <p className="mt-1 text-sm leading-relaxed text-[#52697c]">Payment records appear here as soon as a learner starts a payment for a submitted application.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="table-clean min-w-[960px]">
              <thead>
                <tr>
                  <th>Created</th>
                  <th>Applicant</th>
                  <th>Subjects</th>
                  <th>Amount</th>
                  <th>Provider</th>
                  <th>Application</th>
                  <th>Payment</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td className="whitespace-nowrap text-sm">
                      {formatDateTime(payment.createdAt)}
                      {payment.paidAt && <span className="mt-0.5 block text-xs text-[#63798b]">Paid {formatDateTime(payment.paidAt)}</span>}
                    </td>
                    <td className="text-sm">{payment.applicantEmail}</td>
                    <td className="text-sm">{payment.subjects.map((slug) => SUBJECT_BY_SLUG[slug].shortName).join(' + ')}</td>
                    <td className="whitespace-nowrap font-display text-sm font-semibold text-navy">{formatZar(payment.amountCents / 100)}</td>
                    <td className="text-sm">{payment.provider === 'stripe' ? 'Stripe Checkout' : payment.provider === 'development' ? 'Development simulator' : 'Provider'}</td>
                    <td>
                      <span className="tag">{STATUS_LABELS[payment.applicationStatus as ApplicationStatus] ?? payment.applicationStatus}</span>
                    </td>
                    <td>
                      <span className={payment.status === 'paid' ? 'tag tag-teal' : payment.status === 'pending' ? 'tag tag-gold' : 'tag tag-red'}>
                        {payment.status === 'paid' && <CheckCircle2 size={12} aria-hidden="true" />}
                        {payment.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="mt-6">
        <Notice tone="info" title="How a payment becomes verified">
          The payment provider signs each notification. Our webhook verifies that signature and timestamp, checks that the event belongs to the same provider and — where applicable — the same checkout session, and confirms that the amount in cents and the currency (ZAR) exactly match the server-stored payment. Only then is the record updated to “paid”, once and idempotently.
        </Notice>
      </div>
    </PageShell>
  )
}

function Summary({
  label,
  value,
  note,
  tone = 'navy',
  icon,
}: {
  label: string
  value: string
  note: string
  tone?: 'navy' | 'teal' | 'gold'
  icon?: React.ReactNode
}) {
  return (
    <div className="bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-[#63798b]">{label}</p>
        {icon && <span className="flex h-7 w-7 flex-none items-center justify-center border border-teal/30 bg-[#e9f5f3] text-teal-deep">{icon}</span>}
      </div>
      <p className={`mt-2 font-display text-2xl font-semibold ${tone === 'teal' ? 'text-teal-deep' : tone === 'gold' ? 'text-[#765417]' : 'text-navy'}`}>{value}</p>
      <p className="mt-1 text-xs text-[#63798b]">{note}</p>
    </div>
  )
}
