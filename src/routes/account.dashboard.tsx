import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import {
  ArrowUpRight,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  FileText,
  MessageCircle,
  ReceiptText,
  Sparkles,
  Trophy,
} from 'lucide-react'
import { SubjectCodeTile } from '@/components/SubjectGlyph'
import { TimetablePanel } from '@/components/timetable/TimetablePanel'
import { Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { ASSESSMENT_RULES, STATUS_LABELS, SUBJECTS, SUBJECT_BY_SLUG, formatZar, type ApplicationStatus } from '@/lib/constants'
import { formatDate, formatDateTime } from '@/lib/format'
import { requireStudentRoute } from '@/lib/guards'
import { getDashboardFn } from '@/server/assessment.functions'

export const Route = createFileRoute('/account/dashboard')({
  head: () => ({
    meta: [
      { title: 'Learner dashboard | MP Academy' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  beforeLoad: requireStudentRoute,
  loader: ({ context }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['dashboard'],
      queryFn: () => getDashboardFn(),
    }),
  component: DashboardPage,
})

function DashboardPage() {
  const fetchDashboard = useServerFn(getDashboardFn)
  const { data: result } = useSuspenseQuery({ queryKey: ['dashboard'], queryFn: () => fetchDashboard() })

  if (!result.ok) {
    return (
      <PageShell>
        <PageHeader eyebrow="Dashboard" title="Your route" />
        <Notice tone="danger" title="We could not load your dashboard">{result.error}</Notice>
      </PageShell>
    )
  }

  const data = result.data
  const rawName = data.user.username ?? data.user.email.split('@')[0] ?? 'learner'
  const name = rawName.replace(/[._-]+/g, ' ')
  const displayName = name.charAt(0).toUpperCase() + name.slice(1)
  const entranceComplete = data.entrance.passedSubjects.length >= 1
  const inProgress = data.recent.find((item) => item.status === 'in_progress')
  const nextLesson = data.lessons.next[0]
  const lessonProgress = data.lessons.totalForGrade ? Math.round((data.lessons.completedCount / data.lessons.totalForGrade) * 100) : 0
  const selectedPapers = data.entrance.papers
  const applicationStatus = data.enrolment.applicationStatus as ApplicationStatus | 'draft' | null
  const paymentPaid = data.enrolment.paymentStatus === 'paid'

  return (
    <PageShell>
      <PageHeader
        eyebrow={`Grade ${data.user.grade} learner · Dashboard`}
        title={`${displayName}, your route is taking shape.`}
        description="Here is where you stand right now — and the single best next step to take. Everything updates as soon as you submit a paper or change your application."
        actions={
          inProgress ? (
            <Link to="/assessments/paper/$attemptId" params={{ attemptId: inProgress.id }} className="btn btn-primary">
              <span className="flex items-center gap-2"><Clock3 size={16} aria-hidden="true" /> Resume paper</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
          ) : (
            <Link to="/assessments" className="btn btn-primary">
              <span>Start an assessment</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
          )
        }
      />

      {inProgress && (
        <div className="mt-6">
          <Notice tone="warning" title={`${inProgress.kind === 'entrance' ? `${inProgress.subjectName} entrance paper` : inProgress.topic} is still open`}>
            Your 20-minute timer continues to run until you submit or it expires. Resume it now to keep your answers.
          </Notice>
        </div>
      )}

      <div className="mt-7 grid gap-px border border-line bg-line sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCell
          label="Entrance papers passed"
          value={String(data.entrance.passedSubjects.length)}
          note={
            entranceComplete
              ? 'Registration unlocked'
              : data.entrance.choice?.length === 1
                ? 'Pass your chosen paper to unlock registration'
                : 'Pass one chosen paper to unlock registration'
          }
          icon={<ClipboardCheck size={18} aria-hidden="true" />}
          tone={entranceComplete ? 'teal' : 'navy'}
        />
        <SummaryCell
          label="Topic quizzes completed"
          value={String(data.quizzes.completed)}
          note={data.quizzes.averagePercentage === null ? 'No quiz attempts yet' : `${data.quizzes.averagePercentage}% average score`}
          icon={<Trophy size={18} aria-hidden="true" />}
        />
        <SummaryCell
          label="Lessons completed"
          value={`${data.lessons.completedCount}/${data.lessons.totalForGrade}`}
          note={`Grade ${data.user.grade} lesson library`}
          icon={<BookOpen size={18} aria-hidden="true" />}
        />
        <SummaryCell
          label="Application"
          value={
            data.enrolment.applicationSubmitted && applicationStatus
              ? STATUS_LABELS[applicationStatus as ApplicationStatus] ?? 'Submitted'
              : data.enrolment.canRegister
                ? 'Unlocked'
                : 'Locked'
          }
          note={
            paymentPaid
              ? 'Payment verified'
              : data.enrolment.paymentStatus === 'pending'
                ? 'Payment pending'
                : data.enrolment.canRegister
                  ? 'Ready when you are'
                  : 'Pass an entrance paper first'
          }
          icon={<FileText size={18} aria-hidden="true" />}
          tone={entranceComplete ? 'teal' : 'navy'}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="space-y-6">
          <section className="panel" aria-labelledby="entrance-heading">
            <div className="flex flex-col gap-3 border-b border-line p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div>
                <p className="eyebrow">Entrance assessment</p>
                <h2 id="entrance-heading" className="mt-1 text-xl font-semibold">Your entrance route</h2>
              </div>
              <Link to="/assessments/entrance" className="btn btn-secondary btn-sm flex-none">
                <span>Open entrance hub</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            </div>

            {!data.entrance.choice ? (
              <div className="p-5 sm:p-6">
                <p className="text-sm leading-relaxed text-[#4f6679]">
                  You have not chosen your entrance subjects yet. Choose one subject to study on its own, or a pair from Mathematics, Physics and Life Sciences — your selection locks when you start the first paper.
                </p>
                <Link to="/assessments/entrance" className="btn btn-primary mt-5">
                  <span>Choose your subject</span>
                  <span className="btn-chevron" aria-hidden="true">→</span>
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-mist">
                {selectedPapers.map((paper) => {
                  const subject = SUBJECT_BY_SLUG[paper.subject as keyof typeof SUBJECT_BY_SLUG]
                  const active = paper.attempts.find((attempt) => attempt.status === 'in_progress')
                  return (
                    <li key={paper.subject} className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
                      <div className="flex items-center gap-4">
                        <SubjectCodeTile subject={paper.subject} size="sm" />
                        <div>
                          <p className="font-display text-[0.95rem] font-semibold text-navy">{subject.name}</p>
                          <p className="mt-0.5 text-xs leading-relaxed text-[#62788a]">
                            {paper.decision.attemptsUsed}/3 attempts used
                            {paper.decision.bestScore !== null ? ` · Best ${paper.decision.bestScore}/20` : ' · Not yet attempted'}
                          </p>
                          {paper.decision.reason === 'cooldown' && paper.decision.nextAttemptAt && (
                            <p className="mt-1 text-xs font-medium text-[#765417]">Next attempt opens {formatDateTime(paper.decision.nextAttemptAt)}</p>
                          )}
                        </div>
                      </div>
                      <div className="flex flex-none items-center gap-3">
                        {paper.decision.reason === 'passed' ? (
                          <span className="tag tag-teal"><CheckCircle2 size={12} aria-hidden="true" /> Passed</span>
                        ) : active ? (
                          <Link to="/assessments/paper/$attemptId" params={{ attemptId: active.id }} className="btn btn-primary btn-sm">
                            <span>Resume</span>
                            <span className="btn-chevron" aria-hidden="true">→</span>
                          </Link>
                        ) : (
                          <span className="tag">{paper.decision.reason === 'eligible' ? 'Ready' : paper.decision.reason === 'cooldown' ? 'Waiting' : paper.decision.reason === 'in_progress' ? 'In progress' : 'Closed'}</span>
                        )}
                      </div>
                    </li>
                  )
                })}
              </ul>
            )}

            {entranceComplete && (
              <div className="border-t border-teal/25 bg-[#eef8f6] p-5 sm:px-6">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-display text-sm font-semibold text-teal-deep">
                      {data.entrance.passedSubjects.length === 1
                        ? `${SUBJECT_BY_SLUG[data.entrance.passedSubjects[0]!].name} passed — registration is unlocked`
                        : 'Both entrance papers passed — registration is unlocked'}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#456174]">
                      {data.enrolment.applicationSubmitted
                        ? 'Your application has been submitted. Track its progress under Application Status.'
                        : 'Complete the six-step application and choose the subject or subjects you will study.'}
                    </p>
                  </div>
                  <Link
                    to={data.enrolment.applicationSubmitted ? '/account/application' : '/account/registration'}
                    className="btn btn-primary btn-sm flex-none"
                  >
                    <span>{data.enrolment.applicationSubmitted ? 'View application' : 'Continue registration'}</span>
                    <span className="btn-chevron" aria-hidden="true">→</span>
                  </Link>
                </div>
              </div>
            )}
          </section>

          <section className="panel" aria-labelledby="weak-topics-heading">
            <div className="flex flex-col gap-3 border-b border-line p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
              <div>
                <p className="eyebrow">Targeted practice</p>
                <h2 id="weak-topics-heading" className="mt-1 text-xl font-semibold">Topics worth another look</h2>
              </div>
              <Link to="/assessments/quizzes" className="btn btn-secondary btn-sm flex-none">
                <span>All topic quizzes</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            </div>
            {data.quizzes.weakTopics.length === 0 ? (
              <div className="p-5 sm:p-6">
                <p className="text-sm leading-relaxed text-[#4f6679]">
                  {data.quizzes.completed === 0
                    ? 'Complete a topic quiz and your weaker topics will appear here automatically.'
                    : 'No quiz topic is below the 65% pass mark right now. Keep going.'}
                </p>
                <Link to="/assessments/quizzes" className="btn btn-primary mt-4">
                  <span>{data.quizzes.completed === 0 ? 'Try a topic quiz' : 'Practise another topic'}</span>
                  <span className="btn-chevron" aria-hidden="true">→</span>
                </Link>
              </div>
            ) : (
              <ul className="divide-y divide-mist">
                {data.quizzes.weakTopics.map((item) => (
                  <li key={`${item.subject}-${item.topic}`} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div className="flex items-start gap-3.5">
                      <SubjectCodeTile subject={item.subject} size="sm" />
                      <div>
                        <p className="font-display text-[0.92rem] font-semibold text-navy">{item.topic}</p>
                        <p className="mt-0.5 text-xs text-[#62788a]">
                          {item.subjectName} · Best {item.bestScore}/20 · {item.attemptsUsed} {item.attemptsUsed === 1 ? 'attempt' : 'attempts'}
                        </p>
                      </div>
                    </div>
                    <Link
                      to="/assessments/quizzes"
                      search={{ subject: item.subject, topic: item.topic }}
                      className="btn btn-secondary btn-sm flex-none self-start sm:self-auto"
                    >
                      <span>Practise this topic</span>
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="panel" aria-labelledby="recent-heading">
            <div className="flex items-center justify-between gap-4 border-b border-line p-5 sm:px-6">
              <div>
                <p className="eyebrow">Recent activity</p>
                <h2 id="recent-heading" className="mt-1 text-xl font-semibold">Latest results</h2>
              </div>
              <Link to="/assessments/results" className="font-display text-sm font-semibold text-teal-deep hover:text-navy">
                View all
              </Link>
            </div>
            {data.recent.length === 0 ? (
              <p className="p-5 text-sm leading-relaxed text-[#4f6679] sm:p-6">Your submitted papers will appear here.</p>
            ) : (
              <ul className="divide-y divide-mist">
                {data.recent.map((item) => (
                  <li key={item.id} className="flex items-center justify-between gap-4 px-5 py-3.5 sm:px-6">
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-semibold text-navy">
                        {item.kind === 'entrance' ? `${item.subjectName} entrance paper` : item.topic}
                      </p>
                      <p className="mt-0.5 text-xs text-[#62788a]">
                        {item.status === 'in_progress'
                          ? 'In progress — resume from above'
                          : `${item.submittedAt ? formatDate(item.submittedAt) : 'Not submitted'} · Attempt ${item.attemptNumber}`}
                      </p>
                    </div>
                    <div className="flex flex-none items-center gap-3">
                      <span className="font-display text-sm font-semibold text-navy">
                        {item.score === null ? '—' : `${item.score}/${item.maxScore}`}
                      </span>
                      <Link
                        to={item.status === 'in_progress' ? '/assessments/paper/$attemptId' : '/assessments/results/$attemptId'}
                        params={{ attemptId: item.id }}
                        className="btn btn-secondary btn-sm"
                      >
                        <span>{item.status === 'in_progress' ? 'Resume' : 'View'}</span>
                        <span className="btn-chevron" aria-hidden="true">→</span>
                      </Link>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <aside className="space-y-6">
          <section className="panel" aria-labelledby="lessons-heading">
            <div className="border-b border-line p-5">
              <p className="eyebrow">Keep learning</p>
              <h2 id="lessons-heading" className="mt-1 text-xl font-semibold">Your next lessons</h2>
            </div>
            <div className="p-5">
              <div className="flex items-center justify-between gap-3 text-xs font-medium text-[#5c7285]">
                <span>Grade {data.user.grade} progress</span>
                <span>{data.lessons.completedCount}/{data.lessons.totalForGrade} complete</span>
              </div>
              <div className="mt-2 h-2 w-full bg-mist" aria-hidden="true">
                <div className="h-full bg-teal transition-[width] duration-500" style={{ width: `${lessonProgress}%` }} />
              </div>

              {data.lessons.next.length === 0 ? (
                <div className="mt-5 border border-teal/30 bg-[#eef8f6] p-4 text-sm leading-relaxed text-[#3c5a6c]">
                  You have completed every Grade {data.user.grade} lesson. Revisit any lesson from the library whenever you want.
                </div>
              ) : (
                <ul className="mt-4 space-y-2.5">
                  {data.lessons.next.map((lesson) => (
                    <li key={lesson.id}>
                      <Link
                        to="/lessons/$slug"
                        params={{ slug: lesson.slug }}
                        className="group flex items-start gap-3 border border-line bg-white p-3.5 transition-colors hover:border-teal hover:bg-[#f4faf9]"
                      >
                        <BookOpen size={16} className="mt-1 flex-none text-teal-deep" aria-hidden="true" />
                        <span className="min-w-0 flex-1">
                          <span className="block font-display text-[0.86rem] font-semibold leading-snug text-navy">{lesson.title}</span>
                          <span className="mt-1 block text-[0.72rem] text-[#647a8c]">{lesson.subjectName} · {lesson.estimatedMinutes} min read</span>
                        </span>
                        <ArrowUpRight size={15} className="mt-1 flex-none text-[#8a9baa] transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-teal-deep" aria-hidden="true" />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
              <Link to="/lessons" className="btn btn-secondary btn-block mt-4">
                <span>Open lesson library</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            </div>
          </section>

          {data.enrolment.timetable && applicationStatus !== 'declined' && (
            <TimetablePanel timetable={data.enrolment.timetable} compact />
          )}

          <section className="panel" aria-labelledby="enrolment-heading">
            <div className="border-b border-line p-5">
              <p className="eyebrow">Enrolment</p>
              <h2 id="enrolment-heading" className="mt-1 text-xl font-semibold">Application &amp; payment</h2>
            </div>
            <div className="p-5">
              <dl className="space-y-3 text-sm">
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-[#5c7285]">Application</dt>
                  <dd className="text-right font-medium text-navy">
                    {data.enrolment.applicationSubmitted && applicationStatus
                      ? STATUS_LABELS[applicationStatus as ApplicationStatus] ?? 'Submitted'
                      : data.enrolment.canRegister ? 'Not started' : 'Locked'}
                  </dd>
                </div>
                <div className="flex items-start justify-between gap-3">
                  <dt className="text-[#5c7285]">Payment</dt>
                  <dd className="text-right font-medium text-navy">
                    {paymentPaid ? 'Paid' : data.enrolment.paymentStatus === 'pending' ? 'Pending' : 'Not created'}
                  </dd>
                </div>
                {data.enrolment.amountCents !== null && (
                  <div className="flex items-start justify-between gap-3">
                    <dt className="text-[#5c7285]">Amount</dt>
                    <dd className="text-right font-medium text-navy">{formatZar(data.enrolment.amountCents / 100)}</dd>
                  </div>
                )}
              </dl>

              <div className="mt-5 flex flex-col gap-2.5">
                {data.enrolment.applicationSubmitted ? (
                  <>
                    <Link to="/account/application" className="btn btn-primary btn-block">
                      <span>Track application</span>
                      <span className="btn-chevron" aria-hidden="true">→</span>
                    </Link>
                    <Link to="/account/payments" className="btn btn-secondary btn-block">
                      <span className="flex items-center gap-2"><ReceiptText size={15} aria-hidden="true" /> Payments</span>
                      <span className="btn-chevron" aria-hidden="true">→</span>
                    </Link>
                  </>
                ) : data.enrolment.canRegister ? (
                  <Link to="/account/registration" className="btn btn-primary btn-block">
                    <span>Continue registration</span>
                    <span className="btn-chevron" aria-hidden="true">→</span>
                  </Link>
                ) : (
                  <div className="border border-line bg-paper p-4 text-xs leading-relaxed text-[#5c7285]">
                    Registration unlocks once you pass an entrance paper for the subject you want to study. You have {data.entrance.passedSubjects.length} entrance paper{data.entrance.passedSubjects.length === 1 ? '' : 's'} passed so far.
                  </div>
                )}
              </div>
            </div>
          </section>

          <section className="panel-dark relative overflow-hidden p-5">
            <div className="absolute -right-3 -top-3 text-gold/15" aria-hidden="true">
              <FourPointDecor />
            </div>
            <div className="relative">
              <p className="eyebrow eyebrow-gold flex items-center gap-2">
                <Sparkles size={13} aria-hidden="true" /> Sona · Study coach
              </p>
              <h2 className="mt-2 text-xl font-semibold text-white">Stuck on a concept?</h2>
              <p className="mt-2.5 text-sm leading-relaxed text-white/66">
                Ask Sona for a full explanation: the concept, a step-by-step method, a worked example and a check question. Sona pauses automatically while any assessment is open.
              </p>
              <button
                type="button"
                className="btn btn-on-dark btn-block mt-4"
                onClick={() => window.dispatchEvent(new CustomEvent('mp:open-sona'))}
              >
                <span className="flex items-center gap-2"><MessageCircle size={15} aria-hidden="true" /> Ask Sona a question</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </button>
              <p className="mt-3 flex items-center gap-1.5 text-[0.68rem] uppercase tracking-[0.12em] text-white/35">
                <Clock3 size={12} aria-hidden="true" />
                Rate limited to keep answers focused
              </p>
            </div>
          </section>
        </aside>
      </div>

      <p className="mt-8 text-xs leading-relaxed text-[#6b8091]">
        Reminder: a pass is {ASSESSMENT_RULES.passScore}/20. Rewrites open 24 hours after 50–64% and 31 days below 50%, with a maximum of three attempts per paper. Entrance answers are never revealed.
      </p>
    </PageShell>
  )
}

function SummaryCell({
  label,
  value,
  note,
  icon,
  tone = 'navy',
}: {
  label: string
  value: string
  note: string
  icon: React.ReactNode
  tone?: 'navy' | 'teal'
}) {
  return (
    <div className="bg-white p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-[#63798b]">{label}</p>
        <span className={`flex h-8 w-8 flex-none items-center justify-center border ${tone === 'teal' ? 'border-teal/30 bg-[#e9f5f3] text-teal-deep' : 'border-line bg-paper text-navy'}`}>
          {icon}
        </span>
      </div>
      <p className="mt-3 font-display text-[1.7rem] font-semibold leading-none text-navy">{value}</p>
      <p className="mt-2 text-xs font-medium text-[#62788a]">{note}</p>
    </div>
  )
}

function FourPointDecor() {
  return (
    <svg width="150" height="150" viewBox="0 0 24 24" fill="currentColor">
      <path d="M12 0c.6 6.7 4.7 10.8 12 12-7.3 1.2-11.4 5.3-12 12-.6-6.7-4.7-10.8-12-12C7.3 10.8 11.4 6.7 12 0Z" />
    </svg>
  )
}
