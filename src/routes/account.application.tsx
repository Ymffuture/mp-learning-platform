import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { Check, CheckCircle2, Clock3, FileText, XCircle } from 'lucide-react'
import { TimetablePanel } from '@/components/timetable/TimetablePanel'
import { EmptyState, Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { STATUS_LABELS, SUBJECT_BY_SLUG, formatZar, type ApplicationStatus } from '@/lib/constants'
import { formatDateTime } from '@/lib/format'
import { requireStudentRoute } from '@/lib/guards'
import { cn } from '@/lib/utils'
import { getApplicationStatusFn } from '@/server/application.functions'

export const Route = createFileRoute('/account/application')({
  head: () => ({
    meta: [
      { title: 'Application status | MP Academy' },
      { name: 'description', content: 'Track your MP Academy application from submission to decision.' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  beforeLoad: requireStudentRoute,
  loader: ({ context }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['application-status'],
      queryFn: () => getApplicationStatusFn(),
    }),
  component: ApplicationStatusPage,
})

const STATUS_COPY: Record<ApplicationStatus, { eyebrow: string; title: string; description: string }> = {
  submitted: {
    eyebrow: 'Application received',
    title: 'Your application is in. The next step is payment.',
    description: 'Your details and documents are safely stored. Once your programme fee is verified, your application moves into the admissions review queue.',
  },
  under_review: {
    eyebrow: 'Under review',
    title: 'Your application is being reviewed.',
    description: 'Your payment is verified and the admissions team is reviewing your application and supporting documents. There is nothing else you need to do right now.',
  },
  accepted: {
    eyebrow: 'Decision: accepted',
    title: 'Congratulations — you have been accepted.',
    description: 'We are pleased to offer you a place on your chosen programme. Keep an eye on your email and this page for next steps from our admissions team.',
  },
  declined: {
    eyebrow: 'Decision: declined',
    title: 'An update on your application.',
    description: 'After careful review, we are unable to offer you a place on this programme at this time. You can contact our admissions team if you would like feedback.',
  },
}

function ApplicationStatusPage() {
  const fetchStatus = useServerFn(getApplicationStatusFn)
  const { data: result } = useSuspenseQuery({ queryKey: ['application-status'], queryFn: () => fetchStatus() })

  if (!result.ok) {
    return (
      <PageShell>
        <PageHeader eyebrow="Application status" title="Application status" />
        <Notice tone="danger" title="We could not load your application">{result.error}</Notice>
      </PageShell>
    )
  }

  const app = result.data

  if (app.state === 'none' || app.state === 'draft') {
    const isDraft = app.state === 'draft'
    return (
      <PageShell>
        <PageHeader
          eyebrow="Application status"
          title={isDraft ? 'You have a registration draft waiting.' : 'No application submitted yet.'}
          description={
            isDraft
              ? 'Continue where you left off. Your draft is saved to your account and will only be reviewed once you submit it and your payment is verified.'
              : 'Once you pass an entrance paper for the subject you want to study, you can complete registration and submit your application. After that, this page tracks every step.'
          }
        />
        <div className="mt-8">
          <EmptyState
            title={isDraft ? 'Continue your draft' : 'Your application tracker is ready when you are'}
            description={
              isDraft
                ? 'Your saved answers and uploaded documents will be restored in the registration wizard.'
                : 'Registration unlocks after passing the entrance paper for the subject you want to study. If you have already passed, open registration to begin.'
            }
            action={
              <div className="flex flex-wrap gap-3">
                <Link to="/account/registration" className="btn btn-primary">
                  <span>{isDraft ? 'Continue registration' : 'Open registration'}</span>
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
      </PageShell>
    )
  }

  const status = app.state as ApplicationStatus
  const copy = STATUS_COPY[status]
  const paymentPaid = app.payment?.status === 'paid'
  const headerCopy = status === 'submitted' && paymentPaid
    ? {
        eyebrow: 'Payment verified · Awaiting review',
        title: 'Your payment is verified. You are in the review queue.',
        description: 'Your programme fee is confirmed and your details and documents are ready for the admissions team. Your application moves into review next, and the decision will appear on this page.',
      }
    : copy
  const historyAsc = [...(app.history ?? [])].sort((a, b) => new Date(a.at).getTime() - new Date(b.at).getTime())
  const reviewStarted = historyAsc.some((entry) => entry.status === 'under_review') || status === 'under_review'
  const decided = status === 'accepted' || status === 'declined'

  return (
    <PageShell>
      <PageHeader
      eyebrow={`Application ${app.reference ?? ''} · ${STATUS_LABELS[status]}`}
      title={headerCopy.title}
      description={headerCopy.description}
        actions={
          !paymentPaid && status === 'submitted' ? (
            <Link to="/account/payments" className="btn btn-primary">
              <span>Continue to payment</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
          ) : (
            <Link to="/account/dashboard" className="btn btn-secondary">
              <span>Back to dashboard</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
          )
        }
      />

      {status === 'accepted' && (
        <div className="mt-6">
          <Notice tone="success" title="Place accepted">
            Welcome to MP Academy. Keep your contact details up to date and watch for next-step information from the admissions team.
          </Notice>
        </div>
      )}
      {status === 'declined' && (
        <div className="mt-6">
          <Notice
            tone="info"
            title="Contact admissions"
            action={
              <Link to="/help/contact" className="btn btn-secondary btn-sm">
                <span>Contact us</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            }
          >
            If you would like feedback on this decision, our team is happy to help.
          </Notice>
        </div>
      )}
      {status === 'submitted' && !paymentPaid && (
        <div className="mt-6">
          <Notice
            tone="warning"
            title="Waiting for payment verification"
            action={
              <Link to="/account/payments" className="btn btn-primary btn-sm">
                <span>Go to payments</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            }
          >
            {app.payment?.status === 'pending'
              ? 'Your payment has not been confirmed by the payment provider yet. If you have already paid, it will update as soon as the verified notification arrives.'
              : 'Your application cannot move into review until the programme fee has been paid and verified.'}
          </Notice>
        </div>
      )}

      {status !== 'declined' && app.timetable && (
        <div className="mt-6">
          <TimetablePanel timetable={app.timetable} />
        </div>
      )}

      <div className="mt-7 grid gap-6 lg:grid-cols-[1.25fr_0.75fr]">
        <div className="space-y-6">
          <section className="panel p-5 sm:p-6" aria-labelledby="progress-heading">
            <p className="eyebrow">Progress</p>
            <h2 id="progress-heading" className="mt-1 text-xl font-semibold">Where your application is now</h2>

            <ol className="mt-6 grid gap-3 sm:grid-cols-3">
              <ProgressStep
                number="01"
                title="Submitted"
                detail={app.submittedAt ? formatDateTime(app.submittedAt) : 'Received'}
                state="complete"
              />
              <ProgressStep
                number="02"
                title="Under review"
                detail={
                  status === 'submitted'
                    ? paymentPaid ? 'Queued for review' : 'Waiting for verified payment'
                    : reviewStarted ? 'Reviewed by admissions' : status === 'declined' ? 'Closed before review' : 'In progress'
                }
                state={reviewStarted ? 'complete' : status === 'submitted' ? 'current' : 'upcoming'}
              />
              <ProgressStep
                number="03"
                title="Decision"
                detail={decided ? STATUS_LABELS[status] : 'Not yet decided'}
                state={decided ? (status === 'accepted' ? 'complete' : 'declined') : 'upcoming'}
              />
            </ol>

            {status === 'under_review' && (
              <p className="mt-5 flex items-start gap-2 border border-blue/25 bg-[#eef7fb] p-3 text-sm leading-relaxed text-[#36566b]">
                <Clock3 size={17} className="mt-0.5 flex-none text-[#0f5f82]" aria-hidden="true" />
                Applications are reviewed in the order they become ready. You will see the decision here and receive an email update when available.
              </p>
            )}
          </section>

          <section className="panel p-5 sm:p-6" aria-labelledby="details-heading">
            <p className="eyebrow">Your application</p>
            <h2 id="details-heading" className="mt-1 text-xl font-semibold">Submitted details</h2>
            {app.applicant ? (
              <dl className="mt-5 grid gap-x-8 gap-y-4 sm:grid-cols-2">
                <Detail label="Applicant" value={`${app.applicant.firstName} ${app.applicant.lastName}`} />
                <Detail label="Date of birth" value={app.applicant.dateOfBirth} />
                <Detail label="Identity document" value={`${app.applicant.idType === 'sa_id' ? 'SA ID' : 'Passport'} · ${app.applicant.idNumberMasked}`} />
                <Detail label="Grade" value={`Grade ${app.applicant.grade}`} />
                <Detail label="School" value={app.applicant.schoolName} />
                <Detail label="Province" value={app.applicant.province} />
                <Detail label="Email" value={app.applicant.email} />
                <Detail label="Phone" value={app.applicant.phone} />
                <Detail
                  label="Programme subjects"
                  value={(app.subjectsChosen ?? []).map((slug) => SUBJECT_BY_SLUG[slug].name).join(' + ') || '—'}
                />
                <Detail label="Academic year" value={app.academicYear ? String(app.academicYear) : '—'} />
              </dl>
            ) : (
              <Notice tone="warning" title="Encrypted details unavailable">Your submitted details could not be decrypted for display, but your application is safely recorded. Contact admissions if this continues.</Notice>
            )}
            <p className="mt-6 border-t border-mist pt-4 text-xs leading-relaxed text-[#6a7f91]">
              For your privacy, your full ID or passport number is hidden here. Admissions staff can view it securely during review.
            </p>
          </section>

          <section className="panel p-5 sm:p-6" aria-labelledby="history-heading">
            <p className="eyebrow">Status history</p>
            <h2 id="history-heading" className="mt-1 text-xl font-semibold">Updates on your application</h2>
            <ol className="mt-5 space-y-4">
              {[...historyAsc].reverse().map((entry, index) => (
                <li key={`${entry.status}-${entry.at}-${index}`} className="flex gap-3.5">
                  <span className={cn('mt-1 h-2.5 w-2.5 flex-none', entry.status === 'accepted' ? 'bg-teal' : entry.status === 'declined' ? 'bg-[#8c1d17]' : 'bg-gold')} aria-hidden="true" />
                  <div>
                    <p className="font-display text-sm font-semibold text-navy">{STATUS_LABELS[entry.status]}</p>
                    <p className="mt-0.5 text-xs text-[#63798b]">{formatDateTime(entry.at)}</p>
                    {entry.note && <p className="mt-1.5 text-sm leading-relaxed text-[#4b6275]">{entry.note}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </div>

        <aside className="space-y-5">
          <section className="panel border-t-4 border-t-gold p-5" aria-labelledby="payment-heading">
            <p className="eyebrow">Programme fee</p>
            <h2 id="payment-heading" className="mt-1 text-lg font-semibold">Payment</h2>
            <p className="mt-3 font-display text-3xl font-semibold text-navy">{formatZar((app.payment?.amountCents ?? app.amountDueCents ?? 0) / 100)}</p>
            <p className="mt-1 text-xs text-[#62788a]">
              {app.payment?.status === 'paid'
                ? `Paid and verified${app.payment.paidAt ? ` on ${formatDateTime(app.payment.paidAt)}` : ''}`
                : app.payment?.status === 'pending'
                  ? 'Payment created — awaiting verified confirmation'
                  : app.payment?.status === 'cancelled' || app.payment?.status === 'failed'
                    ? 'Previous payment did not complete'
                    : 'Not paid yet'}
            </p>
            <div className="mt-5">
              {paymentPaid ? (
                <span className="tag tag-teal"><CheckCircle2 size={12} aria-hidden="true" /> Payment verified</span>
              ) : status === 'submitted' ? (
                <Link to="/account/payments" className="btn btn-primary btn-block">
                  <span>{app.payment?.status === 'pending' ? 'View payment' : 'Pay programme fee'}</span>
                  <span className="btn-chevron" aria-hidden="true">→</span>
                </Link>
              ) : (
                <span className="tag tag-red"><XCircle size={12} aria-hidden="true" /> Not paid</span>
              )}
            </div>
          </section>

          <section className="panel p-5" aria-labelledby="documents-heading">
            <p className="eyebrow">Supporting documents</p>
            <h2 id="documents-heading" className="mt-1 text-lg font-semibold">Uploaded files</h2>
            {(app.documents ?? []).length === 0 ? (
              <p className="mt-3 text-sm text-[#62788a]">No documents are listed on this application.</p>
            ) : (
              <ul className="mt-3 space-y-2.5">
                {(app.documents ?? []).map((doc) => (
                  <li key={doc.id}>
                    <a
                      href={`/api/documents/${doc.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group flex items-start gap-3 border border-line p-3 transition-colors hover:border-teal hover:bg-[#f4faf9]"
                    >
                      <FileText size={16} className="mt-0.5 flex-none text-teal-deep" aria-hidden="true" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-navy">{doc.originalName}</span>
                        <span className="mt-0.5 block text-[0.7rem] uppercase tracking-[0.1em] text-[#667c8e]">
                          {doc.kind === 'id' ? 'Identity' : doc.kind === 'results' ? 'Results' : 'Consent'} · {Math.max(1, Math.round(doc.sizeBytes / 1024))} KB
                        </span>
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            )}
            <p className="mt-4 text-xs leading-relaxed text-[#6a7f91]">Documents are private and only open for you and authorised admissions staff.</p>
          </section>

          <section className="panel-dark p-5">
            <p className="eyebrow eyebrow-gold">Need to change something?</p>
            <p className="mt-2 text-sm leading-relaxed text-white/70">
              Submitted applications are read-only. If something is wrong, contact our admissions team and quote your reference {app.reference}.
            </p>
            <Link to="/help/contact" className="btn btn-on-dark btn-block mt-4">
              <span>Contact admissions</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
          </section>
        </aside>
      </div>
    </PageShell>
  )
}

function ProgressStep({
  number,
  title,
  detail,
  state,
}: {
  number: string
  title: string
  detail: string
  state: 'complete' | 'current' | 'upcoming' | 'declined'
}) {
  const styles = {
    complete: 'border-teal bg-[#eef8f6]',
    current: 'border-gold bg-[#fdf5e4]',
    upcoming: 'border-line bg-paper',
    declined: 'border-red/30 bg-[#fbeeed]',
  } as const
  return (
    <li className={cn('border p-4', styles[state])}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-[0.68rem] font-semibold tracking-[0.14em] text-[#5e7486]">STEP {number}</span>
        {state === 'complete' ? (
          <span className="flex h-5 w-5 items-center justify-center bg-teal text-white" aria-label="Complete"><Check size={13} strokeWidth={3} aria-hidden="true" /></span>
        ) : state === 'declined' ? (
          <XCircle size={17} className="text-[#8c1d17]" aria-hidden="true" />
        ) : (
          <span className={cn('h-2 w-2', state === 'current' ? 'bg-gold' : 'bg-[#b9c6cf]')} aria-hidden="true" />
        )}
      </div>
      <p className="mt-3 font-display text-[0.95rem] font-semibold text-navy">{title}</p>
      <p className="mt-1 text-xs leading-relaxed text-[#5b7183]">{detail}</p>
    </li>
  )
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-[#6b8092]">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-navy">{value}</dd>
    </div>
  )
}
