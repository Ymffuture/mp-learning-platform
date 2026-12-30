import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { CheckCircle2, CreditCard, FileText, LockKeyhole, ShieldAlert, XCircle } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/Field'
import { Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { STATUS_LABELS, SUBJECT_BY_SLUG, formatZar, manualPaymentMethodLabel, paymentProviderLabel, type ApplicationStatus } from '@/lib/constants'
import { formatDateTime } from '@/lib/format'
import { requireAdminRoute } from '@/lib/guards'
import { adminListApplicationsFn, adminUpdateApplicationStatusFn } from '@/server/admin.functions'
import { adminReviewManualPaymentFn } from '@/server/payment.functions'
import type { AdminApplication } from '@/server/application.server'

export const Route = createFileRoute('/admin/applications')({
  head: () => ({
    meta: [
      { title: 'Applications | MP Academy Admin' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  beforeLoad: requireAdminRoute,
  loader: ({ context }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['admin-applications'],
      queryFn: () => adminListApplicationsFn(),
    }),
  component: AdminApplicationsPage,
})

function statusTagClass(status: string): string {
  if (status === 'accepted') return 'tag tag-teal'
  if (status === 'declined') return 'tag tag-red'
  if (status === 'under_review') return 'tag tag-gold'
  return 'tag'
}

function AdminApplicationsPage() {
  const queryClient = useQueryClient()
  const fetchApplications = useServerFn(adminListApplicationsFn)
  const updateStatus = useServerFn(adminUpdateApplicationStatusFn)
  const { data: result } = useSuspenseQuery({
    queryKey: ['admin-applications'],
    queryFn: () => fetchApplications(),
  })

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [note, setNote] = useState('')
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'danger'; message: string } | null>(null)
  const reviewRef = useRef<HTMLElement>(null)

  useEffect(() => {
    setNote('')
    setFeedback(null)
    if (selectedId) reviewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [selectedId])

  const mutation = useMutation({
    mutationFn: (payload: { applicationId: string; status: 'under_review' | 'accepted' | 'declined'; note: string }) =>
      updateStatus({ data: payload }),
    onSuccess: async (response, variables) => {
      if (!response.ok) {
        setFeedback({ tone: 'danger', message: response.error })
        return
      }
      setFeedback({ tone: 'success', message: `Application moved to ${STATUS_LABELS[variables.status]}. The status history was updated.` })
      setNote('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-applications'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-payments'] }),
        queryClient.invalidateQueries({ queryKey: ['application-status'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ])
    },
    onError: () => setFeedback({ tone: 'danger', message: 'The status update failed. Please try again.' }),
  })

  if (!result.ok) {
    return (
      <PageShell>
        <PageHeader eyebrow="Admin workspace" title="Applications" />
        <Notice tone="danger" title="Could not load applications">{result.error}</Notice>
      </PageShell>
    )
  }

  const applications = result.data.applications
  const selected = applications.find((app) => app.id === selectedId) ?? null
  const paidCount = applications.filter((app) => app.payment?.status === 'paid').length
  const awaitingPayment = applications.filter((app) => app.status === 'submitted' && app.payment?.status !== 'paid').length
  const reviewReady = applications.filter((app) => app.status === 'submitted' && app.payment?.status === 'paid').length
  const underReview = applications.filter((app) => app.status === 'under_review').length
  const decided = applications.filter((app) => app.status === 'accepted' || app.status === 'declined').length

  function runTransition(app: AdminApplication, status: 'under_review' | 'accepted' | 'declined') {
    if (!app.data) {
      setFeedback({ tone: 'danger', message: 'This application’s details could not be decrypted, so its status cannot be changed safely.' })
      return
    }
    if (status === 'accepted' || status === 'declined') {
      const verb = status === 'accepted' ? 'Accept' : 'Decline'
      const finalWarning = status === 'accepted'
        ? 'Accepting is a final decision and cannot be changed. The applicant will be notified and see Accepted on their tracker.'
        : 'Declining is a final decision and cannot be changed. The applicant will be notified and see Declined on their tracker.'
      if (!window.confirm(`${verb} ${app.data.firstName} ${app.data.lastName}? ${finalWarning}`)) return
    }
    setFeedback(null)
    mutation.mutate({ applicationId: app.id, status, note })
  }

  return (
    <PageShell>
      <PageHeader
        eyebrow="Admin workspace · Admissions"
        title="Applications"
        description="Review submitted applications, confirm that payment is verified, record a decision and send a status update. Every action is checked again on the server against your admin role."
      />

      <div className="mt-7 grid gap-px border border-line bg-line sm:grid-cols-2 xl:grid-cols-5">
        <Summary label="Submitted" value={applications.length} note="Not drafts" />
        <Summary label="Awaiting payment" value={awaitingPayment} note="Cannot enter review yet" />
        <Summary label="Paid, awaiting review" value={reviewReady} note="Ready to start review" tone="gold" />
        <Summary label="Under review" value={underReview} note="Decision pending" tone="teal" />
        <Summary label="Decided" value={decided} note={`${paidCount} payments verified in total`} />
      </div>

      {selected && (
        <section ref={reviewRef} className="panel-dark mt-6 scroll-mt-20 overflow-hidden" aria-labelledby="review-heading">
          <div className="relative border-b border-white/12 p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
              <div>
                <p className="eyebrow eyebrow-gold">Application review · confidential</p>
                <h2 id="review-heading" className="mt-2 text-2xl font-semibold text-white">
                  {selected.data ? `${selected.data.firstName} ${selected.data.lastName}` : 'Applicant details unavailable'}
                </h2>
                <p className="mt-1.5 text-sm text-white/58">
                  {selected.reference} · Submitted {formatDateTime(selected.submittedAt)} · {selected.applicantEmail}
                </p>
              </div>
              <div className="flex flex-none items-center gap-3">
                <span className={statusTagClass(selected.status)}>{STATUS_LABELS[selected.status as ApplicationStatus] ?? selected.status}</span>
                <button type="button" className="btn btn-on-dark btn-sm" onClick={() => setSelectedId(null)}>
                  <span>Close review</span>
                  <span className="btn-chevron" aria-hidden="true">→</span>
                </button>
              </div>
            </div>
          </div>

          <div className="grid gap-px bg-white/12 lg:grid-cols-[1.25fr_0.75fr]">
            <div className="bg-white p-5 text-ink sm:p-6">
              {feedback && (
                <div className="mb-5">
                  <Notice tone={feedback.tone} title={feedback.tone === 'success' ? 'Status updated' : 'Status not updated'}>{feedback.message}</Notice>
                </div>
              )}

              {!selected.data ? (
                <Notice tone="warning" title="Details unavailable">
                  The encrypted application data could not be decrypted with the current data key. Status actions are disabled to avoid reviewing incomplete information. Check DATA_ENCRYPTION_KEY.
                </Notice>
              ) : (
                <>
                  <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
                    <Info label="First name(s)" value={selected.data.firstName} />
                    <Info label="Surname" value={selected.data.lastName} />
                    <Info label="Date of birth" value={selected.data.dateOfBirth} />
                    <Info label="Nationality" value={selected.data.nationality} />
                    <Info label={`${selected.data.idType === 'sa_id' ? 'SA ID' : 'Passport'} number`} value={selected.data.idNumber} sensitive />
                    <Info label="Account grade" value={`Grade ${selected.userGrade}`} />
                    <Info label="Email" value={selected.data.email} />
                    <Info label="Mobile" value={selected.data.phone} />
                    <Info label="Address" value={`${selected.data.addressLine1}${selected.data.addressLine2 ? `, ${selected.data.addressLine2}` : ''}, ${selected.data.city}, ${selected.data.province}, ${selected.data.postalCode}`} />
                    <Info label="Guardian" value={`${selected.data.guardianName} (${selected.data.guardianRelationship})`} />
                    <Info label="Guardian contact" value={`${selected.data.guardianPhone} · ${selected.data.guardianEmail}`} />
                    <Info label="Guardian consent" value={selected.data.guardianConsent ? 'Confirmed' : 'Not confirmed'} />
                    <Info label="School" value={`${selected.data.schoolName}, ${selected.data.schoolProvince}`} />
                    <Info label="Current grade" value={`Grade ${selected.data.currentGrade}`} />
                    <Info label="School subjects" value={selected.data.subjects.join(', ')} />
                    <Info label="Academic year" value={String(selected.data.academicYear)} />
                    <Info label="Programme subjects" value={selected.data.subjectsChosen.map((slug) => SUBJECT_BY_SLUG[slug].name).join(' + ')} />
                    <Info label="Fee" value={formatZar((selected.amountDueCents ?? 0) / 100)} />
                  </div>

                  <div className="mt-6 space-y-5 border-t border-mist pt-5">
                    <div>
                      <p className="eyebrow">Latest results summary</p>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink">{selected.data.results}</p>
                    </div>
                    <div>
                      <p className="eyebrow">Motivation</p>
                      <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-ink">{selected.data.motivation}</p>
                    </div>
                  </div>
                </>
              )}
            </div>

            <div className="bg-paper p-5 sm:p-6">
              <PaymentReviewCard key={selected.payment?.id ?? 'no-payment'} payment={selected.payment} />

              <div className="mt-4 border border-line bg-white p-4">
                <p className="eyebrow flex items-center gap-2"><FileText size={14} aria-hidden="true" /> Supporting documents</p>
                <ul className="mt-2 space-y-2">
                  {selected.documents.length === 0 && <li className="text-xs text-[#63798b]">No documents attached.</li>}
                  {selected.documents.map((doc) => (
                    <li key={doc.id}>
                      <a
                        href={`/api/documents/${doc.id}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-start justify-between gap-2 border border-line px-3 py-2 text-xs transition-colors hover:border-teal hover:bg-[#f4faf9]"
                      >
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-navy">{doc.originalName}</span>
                          <span className="mt-0.5 block text-[0.65rem] uppercase tracking-[0.1em] text-[#667c8e]">
                            {doc.kind === 'id' ? 'Identity' : doc.kind === 'results' ? 'Results' : 'Consent'} · {Math.max(1, Math.round(doc.sizeBytes / 1024))} KB
                          </span>
                        </span>
                        <span className="flex-none font-display font-semibold text-teal-deep">Open →</span>
                      </a>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 border border-line bg-white p-4">
                <p className="eyebrow">Decision</p>
                {selected.status === 'accepted' || selected.status === 'declined' ? (
                  <p className="mt-2 flex items-start gap-2 text-sm leading-relaxed text-[#4b6275]">
                    {selected.status === 'accepted' ? <CheckCircle2 size={17} className="mt-0.5 flex-none text-teal-deep" aria-hidden="true" /> : <XCircle size={17} className="mt-0.5 flex-none text-[#8c1d17]" aria-hidden="true" />}
                    This application is {STATUS_LABELS[selected.status].toLowerCase()}. Final decisions cannot be changed.
                  </p>
                ) : (
                  <>
                    <label htmlFor="decision-note" className="field-label mt-3">Note for the applicant (optional)</label>
                    <textarea
                      id="decision-note"
                      className="field-textarea min-h-[84px] text-sm"
                      maxLength={600}
                      value={note}
                      onChange={(event) => setNote(event.target.value)}
                      placeholder="This note appears in the applicant’s status history and email update."
                      disabled={mutation.isPending || !selected.data}
                    />
                    <div className="mt-4 flex flex-col gap-2.5">
                      {selected.status === 'submitted' && selected.payment?.status === 'paid' && (
                        <Button
                          block
                          loading={mutation.isPending && mutation.variables?.status === 'under_review'}
                          disabled={mutation.isPending || !selected.data}
                          onClick={() => runTransition(selected, 'under_review')}
                        >
                          Move to under review
                        </Button>
                      )}
                      {selected.status === 'under_review' && selected.payment?.status === 'paid' && (
                        <Button
                          block
                          loading={mutation.isPending && mutation.variables?.status === 'accepted'}
                          disabled={mutation.isPending || !selected.data}
                          onClick={() => runTransition(selected, 'accepted')}
                        >
                          Accept application
                        </Button>
                      )}
                      {(selected.status === 'submitted' || selected.status === 'under_review') && (
                        <Button
                          variant="secondary"
                          block
                          loading={mutation.isPending && mutation.variables?.status === 'declined'}
                          disabled={mutation.isPending || !selected.data}
                          onClick={() => runTransition(selected, 'declined')}
                        >
                          Decline application
                        </Button>
                      )}
                      {selected.status === 'submitted' && selected.payment?.status !== 'paid' && (
                        <p className="flex items-start gap-2 text-xs leading-relaxed text-[#624913]">
                          <ShieldAlert size={14} className="mt-0.5 flex-none" aria-hidden="true" />
                          Under review and Accepted are locked until payment is verified. A submitted unpaid application may still be declined.
                        </p>
                      )}
                    </div>
                  </>
                )}
              </div>

              <div className="mt-4 border border-line bg-white p-4">
                <p className="eyebrow">Status history</p>
                <ol className="mt-2 space-y-2.5">
                  {[...selected.history].reverse().map((entry, index) => (
                    <li key={`${entry.status}-${entry.at}-${index}`} className="text-xs leading-relaxed">
                      <span className="font-display font-semibold text-navy">{STATUS_LABELS[entry.status] ?? entry.status}</span>
                      <span className="text-[#667c8e]"> · {formatDateTime(entry.at)}</span>
                      {entry.note && <p className="mt-0.5 text-[#4b6275]">{entry.note}</p>}
                    </li>
                  ))}
                </ol>
              </div>
            </div>
          </div>
        </section>
      )}

      <section className="panel mt-6 overflow-hidden" aria-labelledby="applications-list-heading">
        <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
          <div>
            <p className="eyebrow">Admissions queue</p>
            <h2 id="applications-list-heading" className="mt-1 font-display text-base font-semibold">Submitted applications</h2>
          </div>
          <span className="text-xs font-medium text-[#63798b]">{applications.length} total</span>
        </div>

        {applications.length === 0 ? (
          <div className="p-6 sm:p-8">
            <p className="font-display font-semibold text-navy">No submitted applications yet.</p>
            <p className="mt-1 text-sm leading-relaxed text-[#52697c]">When a learner submits registration, their application will appear here for review.</p>
          </div>
        ) : (
          <>
            <ul className="divide-y divide-mist md:hidden">
              {applications.map((app) => (
                <li key={app.id} className={`p-4 ${selectedId === app.id ? 'bg-[#f1f8f6]' : ''}`}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="break-words font-display text-sm font-semibold text-navy">
                        {app.data ? `${app.data.firstName} ${app.data.lastName}` : 'Details unavailable'}
                      </p>
                      <p className="mt-0.5 break-words text-xs text-[#63798b]">{app.reference} · {app.applicantEmail}</p>
                    </div>
                    <span className={`${statusTagClass(app.status)} flex-none`}>{STATUS_LABELS[app.status as ApplicationStatus] ?? app.status}</span>
                  </div>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3">
                    <div className="min-w-0">
                      <dt className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[#6b8092]">Programme</dt>
                      <dd className="mt-1 text-sm text-navy">
                        {app.data ? app.data.subjectsChosen.map((slug) => SUBJECT_BY_SLUG[slug].shortName).join(' + ') : '—'}
                        <span className="mt-0.5 block text-xs text-[#63798b]">Grade {app.userGrade} · {app.data?.academicYear ?? '—'}</span>
                      </dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[#6b8092]">Submitted</dt>
                      <dd className="mt-1 text-sm text-navy">{formatDateTime(app.submittedAt)}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[#6b8092]">Fee</dt>
                      <dd className="mt-1 text-sm font-medium text-navy">{app.amountDueCents ? formatZar(app.amountDueCents / 100) : '—'}</dd>
                    </div>
                    <div className="min-w-0">
                      <dt className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[#6b8092]">Payment</dt>
                      <dd className="mt-1">
                        <span className={app.payment?.status === 'paid' ? 'tag tag-teal' : app.payment?.status === 'pending' ? 'tag tag-gold' : 'tag tag-red'}>
                          {app.payment ? app.payment.status : 'none'}
                        </span>
                      </dd>
                    </div>
                  </dl>
                  <Button
                    block
                    size="sm"
                    className="mt-4"
                    variant={selectedId === app.id ? 'secondary' : 'primary'}
                    onClick={() => setSelectedId(selectedId === app.id ? null : app.id)}
                  >
                    {selectedId === app.id ? 'Close review' : 'Review application'}
                  </Button>
                </li>
              ))}
            </ul>

            <div className="relative hidden overflow-x-auto md:block">
              <table className="table-clean min-w-[900px]">
                <thead>
                  <tr>
                    <th>Applicant</th>
                    <th>Programme</th>
                    <th>Submitted</th>
                    <th>Fee</th>
                    <th>Payment</th>
                    <th>Status</th>
                    <th><span className="sr-only">Actions</span></th>
                  </tr>
                </thead>
                <tbody>
                  {applications.map((app) => (
                    <tr key={app.id} className={selectedId === app.id ? 'bg-[#f1f8f6]' : undefined}>
                      <td>
                        <span className="block font-display text-sm font-semibold text-navy">
                          {app.data ? `${app.data.firstName} ${app.data.lastName}` : 'Details unavailable'}
                        </span>
                        <span className="mt-0.5 block text-xs text-[#63798b]">{app.reference} · {app.applicantEmail}</span>
                      </td>
                      <td className="text-sm">
                        {app.data ? app.data.subjectsChosen.map((slug) => SUBJECT_BY_SLUG[slug].shortName).join(' + ') : '—'}
                        <span className="mt-0.5 block text-xs text-[#63798b]">Grade {app.userGrade} · {app.data?.academicYear ?? '—'}</span>
                      </td>
                      <td className="whitespace-nowrap text-sm">{formatDateTime(app.submittedAt)}</td>
                      <td className="whitespace-nowrap text-sm font-medium">{app.amountDueCents ? formatZar(app.amountDueCents / 100) : '—'}</td>
                      <td>
                        <span className={app.payment?.status === 'paid' ? 'tag tag-teal' : app.payment?.status === 'pending' ? 'tag tag-gold' : 'tag tag-red'}>
                          {app.payment ? app.payment.status : 'none'}
                        </span>
                      </td>
                      <td><span className={statusTagClass(app.status)}>{STATUS_LABELS[app.status as ApplicationStatus] ?? app.status}</span></td>
                      <td className="text-right">
                        <Button
                          size="sm"
                          variant={selectedId === app.id ? 'secondary' : 'primary'}
                          onClick={() => setSelectedId(selectedId === app.id ? null : app.id)}
                        >
                          {selectedId === app.id ? 'Reviewing' : 'Review'}
                        </Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      <p className="mt-6 text-xs leading-relaxed text-[#6b8091]">
        Admin access is verified on every request. Draft applications and unattached uploads are never shown here. Status changes are recorded in the applicant’s history and sent by email when email delivery is configured.
      </p>
    </PageShell>
  )
}

function PaymentReviewCard({ payment }: { payment: AdminApplication['payment'] }) {
  const queryClient = useQueryClient()
  const reviewPayment = useServerFn(adminReviewManualPaymentFn)
  const [approvalNote, setApprovalNote] = useState('')
  const [error, setError] = useState<string | null>(null)

  const mutation = useMutation({
    mutationFn: (input: { paymentId: string; decision: 'approve' | 'reject'; note: string }) =>
      reviewPayment({ data: input }),
    onSuccess: async (response) => {
      if (!response.ok) {
        setError(response.error)
        return
      }
      setError(null)
      setApprovalNote('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-applications'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-payments'] }),
        queryClient.invalidateQueries({ queryKey: ['my-payments'] }),
        queryClient.invalidateQueries({ queryKey: ['application-status'] }),
      ])
    },
    onError: () => setError('Could not review this payment. Check your connection and try again.'),
  })

  if (!payment) {
    return (
      <div className="border border-line bg-white p-4">
        <p className="eyebrow flex items-center gap-2"><CreditCard size={14} aria-hidden="true" /> Payment</p>
        <p className="mt-2 border border-gold/50 bg-[#fdf5e4] p-3 text-xs leading-relaxed text-[#624913]">No payment record exists. The application cannot enter review yet.</p>
      </div>
    )
  }

  const isManualPending = payment.provider === 'manual' && payment.status === 'pending'
  const noteId = `application-payment-note-${payment.id}`

  return (
    <div className="border border-line bg-white p-4">
      <p className="eyebrow flex items-center gap-2"><CreditCard size={14} aria-hidden="true" /> Payment</p>
      <p className="mt-2 font-display text-xl font-semibold text-navy">{formatZar(payment.amount_cents / 100)}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className={payment.status === 'paid' ? 'tag tag-teal' : payment.status === 'pending' ? 'tag tag-gold' : 'tag tag-red'}>
          {payment.status === 'paid' && <CheckCircle2 size={12} aria-hidden="true" />}
          {payment.status}
        </span>
        <span className="text-xs text-[#63798b]">{paymentProviderLabel(payment.provider, payment.manual_method)}</span>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-[#63798b]">
        Created {formatDateTime(payment.created_at)}
        {payment.paid_at ? ` · Verified ${formatDateTime(payment.paid_at)}` : ''}
      </p>

      {payment.provider === 'manual' && (
        <div className="mt-3 border-t border-mist pt-3">
          <dl className="grid gap-2 sm:grid-cols-2">
            <div className="min-w-0">
              <dt className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[#6b8092]">Reference submitted</dt>
              <dd className="mt-0.5 break-words font-mono text-sm font-semibold text-navy">{payment.payment_reference || '—'}</dd>
            </div>
            <div className="min-w-0">
              <dt className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[#6b8092]">Method</dt>
              <dd className="mt-0.5 text-sm font-medium text-navy">{manualPaymentMethodLabel(payment.manual_method)}</dd>
            </div>
          </dl>
          {payment.payer_note && (
            <p className="mt-2 break-words border-l-2 border-line pl-2.5 text-xs leading-relaxed text-[#52697c]">
              <span className="font-medium text-navy">Learner note:</span> {payment.payer_note}
            </p>
          )}
        </div>
      )}

      {payment.provider === 'manual' && payment.reviewed_at && payment.status !== 'pending' && (
        <p className="mt-2 text-xs leading-relaxed text-[#52697c]">
          <span className="font-medium text-navy">{payment.status === 'paid' ? 'Approved' : 'Rejected'}</span>
          {' '}{formatDateTime(payment.reviewed_at)}
          {payment.reviewer_email ? ` by ${payment.reviewer_email}` : ''}
          {payment.review_note ? ` — ${payment.review_note}` : ''}
        </p>
      )}

      {isManualPending && (
        <div className="mt-3 border-t border-mist pt-3">
          <p className="text-xs leading-relaxed text-[#52697c]">
            Confirm the money has been received against the reference above. Approving marks the payment paid and unlocks “Move to under review” below.
          </p>
          <TextField
            id={noteId}
            label="Approval note (optional)"
            wrapperClassName="mt-3"
            value={approvalNote}
            maxLength={300}
            placeholder="Bank statement reference, or reason for rejecting"
            hint="Shown to the learner in their payment update email."
            onChange={(event) => setApprovalNote(event.target.value)}
          />
          {error && <p className="field-error mt-2" role="alert">{error}</p>}
          <div className="mt-3 flex flex-wrap gap-2.5">
            <Button
              size="sm"
              loading={mutation.isPending && mutation.variables?.decision === 'approve'}
              disabled={mutation.isPending || !payment.payment_reference}
              onClick={() => {
                setError(null)
                mutation.mutate({ paymentId: payment.id, decision: 'approve', note: approvalNote })
              }}
            >
              Approve payment
            </Button>
            <Button
              size="sm"
              variant="secondary"
              loading={mutation.isPending && mutation.variables?.decision === 'reject'}
              disabled={mutation.isPending}
              onClick={() => {
                setError(null)
                mutation.mutate({ paymentId: payment.id, decision: 'reject', note: approvalNote })
              }}
            >
              Reject
            </Button>
          </div>
          {!payment.payment_reference && (
            <p className="mt-2 text-xs leading-relaxed text-[#8c1d17]">This payment has no matching reference and cannot be approved.</p>
          )}
        </div>
      )}

      {payment.status !== 'paid' && (
        <p className="mt-3 flex items-start gap-2 border border-gold/50 bg-[#fdf5e4] p-2.5 text-xs leading-relaxed text-[#624913]">
          <LockKeyhole size={14} className="mt-0.5 flex-none" aria-hidden="true" />
          {isManualPending
            ? 'Payment is not verified. Approve it above first — the application cannot move to Under review or Accepted until it is paid.'
            : 'Payment is not verified. The application cannot move to Under review or Accepted yet.'}
        </p>
      )}
    </div>
  )
}

function Summary({ label, value, note, tone = 'navy' }: { label: string; value: number; note: string; tone?: 'navy' | 'gold' | 'teal' }) {
  return (
    <div className="bg-white p-4">
      <p className="text-[0.65rem] font-semibold uppercase tracking-[0.13em] text-[#63798b]">{label}</p>
      <p className={`mt-2 font-display text-2xl font-semibold ${tone === 'teal' ? 'text-teal-deep' : tone === 'gold' ? 'text-[#765417]' : 'text-navy'}`}>{value}</p>
      <p className="mt-1 text-xs text-[#63798b]">{note}</p>
    </div>
  )
}

function Info({ label, value, sensitive = false }: { label: string; value: string; sensitive?: boolean }) {
  return (
    <div className="min-w-0 border-b border-mist pb-3">
      <p className="text-[0.62rem] font-semibold uppercase tracking-[0.12em] text-[#6b8092]">
        {label}
        {sensitive && <span className="ml-1.5 normal-case tracking-normal text-[#8c1d17]">· sensitive</span>}
      </p>
      <p className={`mt-1 break-words text-sm font-medium text-navy ${sensitive ? 'font-mono tracking-wide' : ''}`}>{value}</p>
    </div>
  )
}
