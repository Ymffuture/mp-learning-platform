import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { AlertTriangle, ArrowLeft, Check, ChevronLeft, Clock, Flag, LogOut, Send } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { Wordmark } from '@/components/brand/MpLogo'
import { MathText } from '@/components/MathText'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/PageHeader'
import { useToast } from '@/components/ui/Toast'
import { ASSESSMENT_RULES, SUBJECT_BY_SLUG } from '@/lib/constants'
import { formatCountdown } from '@/lib/format'
import { requireStudentRoute } from '@/lib/guards'
import { cn } from '@/lib/utils'
import { getPaperFn, submitAttemptFn } from '@/server/assessment.functions'

export const Route = createFileRoute('/assessments/paper/$attemptId')({
  head: () => ({
    meta: [
      { title: 'Assessment in progress | MP Academy' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { subject?: string; topic?: string } => ({
    subject: typeof search.subject === 'string' ? search.subject : undefined,
    topic: typeof search.topic === 'string' ? search.topic : undefined,
  }),
  beforeLoad: requireStudentRoute,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['paper', params.attemptId],
      queryFn: () => getPaperFn({ data: { attemptId: params.attemptId } }),
    }),
  component: PaperRunnerPage,
})

function PaperRunnerPage() {
  const { attemptId } = Route.useParams()
  const router = useRouter()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const fetchPaper = useServerFn(getPaperFn)
  const submitAttempt = useServerFn(submitAttemptFn)

  const { data: result } = useSuspenseQuery({
    queryKey: ['paper', attemptId],
    queryFn: () => fetchPaper({ data: { attemptId } }),
    staleTime: 0,
  })

  const paper = result.ok && result.data.state === 'active' ? result.data : null
  const questions = paper?.questions ?? []
  const expiresMs = paper?.expiresAt ? new Date(paper.expiresAt).getTime() : 0

  const [answers, setAnswers] = useState<Record<string, number | null>>({})
  const [currentIndex, setCurrentIndex] = useState(0)
  const [now, setNow] = useState<number | null>(null)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [autoSubmitting, setAutoSubmitting] = useState(false)

  const answersRef = useRef(answers)
  answersRef.current = answers
  const submittedRef = useRef(false)
  const autoAttemptedRef = useRef(false)

  useEffect(() => {
    setNow(Date.now())
    const interval = window.setInterval(() => setNow(Date.now()), 500)
    return () => window.clearInterval(interval)
  }, [])

  useEffect(() => {
    if (!paper) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      if (!submittedRef.current) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [paper])

  const remainingMs = now === null || !paper ? null : Math.max(0, expiresMs - now)

  const submitMutation = useMutation({
    mutationFn: (payload: { attemptId: string; answers: Record<string, number | null> }) =>
      submitAttempt({ data: payload }),
    onSuccess: async (response) => {
      if (!response.ok) {
        setSubmitError(response.error)
        setConfirmOpen(false)
        setAutoSubmitting(false)
        toast({ title: 'Submission did not go through', description: response.error, tone: 'error' })
        return
      }
      submittedRef.current = true
      setConfirmOpen(false)
      toast(
        response.data.outcome === 'expired'
          ? {
              title: 'Time expired — paper submitted',
              description: 'Your paper was closed automatically. Opening your result…',
              tone: 'warning',
            }
          : {
              title: 'Paper submitted',
              description: 'Your answers were saved. Opening your result…',
              tone: 'success',
            },
      )
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['results'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        queryClient.invalidateQueries({ queryKey: ['entrance-overview'] }),
        queryClient.invalidateQueries({ queryKey: ['quiz-catalog'] }),
        queryClient.removeQueries({ queryKey: ['paper', attemptId] }),
      ])
      await router.navigate({ to: '/assessments/results/$attemptId', params: { attemptId } })
    },
    onError: () => {
      const message = 'Your paper could not be submitted. Check your connection and try again.'
      setSubmitError(message)
      setConfirmOpen(false)
      setAutoSubmitting(false)
      toast({ title: 'Submission did not go through', description: message, tone: 'error' })
    },
  })

  useEffect(() => {
    if (!confirmOpen) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !submitMutation.isPending) setConfirmOpen(false)
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [confirmOpen, submitMutation.isPending])

  useEffect(() => {
    if (!paper || remainingMs === null || remainingMs > 0) return
    if (submittedRef.current || autoAttemptedRef.current || submitMutation.isPending) return
    autoAttemptedRef.current = true
    setAutoSubmitting(true)
    submitMutation.mutate({ attemptId, answers: answersRef.current })
  }, [paper, remainingMs, attemptId, submitMutation])

  if (!result.ok) {
    return (
      <FocusPage>
        <Notice tone="danger" title="We could not open this paper">{result.error}</Notice>
        <Link to="/assessments" className="btn btn-primary mt-6">
          <span>Back to assessments</span>
          <span className="btn-chevron" aria-hidden="true">→</span>
        </Link>
      </FocusPage>
    )
  }

  if (result.data.state === 'missing') {
    return (
      <FocusPage>
        <Notice tone="danger" title="That paper could not be found">
          It may belong to another account, or the link may be incomplete.
        </Notice>
        <Link to="/assessments" className="btn btn-primary mt-6">
          <span>Back to assessments</span>
          <span className="btn-chevron" aria-hidden="true">→</span>
        </Link>
      </FocusPage>
    )
  }

  if (result.data.state === 'finished') {
    return (
      <FocusPage>
        <Notice
          tone="info"
          title="This paper is already closed"
          action={
            <Link to="/assessments/results/$attemptId" params={{ attemptId }} className="btn btn-primary btn-sm">
              <span>View result</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
          }
        >
          It was either submitted or expired, so it can no longer be edited.
        </Notice>
      </FocusPage>
    )
  }

  if (!paper || !questions.length) {
    return (
      <FocusPage>
        <Notice tone="danger" title="This paper has no questions loaded">
          Please return to your assessment hub and try opening the paper again.
        </Notice>
        <Link to="/assessments" className="btn btn-primary mt-6">
          <span>Back to assessments</span>
          <span className="btn-chevron" aria-hidden="true">→</span>
        </Link>
      </FocusPage>
    )
  }

  const isEntrance = paper.kind === 'entrance'
  const subjectName = paper.subject ? SUBJECT_BY_SLUG[paper.subject]?.name ?? 'Assessment' : 'Assessment'
  const title = isEntrance ? `${subjectName} entrance paper` : paper.topic ?? `${subjectName} quiz`
  const total = questions.length
  const safeIndex = Math.min(currentIndex, total - 1)
  const question = questions[safeIndex]!
  const selected = answers[question.id]
  const answeredCount = questions.filter((item) => answers[item.id] !== undefined && answers[item.id] !== null).length
  const unansweredCount = total - answeredCount
  const busy = submitMutation.isPending
  const timeIsLow = remainingMs !== null && remainingMs <= 5 * 60 * 1000
  const locked = busy || autoSubmitting

  function selectAnswer(questionId: string, optionIndex: number) {
    if (locked) return
    setAnswers((current) => ({ ...current, [questionId]: optionIndex }))
    setSubmitError(null)
  }

  function clearAnswer(questionId: string) {
    if (locked) return
    setAnswers((current) => {
      const next = { ...current }
      delete next[questionId]
      return next
    })
  }

  function goTo(index: number) {
    setCurrentIndex(Math.max(0, Math.min(total - 1, index)))
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  function exitPaper() {
    if (busy || autoSubmitting) return
    const warning = 'Leave this paper? The timer keeps running. Questions you have not answered will stay blank, and the paper expires automatically when time runs out.'
    if (window.confirm(warning)) {
      router.navigate({ to: isEntrance ? '/assessments/entrance' : '/assessments/quizzes' })
    }
  }

  return (
    <div className="min-h-screen bg-paper pb-16">
      <header className="sticky top-0 z-30 border-b-2 border-gold bg-navy text-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <Wordmark dark compact />
          <div className="flex items-center gap-3">
            <div
              className={cn(
                'flex items-center gap-2 border px-3 py-2 font-display text-sm font-semibold tabular-nums',
                timeIsLow ? 'border-gold bg-gold text-navy' : 'border-white/25 bg-white/5 text-white',
              )}
              role="timer"
              aria-live="off"
              aria-label={remainingMs === null ? 'Timer loading' : `${Math.ceil(remainingMs / 60000)} minutes remaining`}
            >
              <Clock size={16} aria-hidden="true" />
              {remainingMs === null ? '--:--' : formatCountdown(remainingMs)}
            </div>
            <button type="button" className="btn btn-on-dark btn-sm" onClick={exitPaper} disabled={locked}>
              <LogOut size={14} aria-hidden="true" />
              <span>Exit</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-6 sm:pt-8">
        <div className="flex flex-col gap-3 border-b border-line pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="eyebrow">{isEntrance ? 'Entrance assessment · Focus mode' : 'Topic quiz · Focus mode'}</p>
            <h1 className="mt-2 text-balance text-2xl font-semibold sm:text-[2rem]">{title}</h1>
            <p className="mt-1.5 text-sm text-[#5a7083]">
              Grade {paper.grade} · Attempt {paper.attemptNumber} · {total} questions · {ASSESSMENT_RULES.pointsPerQuestion} marks each · 20 minutes
            </p>
          </div>
          <p className="flex flex-none items-center gap-2 text-xs font-medium text-[#657b8d]">
            <span className={cn('h-2 w-2', timeIsLow ? 'bg-gold' : 'bg-teal')} aria-hidden="true" />
            {remainingMs === null ? 'Timer loading' : timeIsLow ? 'Under 5 minutes left' : 'Timer running'}
          </p>
        </div>

        {autoSubmitting && (
          <div className="mt-5">
            <Notice tone="warning" title="Time is up — submitting your paper">
              {submitMutation.isPending ? 'Please keep this page open while we save your answers.' : 'Preparing your result…'}
            </Notice>
          </div>
        )}

        {submitError && (
          <div className="mt-5">
            <Notice
              tone="danger"
              title="Submission did not go through"
              action={
                <Button
                  size="sm"
                  loading={submitMutation.isPending}
                  onClick={() => {
                    setSubmitError(null)
                    submitMutation.mutate({ attemptId, answers: answersRef.current })
                  }}
                >
                  Retry submission
                </Button>
              }
            >
              {submitError} Your answers are still on this page while it stays open.
            </Notice>
          </div>
        )}

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_236px]">
          <section aria-labelledby="question-heading" className="panel p-5 sm:p-7 lg:p-8">
            <div className="flex items-center justify-between gap-4">
              <p className="eyebrow">
                Question {safeIndex + 1} of {total}
              </p>
              <span className="tag">2 marks</span>
            </div>
            <div className="mt-3 h-1.5 w-full bg-mist" aria-hidden="true">
              <div className="h-full bg-gold transition-[width] duration-300" style={{ width: `${((safeIndex + 1) / total) * 100}%` }} />
            </div>

            <h2 id="question-heading" className="mt-6 text-balance font-display text-[1.3rem] font-semibold leading-snug text-navy sm:text-[1.5rem]">
              <MathText text={question.prompt} />
            </h2>

            <div role="radiogroup" aria-labelledby="question-heading" className="mt-6 flex flex-col gap-3">
              {question.options.map((option, optionIndex) => {
                const isSelected = selected === optionIndex
                return (
                  <label
                    key={optionIndex}
                    className={cn(
                      'group flex cursor-pointer items-start gap-4 border border-b-4 border-line border-b-gold bg-white px-4 py-3.5 transition-colors sm:px-5 sm:py-4',
                      'hover:border-teal hover:bg-[#f2f9f8] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-teal',
                      isSelected && 'border-navy border-b-gold bg-[#edf4f7] shadow-[inset_0_0_0_1px_var(--color-navy)]',
                      locked && 'cursor-not-allowed opacity-80',
                    )}
                  >
                    <input
                      type="radio"
                      name={`answer-${question.id}`}
                      value={optionIndex}
                      checked={isSelected}
                      disabled={locked}
                      onChange={() => selectAnswer(question.id, optionIndex)}
                      className="sr-only"
                    />
                    <span
                      className={cn(
                        'flex h-7 w-7 flex-none items-center justify-center border font-display text-xs font-semibold transition-colors',
                        isSelected
                          ? 'border-navy bg-navy text-gold'
                          : 'border-line bg-paper text-navy group-hover:border-teal group-hover:bg-teal group-hover:text-white',
                      )}
                      aria-hidden="true"
                    >
                      {String.fromCharCode(65 + optionIndex)}
                    </span>
                    <MathText text={option} className="min-w-0 flex-1 text-[0.98rem] leading-relaxed text-ink" />
                    <span
                      className={cn(
                        'mt-0.5 flex h-5 w-5 flex-none items-center justify-center border',
                        isSelected ? 'border-teal bg-teal text-white' : 'border-line bg-white text-transparent',
                      )}
                      aria-hidden="true"
                    >
                      <Check size={13} strokeWidth={3} />
                    </span>
                  </label>
                )
              })}
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              {selected !== undefined && selected !== null ? (
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={locked}
                  onClick={() => clearAnswer(question.id)}
                >
                  <span>Clear answer</span>
                  <span className="btn-chevron" aria-hidden="true">→</span>
                </button>
              ) : (
                <p className="text-xs font-medium text-[#6a7f91]">Choose the option you think is best. You can change it until you submit.</p>
              )}
            </div>

            <div className="mt-7 flex flex-col-reverse gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
              <Button variant="secondary" disabled={safeIndex === 0 || locked} onClick={() => goTo(safeIndex - 1)}>
                <span className="flex items-center gap-2">
                  <ChevronLeft size={16} aria-hidden="true" />
                  Previous
                </span>
              </Button>
              {safeIndex < total - 1 ? (
                <Button disabled={locked} onClick={() => goTo(safeIndex + 1)}>
                  Next question
                </Button>
              ) : (
                <Button
                  disabled={locked}
                  onClick={() => {
                    setSubmitError(null)
                    setConfirmOpen(true)
                  }}
                >
                  <span className="flex items-center gap-2">
                    <Send size={15} aria-hidden="true" />
                    Review &amp; submit
                  </span>
                </Button>
              )}
            </div>
          </section>

          <aside className="lg:sticky lg:top-24 lg:self-start" aria-label="Question navigator">
            <div className="panel p-4">
              <div className="flex items-center justify-between gap-3">
                <p className="eyebrow">Question map</p>
                <span className="text-xs font-medium text-[#677d8f]">{answeredCount}/{total} answered</span>
              </div>
              <div className="mt-3 grid grid-cols-5 gap-2">
                {questions.map((item, index) => {
                  const isCurrent = index === safeIndex
                  const isAnswered = answers[item.id] !== undefined && answers[item.id] !== null
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={locked}
                      onClick={() => goTo(index)}
                      aria-label={`Question ${index + 1}${isAnswered ? ', answered' : ', not answered'}${isCurrent ? ', current' : ''}`}
                      aria-current={isCurrent ? 'step' : undefined}
                      className={cn(
                        'flex h-9 items-center justify-center border border-b-[3px] border-line border-b-gold font-display text-xs font-semibold transition-colors hover:border-teal hover:bg-teal hover:text-white disabled:cursor-not-allowed',
                        isCurrent
                          ? 'border-navy bg-navy text-gold'
                          : isAnswered
                            ? 'border-teal/40 bg-[#e7f3f1] text-teal-deep'
                            : 'bg-white text-navy',
                      )}
                    >
                      {String(index + 1).padStart(2, '0')}
                    </button>
                  )
                })}
              </div>
              <div className="mt-4 flex flex-wrap gap-x-4 gap-y-1.5 border-t border-mist pt-3 text-[0.68rem] text-[#62788a]">
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 bg-teal" aria-hidden="true" />Answered</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 bg-navy" aria-hidden="true" />Current</span>
                <span className="flex items-center gap-1.5"><span className="h-2 w-2 border border-line bg-white" aria-hidden="true" />Not yet</span>
              </div>
            </div>

            <div className="panel mt-4 p-4">
              <p className="flex items-center gap-2 font-display text-sm font-semibold text-navy">
                <AlertTriangle size={15} className="flex-none text-gold" aria-hidden="true" />
                Focus mode is on
              </p>
              <p className="mt-2 text-xs leading-relaxed text-[#5a7083]">
                Sona is paused while a paper is open. Questions are selected at random, and options are shuffled for this attempt.
              </p>
              <button
                type="button"
                className="btn btn-secondary btn-sm btn-block mt-4"
                disabled={locked}
                onClick={() => {
                  setSubmitError(null)
                  setConfirmOpen(true)
                }}
              >
                <span className="flex items-center gap-2"><Flag size={14} aria-hidden="true" /> Submit this paper</span>
              </button>
            </div>
          </aside>
        </div>
      </div>

      {confirmOpen && (
        <div className="fixed inset-0 z-50 flex items-end justify-center p-4 sm:items-center">
          <button
            type="button"
            className="absolute inset-0 h-full w-full cursor-default bg-navy-deep/75"
            aria-label="Close submit confirmation"
            tabIndex={-1}
            onClick={() => { if (!busy) setConfirmOpen(false) }}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="submit-dialog-title"
            className="relative z-10 w-full max-w-lg border border-line border-t-4 border-t-gold bg-white p-6 shadow-2xl sm:p-8"
          >
            <p className="eyebrow">Final check</p>
            <h2 id="submit-dialog-title" className="mt-2 text-2xl font-semibold">Submit your {isEntrance ? 'entrance paper' : 'quiz'}?</h2>
            <p className="mt-3 text-sm leading-relaxed text-[#4f6679]">
              Once submitted, you cannot change your answers. {isEntrance
                ? 'You will see your score and pass status immediately. Correct answers are never revealed for entrance papers.'
                : 'You will see your score and a worked explanation for every question.'}
            </p>
            <div className="mt-5 grid grid-cols-2 gap-px border border-line bg-line">
              <div className="bg-paper px-4 py-3">
                <p className="font-display text-2xl font-semibold text-teal-deep">{answeredCount}</p>
                <p className="text-xs font-medium text-[#5a7083]">Answered</p>
              </div>
              <div className="bg-paper px-4 py-3">
                <p className="font-display text-2xl font-semibold text-navy">{unansweredCount}</p>
                <p className="text-xs font-medium text-[#5a7083]">Left blank (0 marks)</p>
              </div>
            </div>
            {remainingMs !== null && (
              <p className="mt-3 text-xs font-medium text-[#5a7083]">
                Time remaining: <span className="font-semibold tabular-nums text-navy">{formatCountdown(remainingMs)}</span>
              </p>
            )}
            {unansweredCount > 0 && (
              <p className="mt-4 flex items-start gap-2 border border-gold/50 bg-[#fdf5e4] p-3 text-xs leading-relaxed text-[#624913]">
                <AlertTriangle size={15} className="mt-0.5 flex-none" aria-hidden="true" />
                You still have {unansweredCount} unanswered {unansweredCount === 1 ? 'question' : 'questions'}. Unanswered questions score 0.
              </p>
            )}
            <div className="mt-6 flex flex-col-reverse gap-3 sm:flex-row sm:justify-end">
              <Button variant="secondary" disabled={busy} onClick={() => setConfirmOpen(false)}>
                Keep working
              </Button>
              <Button
                loading={busy}
                onClick={() => {
                  setSubmitError(null)
                  submitMutation.mutate({ attemptId, answers: answersRef.current })
                }}
              >
                Submit paper now
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function FocusPage({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b-2 border-gold bg-navy px-4 py-3 sm:px-6">
        <div className="mx-auto max-w-3xl">
          <Link to="/" aria-label="MP Academy home" className="inline-block">
            <Wordmark dark compact />
          </Link>
        </div>
      </header>
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
        <Link to="/assessments" className="mb-6 inline-flex items-center gap-2 font-display text-sm font-semibold text-teal-deep hover:text-navy">
          <ArrowLeft size={16} aria-hidden="true" />
          Assessments
        </Link>
        {children}
      </div>
    </div>
  )
}
