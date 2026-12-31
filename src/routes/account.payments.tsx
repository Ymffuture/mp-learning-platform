import { CopyReference } from '@/components/ui/CopyReference'
import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { CheckCircle2, CreditCard, ExternalLink, FlaskConical, ReceiptText, ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { EmptyState, Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { ManualPaymentPanel } from '@/components/payments/ManualPaymentPanel'
import { ChargePaymentActions } from '@/components/payments/ChargePaymentActions'
import { RenewalPanel } from '@/components/payments/RenewalPanel'
import { PAIR_PRICES, SUBJECT_BY_SLUG, SUBJECT_SLUGS, formatZar, manualPaymentMethodLabel, pairKey, paymentKindLabel, type SubjectSlug } from '@/lib/constants'
import { formatDateTime } from '@/lib/format'
import { requireStudentRoute } from '@/lib/guards'
import { getApplicationStatusFn } from '@/server/application.functions'
import { createPaymentIntentFn, listMyPaymentsFn, simulateDevPaymentFn } from '@/server/payment.functions'
import { getRenewalOverviewFn } from '@/server/renewal.functions'

export const Route = createFileRoute('/account/payments')({
  head: () => ({
    meta: [
      { title: 'Payments | MP Academy' },
      { name: 'description', content: 'Pay your MP Academy programme fee and view verified payment history.' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { paid?: string; cancelled?: string } => ({
    paid: typeof search.paid === 'string' ? search.paid : undefined,
    cancelled: typeof search.cancelled === 'string' ? search.cancelled : undefined,
  }),
  beforeLoad: requireStudentRoute,
  loader: async ({ context }) => {
    await Promise.all([
      context.queryClient.ensureQueryData({ queryKey: ['application-status'], queryFn: () => getApplicationStatusFn() }),
      context.queryClient.ensureQueryData({ queryKey: ['my-payments'], queryFn: () => listMyPaymentsFn() }),
      context.queryClient.ensureQueryData({ queryKey: ['renewal-overview'], queryFn: () => getRenewalOverviewFn() }),
    ])
  },
  component: PaymentsPage,
})

function PaymentsPage() {
  const search = Route.useSearch()
  const queryClient = useQueryClient()
  const fetchStatus = useServerFn(getApplicationStatusFn)
  const fetchPayments = useServerFn(listMyPaymentsFn)
  const fetchRenewal = useServerFn(getRenewalOverviewFn)
  const createIntent = useServerFn(createPaymentIntentFn)
  const simulatePayment = useServerFn(simulateDevPaymentFn)

  const { data: statusResult } = useSuspenseQuery({ queryKey: ['application-status'], queryFn: () => fetchStatus() })
  const { data: paymentsResult } = useSuspenseQuery({ queryKey: ['my-payments'], queryFn: () => fetchPayments() })
  const { data: renewalResult } = useSuspenseQuery({ queryKey: ['renewal-overview'], queryFn: () => fetchRenewal() })
  const [actionError, setActionError] = useState<string | null>(null)
  const [devPromptPaymentId, setDevPromptPaymentId] = useState<string | null>(null)
  const [simulateSuccess, setSimulateSuccess] = useState(false)

  const app = statusResult.ok ? statusResult.data : null
  const payments = paymentsResult.ok ? paymentsResult.data.payments : []
  const renewal = renewalResult.ok ? renewalResult.data : null
  const programmePayments = payments.filter((payment) => payment.kind === 'programme')
  const latestPayment = programmePayments[0] ?? null
  const paidPayment = programmePayments.find((payment) => payment.status === 'paid') ?? null
  const pendingDevPayment = programmePayments.find((payment) => payment.status === 'pending' && payment.provider === 'development') ?? null
  const pendingManualPayment = programmePayments.find((payment) => payment.status === 'pending' && payment.provider === 'manual') ?? null
  const helpCharges = payments.filter((payment) => payment.kind === 'last_minute' && payment.status === 'pending')
  const latestPaidPayment = [...payments]
    .filter((payment) => payment.status === 'paid')
    .sort((a, b) => new Date(b.paidAt ?? 0).getTime() - new Date(a.paidAt ?? 0).getTime())[0] ?? null
  const activeDevId = simulateSuccess ? null : (devPromptPaymentId ?? pendingDevPayment?.id ?? null)

  const intentMutation = useMutation({
    mutationFn: (applicationId: string) => createIntent({ data: { applicationId } }),
    onSuccess: async (response) => {
      if (!response.ok) {
        setActionError(response.error)
        return
      }
      setActionError(null)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-payments'] }),
        queryClient.invalidateQueries({ queryKey: ['application-status'] }),
      ])
      if (response.data.checkoutUrl) {
        window.location.assign(response.data.checkoutUrl)
      } else if (response.data.dev) {
        setSimulateSuccess(false)
        setDevPromptPaymentId(response.data.paymentId)
      }
    },
    onError: () => setActionError('Could not start the payment. Check your connection and try again.'),
  })

  const simulateMutation = useMutation({
    mutationFn: (paymentId: string) => simulatePayment({ data: { paymentId } }),
    onSuccess: async (response) => {
      if (!response.ok) {
        setActionError(response.error)
        return
      }
      setActionError(null)
      setSimulateSuccess(true)
      setDevPromptPaymentId(null)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-payments'] }),
        queryClient.invalidateQueries({ queryKey: ['renewal-overview'] }),
        queryClient.invalidateQueries({ queryKey: ['tutor-chat'] }),
        queryClient.invalidateQueries({ queryKey: ['application-status'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-payments'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-applications'] }),
      ])
    },
    onError: () => setActionError('The simulated payment notification could not be processed. Please try again.'),
  })

  const awaitingProvider = search.paid === '1' && app && app.state === 'submitted' && !paidPayment
  useEffect(() => {
    if (!awaitingProvider) return
    const interval = window.setInterval(() => {
      void queryClient.invalidateQueries({ queryKey: ['my-payments'] })
      void queryClient.invalidateQueries({ queryKey: ['application-status'] })
    }, 3500)
    return () => window.clearInterval(interval)
  }, [awaitingProvider, queryClient])

  const applicationStatus = app?.state ?? 'none'
  const canPay = applicationStatus === 'submitted' && app?.applicationId && !paidPayment
  const subjects = app?.subjectsChosen ?? []
  const amountDueCents = app?.amountDueCents ?? 0
  const busy = intentMutation.isPending || simulateMutation.isPending

  return (
    <PageShell>
      <PageHeader
        eyebrow="Payments"
        title="One clear fee. Verified before review."
        description="Your programme fee is calculated on the server from the subjects in your submitted application. Card payments are marked paid after a signed provider notification is verified; PayShap, bank transfer and cash payments are approved by admissions once your reference is matched to money received."
        actions={
          <Link to="/account/application" className="btn btn-secondary">
            <span>Application status</span>
            <span className="btn-chevron" aria-hidden="true">→</span>
          </Link>
        }
      />

      {search.cancelled === '1' && !paidPayment && (
        <div className="mt-6">
          <Notice tone="warning" title="Payment cancelled">No payment was taken. You can start the payment again whenever you are ready.</Notice>
        </div>
      )}
      {search.paid === '1' && latestPaidPayment && (
        <div className="mt-6">
          <Notice tone="success" title="Payment received and verified">
            Your payment of {formatZar(latestPaidPayment.amountCents / 100)} is confirmed.
            {latestPaidPayment.kind === 'programme'
              ? ' Your application can now enter the review queue.'
              : latestPaidPayment.kind === 'renewal'
                ? ' Your monthly renewal is up to date.'
                : ' Your last-minute help payment is confirmed.'}
          </Notice>
        </div>
      )}
      {awaitingProvider && (
        <div className="mt-6">
          <Notice
            tone="info"
            title="Waiting for the payment provider’s verified notification"
            action={
              <Button
                variant="secondary"
                size="sm"
                onClick={() => {
                  void queryClient.invalidateQueries({ queryKey: ['my-payments'] })
                  void queryClient.invalidateQueries({ queryKey: ['application-status'] })
                }}
              >
                Refresh status
              </Button>
            }
          >
            If you completed checkout, this page updates automatically as soon as the verified provider notification arrives. It never marks a payment as paid from the browser redirect alone.
          </Notice>
        </div>
      )}
      {actionError && (
        <div className="mt-6">
          <Notice tone="danger" title="Payment step did not complete">{actionError}</Notice>
        </div>
      )}
      {simulateSuccess && paidPayment && (
        <div className="mt-6">
          <Notice tone="success" title="Verified webhook accepted — payment marked paid">
            The local development simulator sent a signed notification, its signature, amount and currency were verified, and your payment is now recorded as paid. No real money moved.
          </Notice>
        </div>
      )}

      {(!app || applicationStatus === 'none' || applicationStatus === 'draft') ? (
        <div className="mt-8">
          <EmptyState
            title="Submit your application before paying"
            description="Payments are linked to a submitted application so that the amount can be checked against your chosen subjects. Complete registration first, then come back here to pay."
            action={
              <div className="flex flex-wrap gap-3">
                <Link to="/account/registration" className="btn btn-primary">
                  <span>{applicationStatus === 'draft' ? 'Continue registration' : 'Open registration'}</span>
                  <span className="btn-chevron" aria-hidden="true">→</span>
                </Link>
                <Link to="/assessments/entrance" className="btn btn-secondary">
                  <span>Entrance hub</span>
                  <span className="btn-chevron" aria-hidden="true">→</span>
                </Link>
              </div>
            }
          />
        </div>
      ) : paidPayment ? (
        <section className="panel-dark mt-8 relative overflow-hidden p-6 sm:p-8">
          <p className="eyebrow eyebrow-gold">Payment complete</p>
          <h2 className="mt-2 text-3xl font-semibold text-white">You are all paid up.</h2>
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-white/66">
            {formatZar(paidPayment.amountCents / 100)} was confirmed on {formatDateTime(paidPayment.paidAt)} for{' '}
            {paidPayment.subjects.map((slug) => SUBJECT_BY_SLUG[slug].name).join(' + ')}. Your application is now eligible for review.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/account/application" className="btn btn-primary">
              <span>Track application</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
            {app?.reference && <span className="inline-flex items-center border border-white/20 px-4 py-2 font-display text-sm font-medium text-white/70">Reference&nbsp;<CopyReference value={app.reference} /></span>}
          </div>
        </section>
      ) : (
        <div className="mt-8 grid gap-6 lg:grid-cols-[1.05fr_0.95fr]">
          <section className="panel border-t-4 border-t-gold p-6 sm:p-8">
            <p className="eyebrow">Fee summary</p>
            <h2 className="mt-2 text-2xl font-semibold">Your programme fee</h2>
            <dl className="mt-6 divide-y divide-mist border-y border-line">
              {subjects.map((slug) => (
                <div key={slug} className="flex items-center justify-between gap-4 py-3.5">
                  <dt className="text-sm font-medium text-navy">{SUBJECT_BY_SLUG[slug].name}</dt>
                  <dd className="font-display text-sm font-semibold text-navy">{formatZar(SUBJECT_BY_SLUG[slug].priceZar)}</dd>
                </div>
              ))}
              {subjects.length === 2 && (
                <div className="flex items-center justify-between gap-4 py-3.5 text-teal-deep">
                  <dt className="text-sm font-medium">Pair discount</dt>
                  <dd className="font-display text-sm font-semibold">
                    − {formatZar(SUBJECT_BY_SLUG[subjects[0]!].priceZar + SUBJECT_BY_SLUG[subjects[1]!].priceZar - amountDueCents / 100)}
                  </dd>
                </div>
              )}
            </dl>
            <div className="mt-5 flex items-end justify-between gap-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#6a7f91]">Amount payable</p>
                <p className="mt-1 font-display text-4xl font-semibold text-navy">{formatZar(amountDueCents / 100)}</p>
                <p className="mt-1 text-xs text-[#62788a]">South African rand (ZAR) · programme fee for month 1, then renews monthly</p>
              </div>
              <span className="tag">Server calculated</span>
            </div>

            {canPay ? (
              <Button
                block
                size="lg"
                className="mt-6"
                loading={intentMutation.isPending}
                disabled={busy}
                onClick={() => {
                  setActionError(null)
                  if (app?.applicationId) intentMutation.mutate(app.applicationId)
                }}
              >
                <span className="flex items-center gap-2">
                  <CreditCard size={17} aria-hidden="true" />
                  {latestPayment?.status === 'pending' && latestPayment.checkoutUrl ? 'Continue to secure card payment' : `Pay ${formatZar(amountDueCents / 100)} by card securely`}
                </span>
              </Button>
            ) : applicationStatus !== 'submitted' ? (
              <div className="mt-6">
                <Notice tone="info">This application is already {applicationStatus === 'under_review' ? 'under review' : 'decided'}, so no further payment is needed here.</Notice>
              </div>
            ) : null}

            <p className="mt-4 flex items-start gap-2 text-xs leading-relaxed text-[#63798b]">
              <ShieldCheck size={15} className="mt-0.5 flex-none text-teal-deep" aria-hidden="true" />
              Your payment is only marked as paid after the provider’s signed notification is verified against the exact amount and currency stored on the server. Browser redirects never mark a payment as paid.
            </p>
            {!import.meta.env.DEV && !latestPayment?.checkoutUrl && (
              <p className="mt-3 text-xs leading-relaxed text-[#765417]">
                Online checkout is not connected in this environment. The payment page will tell you if a payment method is unavailable.
              </p>
            )}
          </section>

          <div className="space-y-6">
            {canPay && app?.applicationId && (
              <ManualPaymentPanel
                key={pendingManualPayment?.id ?? 'new-manual-payment'}
                applicationId={app.applicationId}
                studentReference={app.reference ?? ''}
                amountDueCents={amountDueCents}
                pendingManual={pendingManualPayment}
              />
            )}

            {activeDevId && import.meta.env.DEV && (
              <section className="border-2 border-dashed border-teal bg-[#f0f9f7] p-6" aria-labelledby="dev-payment-heading">
                <p className="eyebrow flex items-center gap-2"><FlaskConical size={14} aria-hidden="true" /> Local preview · Development simulator</p>
                <h2 id="dev-payment-heading" className="mt-2 text-xl font-semibold">Real payment keys are not connected.</h2>
                <p className="mt-2 text-sm leading-relaxed text-[#456174]">
                  To let you test the verified fulfilment path without a payment provider, this button signs a local test notification with the development webhook secret. The server still checks the signature, provider, amount and currency before marking the pending payment of {formatZar(amountDueCents / 100)} as paid.
                </p>
                <p className="mt-2 text-xs leading-relaxed text-[#5a7083]">
                  This simulator is disabled in production. No real money moves and no card details are collected.
                </p>
                <Button
                  block
                  className="mt-5"
                  loading={simulateMutation.isPending}
                  disabled={busy}
                  onClick={() => {
                    setActionError(null)
                    simulateMutation.mutate(activeDevId)
                  }}
                >
                  Approve test payment via signed webhook
                </Button>
              </section>
            )}

            <section className="panel p-6">
              <p className="eyebrow">What happens after payment</p>
              <ol className="mt-3 space-y-3 text-sm leading-relaxed text-[#4b6275]">
                <li className="flex gap-3"><span className="font-display font-semibold text-teal-deep">01</span><span>Card payments send a signed provider notification to our webhook. For PayShap, bank transfer or cash, admissions checks the reference you submitted against the payment received.</span></li>
                <li className="flex gap-3"><span className="font-display font-semibold text-teal-deep">02</span><span>Our server verifies card notifications for signature, provider, amount and currency. An administrator approves a manual payment only once the money is matched and received.</span></li>
                <li className="flex gap-3"><span className="font-display font-semibold text-teal-deep">03</span><span>An admissions administrator can then move your application to “Under review”.</span></li>
                <li className="flex gap-3"><span className="font-display font-semibold text-teal-deep">04</span><span>You see every status change here and in Application Status.</span></li>
              </ol>
            </section>

            <section className="border border-line border-l-4 border-l-gold bg-white p-6">
              <p className="flex items-center gap-2 font-display text-sm font-semibold text-navy">
                <ReceiptText size={17} className="flex-none text-teal-deep" aria-hidden="true" />
                Payment record
              </p>
              <p className="mt-2 text-sm leading-relaxed text-[#52697c]">
                {latestPayment
                  ? `A ${latestPayment.status} payment record for ${formatZar(latestPayment.amountCents / 100)} already exists. You can safely return to it without creating a duplicate.`
                  : 'No payment has been started yet. Your first payment attempt will create a pending record and a secure checkout session when a provider is configured.'}
              </p>
            </section>
          </div>
        </div>
      )}

      <RenewalPanel overview={renewal} studentReference={app?.reference} />

      {helpCharges.length > 0 && (
        <section className="mt-10" aria-labelledby="outstanding-charges-heading">
          <div className="border-b border-line pb-3">
            <p className="eyebrow">Outstanding</p>
            <h2 id="outstanding-charges-heading" className="mt-1 text-2xl font-semibold">Last-minute help charges</h2>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#52697c]">
              Each last-minute school assignment help request is charged {formatZar((helpCharges[0]?.amountCents ?? 2300) / 100)}.
              Pay it here to confirm your request.
            </p>
          </div>
          <div className="mt-4 space-y-4">
            {helpCharges.map((charge) => (
              <article key={charge.id} className="panel p-5 sm:p-6">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="eyebrow">Last-minute assignment help</p>
                    <h3 className="mt-1 text-lg font-semibold">
                      {charge.payerNote?.replace(/^Last-minute help:\s*/i, '') || 'Assignment help'}
                    </h3>
                    <p className="mt-1 text-sm text-[#52697c]">
                      {formatZar(charge.amountCents / 100)} · requested {formatDateTime(charge.createdAt)}
                    </p>
                  </div>
                  <span className="tag tag-gold flex-none">Payment needed</span>
                </div>
                <div className="mt-5">
                  <ChargePaymentActions
                    key={charge.id}
                    paymentId={charge.id}
                    amountCents={charge.amountCents}
                    provider={charge.provider}
                    checkoutUrl={charge.checkoutUrl}
                    manualMethod={charge.manualMethod}
                    paymentReference={charge.paymentReference}
                    payerNote={charge.payerNote}
                    studentReference={app?.reference}
                  />
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {payments.length > 0 && (
        <section className="mt-10" aria-labelledby="payment-history-heading">
          <div className="border-b border-line pb-3">
            <p className="eyebrow">History</p>
            <h2 id="payment-history-heading" className="mt-1 text-2xl font-semibold">Payment records</h2>
          </div>
          <div className="panel mt-4 overflow-x-auto">
            <table className="table-clean min-w-[860px]">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>For</th>
                  <th>Subjects</th>
                  <th>Amount</th>
                  <th>Method</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((payment) => (
                  <tr key={payment.id}>
                    <td>
                      <span className="block text-sm font-medium text-navy">{formatDateTime(payment.createdAt)}</span>
                      {payment.paidAt && <span className="mt-0.5 block text-xs text-[#63798b]">Paid {formatDateTime(payment.paidAt)}</span>}
                    </td>
                    <td className="text-sm">{paymentKindLabel(payment.kind, payment.periodIndex)}</td>
                    <td>{payment.subjects.map((slug) => SUBJECT_BY_SLUG[slug].name).join(' + ')}</td>
                    <td className="whitespace-nowrap font-display font-semibold text-navy">{formatZar(payment.amountCents / 100)}</td>
                    <td>
                      {payment.provider === 'stripe'
                        ? 'Secure card checkout'
                        : payment.provider === 'development'
                          ? 'Development simulator'
                          : payment.provider === 'manual'
                            ? manualPaymentMethodLabel(payment.manualMethod)
                            : 'Payment provider'}
                      {payment.provider === 'manual' && payment.paymentReference && (
                        <span className="mt-0.5 block text-xs text-[#63798b]">Ref {payment.paymentReference}</span>
                      )}
                    </td>
                    <td>
                      <span className={payment.status === 'paid' ? 'tag tag-teal' : payment.status === 'pending' ? 'tag tag-gold' : 'tag tag-red'}>
                        {payment.status === 'paid' && <CheckCircle2 size={12} aria-hidden="true" />}
                        {payment.status}
                      </span>
                      {payment.provider === 'manual' && payment.status === 'pending' && (
                        <span className="mt-1 block text-xs text-[#765417]">Awaiting approval</span>
                      )}
                      {payment.provider === 'manual' && payment.status === 'cancelled' && payment.reviewNote && (
                        <span className="mt-1 block text-xs text-[#8c1d17]">{payment.reviewNote}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section className="mt-12" aria-labelledby="fees-heading">
        <div className="border-b border-line pb-3">
          <p className="eyebrow">Fee guide</p>
          <h2 id="fees-heading" className="mt-1 text-2xl font-semibold">Single subjects and pairs</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#52697c]">
            Pass the entrance paper for the subject you want to study — or for both if you chose a pair — and select one or both of those passed subjects for your programme. Pair fees save up to R60 compared with taking two subjects separately.
          </p>
        </div>
        <div className="mt-5 grid gap-5 md:grid-cols-2">
          <div className="panel p-5 sm:p-6">
            <p className="eyebrow">One subject</p>
            <ul className="mt-3 divide-y divide-mist">
              {SUBJECT_SLUGS.map((slug) => (
                <li key={slug} className="flex items-center justify-between gap-4 py-3 text-sm">
                  <span className="font-medium text-navy">{SUBJECT_BY_SLUG[slug].name}</span>
                  <span className="font-display font-semibold text-navy">{formatZar(SUBJECT_BY_SLUG[slug].priceZar)}</span>
                </li>
              ))}
            </ul>
          </div>
          <div className="panel p-5 sm:p-6">
            <p className="eyebrow">Two subjects</p>
            <ul className="mt-3 divide-y divide-mist">
              {SUBJECT_SLUGS.flatMap((first, index) =>
                SUBJECT_SLUGS.slice(index + 1).map((second) => {
                  const price = PAIR_PRICES[pairKey(first, second)] ?? 0
                  return (
                    <li key={`${first}-${second}`} className="flex items-center justify-between gap-4 py-3 text-sm">
                      <span className="font-medium text-navy">
                        {SUBJECT_BY_SLUG[first].name} + {SUBJECT_BY_SLUG[second].name}
                      </span>
                      <span className="font-display font-semibold text-teal-deep">{formatZar(price)}</span>
                    </li>
                  )
                }),
              )}
            </ul>
          </div>
        </div>
      </section>
    </PageShell>
  )
}
