import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { ArrowLeft, CalendarClock, Check, CheckCircle2, X, XCircle } from 'lucide-react'
import { MathText } from '@/components/MathText'
import { Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { formatDateTime } from '@/lib/format'
import { requireStudentRoute } from '@/lib/guards'
import { getResultFn } from '@/server/assessment.functions'

export const Route = createFileRoute('/assessments/results/$attemptId')({
  head: () => ({
    meta: [{ title: 'Assessment result | MP Academy' }],
  }),
  beforeLoad: requireStudentRoute,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['result', params.attemptId],
      queryFn: () => getResultFn({ data: { attemptId: params.attemptId } }),
    }),
  component: ResultDetailPage,
})

function ResultDetailPage() {
  const { attemptId } = Route.useParams()
  const fetchResult = useServerFn(getResultFn)
  const { data: result } = useSuspenseQuery({
    queryKey: ['result', attemptId],
    queryFn: () => fetchResult({ data: { attemptId } }),
  })

  if (!result.ok) {
    return (
      <PageShell>
        <PageHeader eyebrow="Assessments · Result" title="Result unavailable" />
        <Notice tone="danger" title="We could not load this result">{result.error}</Notice>
      </PageShell>
    )
  }

  const detail = result.data

  if (detail.state === 'in_progress') {
    return (
      <PageShell>
        <Notice
          tone="warning"
          title="This paper is still in progress"
          action={
            <Link to="/assessments/paper/$attemptId" params={{ attemptId }} className="btn btn-primary btn-sm">
              <span>Resume paper</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
          }
        >
          Your result will be available once you submit the paper.
        </Notice>
      </PageShell>
    )
  }

  if (detail.state === 'missing' || !detail.kind) {
    return (
      <PageShell>
        <PageHeader eyebrow="Assessments · Result" title="We could not find that paper." description="It may have been removed, or the link may be incomplete." />
        <Link to="/assessments/results" className="btn btn-primary mt-6">
          <span>Back to results</span>
          <span className="btn-chevron" aria-hidden="true">→</span>
        </Link>
      </PageShell>
    )
  }

  const isEntrance = detail.kind === 'entrance'
  const expired = detail.status === 'expired'
  const title = isEntrance ? `${detail.subjectName} entrance paper` : detail.topic ?? 'Topic quiz'
  const score = detail.score ?? 0

  return (
    <PageShell>
      <Link to="/assessments/results" className="inline-flex items-center gap-2 font-display text-sm font-semibold text-teal-deep hover:text-navy">
        <ArrowLeft size={16} aria-hidden="true" />
        All results
      </Link>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <section className="panel-dark relative overflow-hidden p-7 sm:p-9">
          <p className="eyebrow eyebrow-gold">{isEntrance ? 'Entrance assessment' : 'Topic quiz'} · Attempt {detail.attemptNumber}</p>
          <h1 className="mt-3 text-balance text-3xl font-semibold text-white sm:text-4xl">{title}</h1>
          <p className="mt-2 text-sm text-white/58">
            Grade {detail.grade} · {isEntrance ? detail.subjectName : detail.subjectName}
            {detail.submittedAt ? ` · ${formatDateTime(detail.submittedAt)}` : ''}
          </p>

          <div className="mt-8 flex flex-wrap items-end gap-x-8 gap-y-5">
            <div>
              <p className="font-display text-6xl font-semibold leading-none text-white sm:text-7xl">
                {score}
                <span className="text-2xl font-normal text-white/45">/{detail.maxScore}</span>
              </p>
              <p className="mt-3 text-sm font-medium text-white/60">{detail.percentage}% · Pass mark 13/20</p>
            </div>
            <div className="pb-1">
              {expired ? (
                <span className="inline-flex items-center gap-2 border border-white/25 bg-white/8 px-4 py-2.5 font-display text-sm font-semibold text-white">
                  <XCircle size={17} aria-hidden="true" /> Expired — not submitted
                </span>
              ) : detail.passed ? (
                <span className="inline-flex items-center gap-2 border border-teal bg-teal px-4 py-2.5 font-display text-sm font-semibold text-white">
                  <CheckCircle2 size={17} aria-hidden="true" /> Passed
                </span>
              ) : (
                <span className="inline-flex items-center gap-2 border border-gold bg-gold px-4 py-2.5 font-display text-sm font-semibold text-navy">
                  <XCircle size={17} aria-hidden="true" /> Not passed yet
                </span>
              )}
            </div>
          </div>

          <div className="mt-8 h-2 w-full bg-white/12" aria-hidden="true">
            <div className="h-full bg-gold" style={{ width: `${Math.max(0, Math.min(100, detail.percentage ?? 0))}%` }} />
          </div>
        </section>

        <section className="panel flex flex-col p-6 sm:p-8">
          <p className="eyebrow">What happens next</p>
          {expired ? (
            <>
              <h2 className="mt-2 text-2xl font-semibold">The timer ran out.</h2>
              <p className="mt-3 text-[0.95rem] leading-relaxed text-[#52697c]">
                This paper was not submitted before the 20 minutes ended, so it counts as 0 out of 20. The retake rules treat an expired attempt exactly like a score below 50%.
              </p>
            </>
          ) : detail.passed ? (
            <>
              <h2 className="mt-2 text-2xl font-semibold">You cleared the bar.</h2>
              <p className="mt-3 text-[0.95rem] leading-relaxed text-[#52697c]">
                {isEntrance
                  ? 'This paper is passed and locked in. Once both of your entrance papers are passed, registration unlocks automatically.'
                  : 'You have mastered this topic quiz. You can move on to the next topic, or review the worked answers below.'}
              </p>
            </>
          ) : (
            <>
              <h2 className="mt-2 text-2xl font-semibold">Not there yet — and that is useful information.</h2>
              <p className="mt-3 text-[0.95rem] leading-relaxed text-[#52697c]">{detail.retake?.message}</p>
              {detail.retake?.nextAttemptAt && (
                <p className="mt-4 flex items-start gap-2 border border-gold/50 bg-[#fdf5e4] p-3 text-sm leading-relaxed text-[#624913]">
                  <CalendarClock size={17} className="mt-0.5 flex-none" aria-hidden="true" />
                  <span>Your next attempt opens on <strong className="font-semibold">{formatDateTime(detail.retake.nextAttemptAt)}</strong>.</span>
                </p>
              )}
            </>
          )}

          <div className="mt-auto flex flex-col gap-3 pt-7">
            {detail.retake?.allowed && (
              <Link
                to={isEntrance ? '/assessments/entrance' : '/assessments/quizzes'}
                className="btn btn-primary"
              >
                <span>{isEntrance ? 'Go to entrance papers' : 'Return to topic quizzes'}</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            )}
            {isEntrance && detail.passed && (
              <Link to="/assessments/entrance" className="btn btn-secondary">
                <span>Check your entrance route</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            )}
            {!isEntrance && (
              <Link to="/account/dashboard" className="btn btn-secondary">
                <span>Back to dashboard</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            )}
          </div>
        </section>
      </div>

      {isEntrance ? (
        <div className="mt-6">
          <Notice tone="info" title="Entrance answers stay private">
            We never release the correct answers, selected answers or explanations for entrance papers. Use your score and the retake guidance to decide what to revise next — your lessons and topic quizzes are the place to do that.
          </Notice>
        </div>
      ) : detail.review && detail.review.length > 0 ? (
        <section aria-labelledby="review-heading" className="mt-10">
          <div className="flex flex-col gap-2 border-b border-line pb-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="eyebrow">Worked feedback</p>
              <h2 id="review-heading" className="mt-1 text-2xl font-semibold">Review every question</h2>
            </div>
            <p className="text-sm text-[#62788a]">
              {detail.review.filter((item) => item.isCorrect).length} of {detail.review.length} correct
            </p>
          </div>

          <ol className="mt-6 space-y-4">
            {detail.review.map((item, index) => (
              <li key={item.id} className="panel overflow-hidden">
                <div className="flex items-start gap-4 border-b border-line px-5 py-4 sm:px-6">
                  <span className={`flex h-7 w-7 flex-none items-center justify-center ${item.isCorrect ? 'bg-teal text-white' : 'bg-[#f8e6e4] text-[#8c1d17]'}`} aria-hidden="true">
                    {item.isCorrect ? <Check size={16} strokeWidth={3} /> : <X size={16} strokeWidth={3} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#6a7f91]">Question {index + 1}</p>
                    <MathText as="p" text={item.prompt} className="mt-1.5 block font-display text-[0.98rem] font-semibold leading-relaxed text-navy" />
                  </div>
                  <span className={`hidden flex-none sm:inline-flex ${item.isCorrect ? 'tag tag-teal' : 'tag tag-red'}`}>
                    {item.isCorrect ? 'Correct · 2 marks' : 'Incorrect · 0 marks'}
                  </span>
                </div>

                <div className="px-5 py-5 sm:px-6">
                  <ol className="space-y-2">
                    {item.options.map((option, optionIndex) => {
                      const isCorrect = optionIndex === item.correctIndex
                      const isSelected = optionIndex === item.selectedIndex
                      const isWrongSelected = isSelected && !isCorrect
                      return (
                        <li
                          key={optionIndex}
                          className={`flex items-start gap-3 border px-3.5 py-2.5 text-sm leading-relaxed ${
                            isCorrect
                              ? 'border-teal/40 bg-[#eaf5f3] text-navy'
                              : isWrongSelected
                                ? 'border-red/30 bg-[#fbeeed] text-[#6f211b]'
                                : 'border-mist bg-white text-[#536a7d]'
                          }`}
                        >
                          <span className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center border border-current/20 font-display text-[10px] font-semibold uppercase" aria-hidden="true">
                            {String.fromCharCode(65 + optionIndex)}
                          </span>
                          <MathText text={option} className="min-w-0 flex-1" />
                          {isCorrect && <span className="flex-none text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-teal-deep">Correct</span>}
                          {isWrongSelected && <span className="flex-none text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-[#8c1d17]">Your answer</span>}
                          {isSelected && isCorrect && <span className="flex-none text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-teal-deep">Your answer</span>}
                        </li>
                      )
                    })}
                  </ol>
                  {item.selectedIndex === null && (
                    <p className="mt-2 text-xs font-medium text-[#8c1d17]">You did not answer this question.</p>
                  )}
                  <MathText
                    as="div"
                    text={`Why: ${item.explanation}`}
                    className="mt-4 border-l-2 border-gold bg-paper px-4 py-3 text-sm leading-relaxed text-[#435a6d]"
                  />
                </div>
              </li>
            ))}
          </ol>
        </section>
      ) : (
        <div className="mt-6">
          <Notice tone="info">
            {expired
              ? 'Because this quiz expired before it was submitted, there is no answer review for this attempt.'
              : 'No worked review is available for this attempt.'}
          </Notice>
        </div>
      )}
    </PageShell>
  )
}
