import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { CheckCircle2, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/Field'
import { Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { STATUS_LABELS, SUBJECT_BY_SLUG, formatZar, manualPaymentMethodLabel, paymentKindLabel, paymentProviderLabel, type ApplicationStatus } from '@/lib/constants'
import { formatDateTime } from '@/lib/format'
import { requireAdminRoute } from '@/lib/guards'
import { adminListPaymentsFn, adminReviewManualPaymentFn } from '@/server/payment.functions'
import type { AdminPayment } from '@/server/payment.server'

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
  const manualQueue = pending.filter((payment) => payment.provider === 'manual')
  const unpaid = payments.filter((payment) => payment.status === 'failed' || payment.status === 'cancelled')
  const verifiedTotalCents = paid.reduce((sum, payment) => sum + payment.amountCents, 0)

  return (
    <PageShell>
      <PageHeader
        eyebrow="Admin workspace · Finance"
        title="Payments"
        description="Card payments become “paid” only after a signed provider notification is verified. PayShap, bank transfer and cash payments stay pending until an administrator approves them against money received and the student ID or referral code reference submitted by the learner."
      />

      <div className="mt-7 grid gap-px border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
        <Summary label="Verified payments" value={String(paid.length)} note="Card webhook or approved manual" tone="teal" icon={<ShieldCheck size={17} aria-hidden="true" />} />
        <Summary label="Verified total" value={formatZar(verifiedTotalCents / 100)} note="All time, ZAR" tone="teal" />
        <Summary label="Pending" value={String(pending.length)} note={manualQueue.length > 0 ? `${manualQueue.length} awaiting manual approval` : 'Awaiting payment confirmation'} tone="gold" />
        <Summary label="Failed or cancelled" value={String(unpaid.length)} note="Not paid" />
      </div>

      {manualQueue.length > 0 && (
        <section className="panel mt-6 overflow-hidden" aria-labelledby="manual-review-heading">
          <div className="border-b border-line px-5 py-4 sm:px-6">
            <p className="eyebrow">Manual payments</p>
            <h2 id="manual-review-heading" className="mt-1 font-display text-base font-semibold">Awaiting approval</h2>
            <p className="mt-2 max-w-3xl text-sm leading-relaxed text-[#52697c]">
              Check the GoTyme Bank account, PayShap notifications or cash receipt first. Approve only when the exact
              amount and the submitted reference (student ID or referral code) match money received. Approving marks the
              payment as paid so the application can move to review.
            </p>
          </div>
          <div>
            {manualQueue.map((payment) => (
              <ManualReviewCard key={payment.id} payment={payment} />
            ))}
          </div>
        </section>
      )}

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
          <>
            <ul className="divide-y divide-mist md:hidden">
              {payments.map((payment) => (
                <li key={payment.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-display text-sm font-semibold text-navy">{formatZar(payment.amountCents / 100)}</p>
                      <p className="mt-0.5 text-xs font-medium text-teal-deep">{paymentKindLabel(payment.kind, payment.periodIndex)}</p>
                      <p className="mt-0.5 break-words text-xs text-[#63798b]">{payment.applicantEmail}</p>
                    </div>
                    <span className={`${payment.status === 'paid' ? 'tag tag-teal' : payment.status === 'pending' ? 'tag tag-gold' : 'tag tag-red'} flex-none`}>
                      {payment.status === 'paid' && <CheckCircle2 size={12} aria-hidden="true" />}
                      {payment.status}
                    </span>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                    <div className="min-w-0">
                      <dt className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[#6b8092]">Method</dt>
                      <dd className="mt-1 break-words text-sm text-navy">
                        {paymentProviderLabel(payment.provider, payment.manualMethod)}
                        {payment.provider === 'manual' && payment.paymentReference && (
                          <span className="mt-0.5 block break-words font-mono text-xs text-[#63798b]">Ref {payment.paymentReference}</span>
                        )}
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[#6b8092]">Subjects</dt>
                      <dd className="mt-1 text-sm text-navy">{payment.subjects.map((slug) => SUBJECT_BY_SLUG[slug].shortName).join(' + ')}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[#6b8092]">Created</dt>
                      <dd className="mt-1 text-sm text-navy">{formatDateTime(payment.createdAt)}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[#6b8092]">Application</dt>
                      <dd className="mt-1">
                        <span className="tag">{STATUS_LABELS[payment.applicationStatus as ApplicationStatus] ?? payment.applicationStatus}</span>
                      </dd>
                    </div>
                  </dl>
                  {payment.provider === 'manual' && payment.payerNote && (
                    <p className="mt-2 break-words border-l-2 border-line pl-2.5 text-xs leading-relaxed text-[#52697c]">
                      <span className="font-medium text-navy">Learner note:</span> {payment.payerNote}
                    </p>
                  )}
                  {payment.provider === 'manual' && (payment.reviewedAt || payment.reviewNote) && (
                    <p className="mt-2 text-xs leading-relaxed text-[#63798b]">
                      {payment.status === 'paid' ? 'Approved' : 'Rejected'}
                      {payment.reviewedAt ? ` ${formatDateTime(payment.reviewedAt)}` : ''}
                      {payment.reviewerEmail ? ` by ${payment.reviewerEmail}` : ''}
                      {payment.reviewNote ? ` — ${payment.reviewNote}` : ''}
                    </p>
                  )}
                </li>
              ))}
            </ul>

            <div className="relative hidden overflow-x-auto md:block">
              <table className="table-clean min-w-[960px]">
                <thead>
                <tr>
                  <th>Created</th>
                  <th>Applicant</th>
                  <th>For</th>
                  <th>Subjects</th>
                  <th>Amount</th>
                  <th>Method</th>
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
                    <td className="text-sm">{paymentKindLabel(payment.kind, payment.periodIndex)}</td>
                      <td className="text-sm">{payment.subjects.map((slug) => SUBJECT_BY_SLUG[slug].shortName).join(' + ')}</td>
                      <td className="whitespace-nowrap font-display text-sm font-semibold text-navy">{formatZar(payment.amountCents / 100)}</td>
                      <td className="text-sm">
                        {paymentProviderLabel(payment.provider, payment.manualMethod)}
                        {payment.provider === 'manual' && payment.paymentReference && (
                          <span className="mt-0.5 block font-mono text-xs text-[#63798b]">Ref {payment.paymentReference}</span>
                        )}
                        {payment.provider === 'manual' && payment.payerNote && (
                          <span className="mt-0.5 block max-w-[240px] whitespace-normal text-xs text-[#63798b]">{payment.payerNote}</span>
                        )}
                      </td>
                      <td>
                        <span className="tag">{STATUS_LABELS[payment.applicationStatus as ApplicationStatus] ?? payment.applicationStatus}</span>
                      </td>
                      <td>
                        <span className={payment.status === 'paid' ? 'tag tag-teal' : payment.status === 'pending' ? 'tag tag-gold' : 'tag tag-red'}>
                          {payment.status === 'paid' && <CheckCircle2 size={12} aria-hidden="true" />}
                          {payment.status}
                        </span>
                        {payment.provider === 'manual' && (payment.reviewedAt || payment.reviewNote) && (
                          <span className="mt-1 block max-w-[240px] whitespace-normal text-xs text-[#63798b]">
                            {payment.status === 'paid' ? 'Approved' : 'Rejected'}
                            {payment.reviewedAt ? ` ${formatDateTime(payment.reviewedAt)}` : ''}
                            {payment.reviewerEmail ? ` by ${payment.reviewerEmail}` : ''}
                            {payment.reviewNote ? ` — ${payment.reviewNote}` : ''}
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <div className="mt-6">
        <Notice tone="info" title="How a payment becomes verified">
          Card payments: the payment provider signs each notification and our webhook verifies the signature, timestamp,
          provider, exact amount in cents and currency (ZAR) before marking the record paid. Manual payments: the learner
          submits the reference they used (student ID or referral code) and an administrator approves or rejects the
          payment here after checking the money received. Provider webhooks cannot settle a manual payment.
        </Notice>
      </div>
    </PageShell>
  )
}

function ManualReviewCard({ payment }: { payment: AdminPayment }) {
  const queryClient = useQueryClient()
  const reviewPayment = useServerFn(adminReviewManualPaymentFn)
  const [note, setNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: (decision: 'approve' | 'reject') =>
      reviewPayment({ data: { paymentId: payment.id, decision, note } }),
    onSuccess: async (response) => {
      if (!response.ok) {
        setError(response.error)
        return
      }
      setError(null)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-payments'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-applications'] }),
        queryClient.invalidateQueries({ queryKey: ['my-payments'] }),
        queryClient.invalidateQueries({ queryKey: ['application-status'] }),
      ])
    },
    onError: () => setError('Could not review this payment. Check your connection and try again.'),
  })

  const appReference = `MPA-${payment.applicationId.slice(0, 8).toUpperCase()}`
  const noteId = `manual-review-note-${payment.id}`

  return (
    <article className="border-t border-line px-5 py-5 first:border-t-0 sm:px-6" aria-label={`Manual payment from ${payment.applicantEmail}`}>
      <div className="grid gap-5 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="tag tag-gold">Awaiting approval</span>
            <span className="tag tag-navy">{paymentKindLabel(payment.kind, payment.periodIndex)}</span>
            <span className="tag">{manualPaymentMethodLabel(payment.manualMethod)}</span>
          </div>
          <p className="mt-3 font-display text-2xl font-semibold text-navy">{formatZar(payment.amountCents / 100)}</p>
          <p className="mt-0.5 text-sm text-[#52697c]">{payment.applicantEmail}</p>
          <dl className="mt-4 grid gap-x-6 gap-y-3 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-[#63798b]">Reference submitted</dt>
              <dd className="mt-0.5 break-words font-mono text-sm font-semibold text-navy">{payment.paymentReference || '—'}</dd>
            </div>
            <div>
              <dt className="text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-[#63798b]">Student / application</dt>
              <dd className="mt-0.5 font-mono text-sm font-semibold text-navy">{appReference}</dd>
            </div>
            <div>
              <dt className="text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-[#63798b]">Subjects</dt>
              <dd className="mt-0.5 text-navy">{payment.subjects.map((slug) => SUBJECT_BY_SLUG[slug].shortName).join(' + ')}</dd>
            </div>
            <div>
              <dt className="text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-[#63798b]">Submitted</dt>
              <dd className="mt-0.5 text-navy">{formatDateTime(payment.createdAt)}</dd>
            </div>
          </dl>
          {payment.payerNote && (
            <p className="mt-4 border-l-2 border-line pl-3 text-sm leading-relaxed text-[#52697c]">
              <span className="font-medium text-navy">Learner note:</span> {payment.payerNote}
            </p>
          )}
        </div>

        <div className="min-w-0">
          <TextField
            id={noteId}
            label="Approval note (optional)"
            value={note}
            maxLength={300}
            placeholder="Bank statement reference, or reason for rejecting"
            hint="Shown to the learner in their payment update email."
            onChange={(event) => setNote(event.target.value)}
          />
          {error && <p className="field-error mt-2" role="alert">{error}</p>}
          <div className="mt-4 flex flex-wrap gap-3">
            <Button
              size="sm"
              loading={mutation.isPending && mutation.variables === 'approve'}
              disabled={mutation.isPending || !payment.paymentReference}
              onClick={() => {
                setError(null)
                mutation.mutate('approve')
              }}
            >
              Approve payment
            </Button>
            <Button
              size="sm"
              variant="secondary"
              loading={mutation.isPending && mutation.variables === 'reject'}
              disabled={mutation.isPending}
              onClick={() => {
                setError(null)
                mutation.mutate('reject')
              }}
            >
              Reject
            </Button>
          </div>
          {!payment.paymentReference && (
            <p className="mt-3 text-xs leading-relaxed text-[#8c1d17]">This payment has no matching reference and cannot be approved.</p>
          )}
        </div>
      </div>
    </article>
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
