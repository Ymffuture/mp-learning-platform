import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import {
  ArrowLeft,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock3,
  RotateCcw,
  Send,
  X,
} from 'lucide-react'
import { useRef, useState } from 'react'
import { MathText } from '@/components/MathText'
import { SubjectCodeTile } from '@/components/SubjectGlyph'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/PageHeader'
import { useToast } from '@/components/ui/Toast'
import { requireStudentRoute } from '@/lib/guards'
import { cn } from '@/lib/utils'
import { getAssignmentFn, submitAssignmentFn } from '@/server/assignment.functions'
import type { AssignmentResult } from '@/server/assignment.server'

export const Route = createFileRoute('/assignments/$slug')({
  head: ({ params }) => ({
    meta: [
      { title: 'Practice assignment | MP Academy' },
      { name: 'description', content: `Practice assignment: ${params.slug.replace(/-/g, ' ')}.` },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  beforeLoad: requireStudentRoute,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['assignment', params.slug],
      queryFn: () => getAssignmentFn({ data: { slug: params.slug } }),
    }),
  component: AssignmentPage,
})

function BackToAssignments() {
  return (
    <Link to="/assignments" className="inline-flex items-center gap-2 font-display text-sm font-semibold text-teal-deep hover:text-navy">
      <ArrowLeft size={16} aria-hidden="true" />
      All assignments
    </Link>
  )
}

function AssignmentPage() {
  const { slug } = Route.useParams()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const fetchAssignment = useServerFn(getAssignmentFn)
  const submitAssignment = useServerFn(submitAssignmentFn)

  const { data: result } = useSuspenseQuery({
    queryKey: ['assignment', slug],
    queryFn: () => fetchAssignment({ data: { slug } }),
  })

  const [answers, setAnswers] = useState<Record<string, number>>({})
  const [submitted, setSubmitted] = useState<AssignmentResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const resultRef = useRef<HTMLDivElement>(null)

  const mutation = useMutation({
    mutationFn: (payload: { slug: string; answers: Record<string, number> }) =>
      submitAssignment({ data: payload }),
    onSuccess: async (response) => {
      if (!response.ok) {
        setError(response.error)
        toast({ title: 'Could not submit assignment', description: response.error, tone: 'error' })
        return
      }
      setError(null)
      setSubmitted(response.data)
      const { score, total } = response.data
      if (score === total) {
        toast({
          title: 'Assignment complete — full marks',
          description: `${score}/${total} correct. Every worked explanation is below.`,
          tone: 'success',
        })
      } else if (score >= total / 2) {
        toast({
          title: `Submitted — ${score}/${total} correct`,
          description: 'Read the worked explanations, then try the assignment again to improve your best score.',
          tone: 'success',
        })
      } else {
        toast({
          title: `Submitted — ${score}/${total} correct`,
          description: 'Work through each explanation below, then give it another go.',
          tone: 'warning',
        })
      }
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['assignments'] }),
        queryClient.invalidateQueries({ queryKey: ['assignment', slug] }),
      ])
      window.setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60)
    },
    onError: () => {
      const message = 'Your assignment could not be submitted. Check your connection and try again.'
      setError(message)
      toast({ title: 'Could not submit assignment', description: message, tone: 'error' })
    },
  })

  if (!result.ok) {
    return (
      <div className="mx-auto max-w-4xl px-5 py-10 sm:px-8">
        <BackToAssignments />
        <div className="mt-6">
          <Notice tone="danger" title="We could not open this assignment">{result.error}</Notice>
        </div>
      </div>
    )
  }

  if (!result.data) {
    return (
      <div className="mx-auto max-w-4xl px-5 py-10 sm:px-8">
        <BackToAssignments />
        <div className="mt-6">
          <Notice tone="info" title="This assignment is not available for your grade">
            It may belong to another grade or no longer be published. Your assignments list only shows practice
            written for your current grade.
          </Notice>
        </div>
      </div>
    )
  }

  const assignment = result.data
  const total = assignment.questions.length
  const answeredCount = assignment.questions.filter((question) => answers[question.id] !== undefined).length
  const pending = mutation.isPending
  const progress = submitted?.progress ?? assignment.progress

  function handleSubmit() {
    if (pending || submitted) return
    const unanswered = total - answeredCount
    if (unanswered > 0) {
      const message = `Answer all ${total} questions before submitting. ${unanswered} still to go.`
      setError(message)
      toast({ title: 'Almost there', description: message, tone: 'warning' })
      return
    }
    setError(null)
    mutation.mutate({ slug, answers })
  }

  function tryAgain() {
    setAnswers({})
    setSubmitted(null)
    setError(null)
    mutation.reset()
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  return (
    <div className="mx-auto max-w-[1180px] select-none px-5 py-10 sm:px-8 sm:py-12 lg:px-10">
      <BackToAssignments />

      <header className="mt-6 border border-line border-t-4 border-t-gold bg-white p-6 sm:p-8">
        <div className="flex flex-wrap items-center gap-3">
          <SubjectCodeTile subject={assignment.subject} size="sm" />
          <span className="eyebrow">
            Grade {assignment.grade} · {assignment.subjectName} · Assignment
          </span>
          {progress.completed && (
            <span className="tag tag-teal">
              <CheckCircle2 size={12} aria-hidden="true" />
              Completed
            </span>
          )}
        </div>
        <p className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-teal-deep">{assignment.topic}</p>
        <h1 className="mt-2 text-balance text-[2rem] font-semibold leading-[1.1] sm:text-[2.4rem]">
          {assignment.title}
        </h1>
        <p className="mt-4 max-w-2xl text-pretty text-[1.02rem] leading-relaxed text-[#4f6679]">
          {assignment.summary}
        </p>
        <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-mist pt-4 text-xs font-medium text-[#62788a]">
          <span className="flex items-center gap-1.5">
            <ClipboardCheck size={14} aria-hidden="true" />
            {total} practice questions
          </span>
          <span className="flex items-center gap-1.5">
            <Clock3 size={14} aria-hidden="true" />
            About {Math.max(4, total * 2)} min
          </span>
          {progress.bestScore !== null && (
            <span>
              Best {progress.bestScore}/{progress.bestTotal} · {progress.attempts}{' '}
              {progress.attempts === 1 ? 'attempt' : 'attempts'}
            </span>
          )}
        </div>
      </header>

      {submitted ? (
        <div ref={resultRef} className="mt-6 scroll-mt-6" aria-live="polite">
          <section className="panel-dark relative overflow-hidden p-6 sm:p-8">
            <p className="eyebrow eyebrow-gold">
              Assignment submitted · Attempt {submitted.progress.attempts}
            </p>
            <div className="mt-4 flex flex-wrap items-end justify-between gap-6">
              <div>
                <h2 className="text-balance text-3xl font-semibold text-white">
                  {submitted.score === submitted.total
                    ? 'Full marks — well done.'
                    : submitted.score >= submitted.total / 2
                      ? 'Good progress. Tighten the gaps.'
                      : 'Useful first pass. Try it again.'}
                </h2>
                <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/65">
                  {submitted.score === submitted.total
                    ? 'You answered every practice question correctly. Revisit this assignment any time to keep it fresh.'
                    : 'Read the worked explanation for each question below, then retry the assignment. Your best score is kept.'}
                </p>
              </div>
              <div className="flex-none">
                <p className="font-display text-6xl font-semibold leading-none text-white">
                  {submitted.score}
                  <span className="text-2xl font-normal text-white/45">/{submitted.total}</span>
                </p>
                <p className="mt-2 text-sm font-medium text-white/60">
                  Best {submitted.progress.bestScore}/{submitted.progress.bestTotal}
                </p>
              </div>
            </div>
            <div className="mt-7 flex flex-col gap-3 sm:flex-row">
              <Button variant="onDark" onClick={tryAgain}>
                <span className="flex items-center gap-2">
                  <RotateCcw size={15} aria-hidden="true" />
                  Try this assignment again
                </span>
              </Button>
              <Link to="/assignments" className="btn btn-on-dark">
                <span>Back to assignments</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            </div>
          </section>

          <section aria-labelledby="assignment-review-heading" className="mt-8">
            <div className="flex flex-col gap-2 border-b border-line pb-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="eyebrow">Worked feedback</p>
                <h2 id="assignment-review-heading" className="mt-1 text-2xl font-semibold">
                  Review every practice question
                </h2>
              </div>
              <p className="text-sm text-[#62788a]">
                {submitted.score} of {submitted.total} correct
              </p>
            </div>

            <ol className="mt-6 space-y-4">
              {submitted.results.map((item, index) => (
                <li key={item.id} className="panel overflow-hidden">
                  <div className="flex items-start gap-4 border-b border-line px-5 py-4 sm:px-6">
                    <span
                      className={cn(
                        'flex h-7 w-7 flex-none items-center justify-center',
                        item.isCorrect ? 'bg-teal text-white' : 'bg-[#f8e6e4] text-[#8c1d17]',
                      )}
                      aria-hidden="true"
                    >
                      {item.isCorrect ? <Check size={16} strokeWidth={3} /> : <X size={16} strokeWidth={3} />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#6a7f91]">
                        Question {index + 1}
                      </p>
                      <MathText
                        as="p"
                        text={item.prompt}
                        className="mt-1.5 block font-display text-[0.98rem] font-semibold leading-relaxed text-navy"
                      />
                    </div>
                    <span className={cn('hidden flex-none sm:inline-flex', item.isCorrect ? 'tag tag-teal' : 'tag tag-red')}>
                      {item.isCorrect ? 'Correct' : 'Incorrect'}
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
                            className={cn(
                              'flex items-start gap-3 border px-3.5 py-2.5 text-sm leading-relaxed',
                              isCorrect
                                ? 'border-teal/40 bg-[#eaf5f3] text-navy'
                                : isWrongSelected
                                  ? 'border-red/30 bg-[#fbeeed] text-[#6f211b]'
                                  : 'border-mist bg-white text-[#536a7d]',
                            )}
                          >
                            <span
                              className="mt-0.5 flex h-5 w-5 flex-none items-center justify-center border border-current/20 font-display text-[10px] font-semibold uppercase"
                              aria-hidden="true"
                            >
                              {String.fromCharCode(65 + optionIndex)}
                            </span>
                            <MathText text={option} className="min-w-0 flex-1" />
                            {isCorrect && (
                              <span className="flex-none text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-teal-deep">
                                Correct
                              </span>
                            )}
                            {isWrongSelected && (
                              <span className="flex-none text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-[#8c1d17]">
                                Your answer
                              </span>
                            )}
                            {isSelected && isCorrect && (
                              <span className="flex-none text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-teal-deep">
                                Your answer
                              </span>
                            )}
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
        </div>
      ) : (
        <form
          className="mt-6"
          onSubmit={(event) => {
            event.preventDefault()
            handleSubmit()
          }}
        >
          {error && (
            <div className="mb-5">
              <Notice tone="danger" title="Check your submission">{error}</Notice>
            </div>
          )}

          <ol className="space-y-4">
            {assignment.questions.map((question, index) => {
              const selected = answers[question.id]
              const headingId = `assignment-question-${index}`
              return (
                <li key={question.id} className="panel p-5 sm:p-6">
                  <div className="flex items-center justify-between gap-4">
                    <p className="eyebrow">
                      Question {index + 1} of {total}
                    </p>
                    <span className="tag">Practice</span>
                  </div>
                  <MathText
                    as="h2"
                    id={headingId}
                    text={question.prompt}
                    className="mt-3 block text-balance font-display text-[1.15rem] font-semibold leading-snug text-navy sm:text-[1.3rem]"
                  />
                  <div
                    role="radiogroup"
                    aria-labelledby={headingId}
                    className="mt-5 flex flex-col gap-3"
                  >
                    {question.options.map((option, optionIndex) => {
                      const isSelected = selected === optionIndex
                      return (
                        <label
                          key={optionIndex}
                          className={cn(
                            'group flex cursor-pointer items-start gap-4 border border-b-4 border-line border-b-gold bg-white px-4 py-3.5 transition-colors sm:px-5 sm:py-4',
                            'hover:border-teal hover:bg-[#f2f9f8] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-teal',
                            isSelected && 'border-navy border-b-gold bg-[#edf4f7] shadow-[inset_0_0_0_1px_var(--color-navy)]',
                            pending && 'cursor-not-allowed opacity-80',
                          )}
                        >
                          <input
                            type="radio"
                            name={`assignment-${question.id}`}
                            value={optionIndex}
                            checked={isSelected}
                            disabled={pending}
                            onChange={() => {
                              setAnswers((current) => ({ ...current, [question.id]: optionIndex }))
                              setError(null)
                            }}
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
                </li>
              )
            })}
          </ol>

          <div className="mt-6 flex flex-col gap-4 border border-line bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div>
              <p className="font-display text-sm font-semibold text-navy">
                {answeredCount}/{total} questions answered
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#63798b]">
                You can change any answer before submitting. Worked explanations unlock after you submit.
              </p>
              <div className="mt-3 h-2 w-full min-w-[180px] bg-mist sm:w-[260px]" aria-hidden="true">
                <div
                  className="h-full bg-teal transition-[width] duration-300"
                  style={{ width: `${total ? (answeredCount / total) * 100 : 0}%` }}
                />
              </div>
            </div>
            <Button type="submit" size="lg" className="flex-none" loading={pending} disabled={pending}>
              <span className="flex items-center gap-2">
                <Send size={16} aria-hidden="true" />
                {pending ? 'Marking…' : 'Submit assignment'}
              </span>
            </Button>
          </div>
        </form>
      )}
    </div>
  )
}
