import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { CalendarClock, Check, Play, RotateCcw } from 'lucide-react'
import { useEffect, useState } from 'react'
import { SubjectCodeTile } from '@/components/SubjectGlyph'
import { Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { useToast } from '@/components/ui/Toast'
import type { SubjectSlug } from '@/lib/constants'
import { formatDateTime } from '@/lib/format'
import { requireStudentRoute } from '@/lib/guards'
import { getQuizCatalogFn, startPaperFn } from '@/server/assessment.functions'

export const Route = createFileRoute('/assessments/quizzes')({
  head: () => ({
    meta: [
      { title: 'Topic Quizzes | MP Academy' },
      { name: 'description', content: 'Grade-specific topic quizzes with worked feedback and clear retake windows.' },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { subject?: string; topic?: string } => ({
    subject: typeof search.subject === 'string' ? search.subject : undefined,
    topic: typeof search.topic === 'string' ? search.topic : undefined,
  }),
  beforeLoad: requireStudentRoute,
  loader: ({ context }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['quiz-catalog'],
      queryFn: () => getQuizCatalogFn(),
    }),
  component: TopicQuizzesPage,
})

function quizAnchorId(subject: string, topic: string): string {
  return `quiz-${subject}-${topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')}`
}

function TopicQuizzesPage() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const fetchCatalog = useServerFn(getQuizCatalogFn)
  const startQuiz = useServerFn(startPaperFn)
  const { data: result } = useSuspenseQuery({
    queryKey: ['quiz-catalog'],
    queryFn: () => fetchCatalog(),
  })
  const search = Route.useSearch()
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!search.subject || !search.topic) return
    const target = document.getElementById(quizAnchorId(search.subject, search.topic))
    target?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [search.subject, search.topic])

  const startMutation = useMutation({
    mutationFn: ({ subject, topic }: { subject: SubjectSlug; topic: string }) =>
      startQuiz({ data: { kind: 'quiz', subject, topic } }),
    onSuccess: async (response, variables) => {
      if (!response.ok) {
        setError(response.error)
        toast({ title: 'That quiz could not start', description: response.error, tone: 'error' })
        return
      }
      await queryClient.invalidateQueries({ queryKey: ['quiz-catalog'] })
      await router.navigate({
        to: '/assessments/paper/$attemptId',
        params: { attemptId: response.data.attemptId },
        search: { subject: variables.subject, topic: variables.topic },
      })
    },
    onError: () => {
      const message = 'Could not start that quiz. Please try again.'
      setError(message)
      toast({ title: 'That quiz could not start', description: message, tone: 'error' })
    },
  })

  if (!result.ok) {
    return (
      <PageShell>
        <PageHeader eyebrow="Assessments · Topic quizzes" title="Topic quizzes" />
        <Notice tone="danger" title="We could not load the quiz library">{result.error}</Notice>
      </PageShell>
    )
  }

  const catalog = result.data

  return (
    <PageShell>
      <PageHeader
        eyebrow="Assessments · Topic quizzes"
        title="Practise the topic. Then prove it."
        description={
          <>
            Ten questions, 20 marks, drawn only from the Grade {catalog.grade} bank for each topic. Submit when you are ready: you will see your score and a worked explanation for every question. Use them to find your weak spots before an entrance paper.
          </>
        }
      />

      {error && (
        <div className="mt-6">
          <Notice tone="danger" title="That quiz could not start">{error}</Notice>
        </div>
      )}

      <div className="mt-9 space-y-10">
        {catalog.subjects.map((subject) => (
          <section key={subject.subject} aria-labelledby={`quiz-subject-${subject.subject}`}>
            <div className="flex items-center gap-4 border-b border-line pb-4">
              <SubjectCodeTile subject={subject.subject} size="md" />
              <div>
                <p className="eyebrow">Grade {catalog.grade}</p>
                <h2 id={`quiz-subject-${subject.subject}`} className="mt-1 text-2xl font-semibold">{subject.name}</h2>
              </div>
            </div>

            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {subject.topics.map((item) => {
                const { decision, topic } = item
                const busyForThis = startMutation.isPending && startMutation.variables?.topic === topic && startMutation.variables?.subject === subject.subject
                const highlighted = search.subject === subject.subject && search.topic === topic
                return (
                  <article
                    key={topic}
                    id={quizAnchorId(subject.subject, topic)}
                    className={`panel flex flex-col p-5 sm:p-6 ${highlighted ? 'border-teal shadow-[inset_0_0_0_1px_var(--color-teal)]' : ''}`}
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <p className="font-display text-[1.05rem] font-semibold leading-snug text-navy">{topic}</p>
                        <p className="mt-1 text-xs text-[#657b8d]">10 questions · 20 marks · 20 minutes</p>
                      </div>
                      {decision.reason === 'passed' ? (
                        <span className="tag tag-teal flex-none">
                          <Check size={12} strokeWidth={3} aria-hidden="true" />
                          Mastered
                        </span>
                      ) : item.attemptsUsed > 0 ? (
                        <span className="tag flex-none">{decision.bestScore ?? 0}/20 best</span>
                      ) : (
                        <span className="tag flex-none">New</span>
                      )}
                    </div>

                    <p className="mt-4 flex-1 text-sm leading-relaxed text-[#4f6679]">{decision.message}</p>

                    {decision.reason === 'cooldown' && decision.nextAttemptAt && (
                      <p className="mt-4 flex items-start gap-2 border border-gold/50 bg-[#fdf5e4] p-3 text-xs leading-relaxed text-[#624913]">
                        <CalendarClock size={15} className="mt-0.5 flex-none" aria-hidden="true" />
                        <span>Next attempt opens <strong className="font-semibold">{formatDateTime(decision.nextAttemptAt)}</strong>.</span>
                      </p>
                    )}

                    <div className="mt-5 flex items-center gap-3">
                      {decision.reason === 'in_progress' && item.activeAttemptId ? (
                        <Link
                          to="/assessments/paper/$attemptId"
                          params={{ attemptId: item.activeAttemptId }}
                          className="btn btn-primary flex-1"
                        >
                          <span className="flex items-center gap-2"><Play size={14} aria-hidden="true" /> Resume quiz</span>
                          <span className="btn-chevron" aria-hidden="true">→</span>
                        </Link>
                      ) : decision.allowed ? (
                        <button
                          type="button"
                          className="btn btn-primary flex-1"
                          disabled={startMutation.isPending}
                          onClick={() => {
                            setError(null)
                            startMutation.mutate({ subject: subject.subject, topic })
                          }}
                        >
                          <span className="flex items-center gap-2">
                            {item.attemptsUsed > 0 ? <RotateCcw size={14} aria-hidden="true" /> : <Play size={14} aria-hidden="true" />}
                            {busyForThis ? 'Preparing quiz…' : item.attemptsUsed > 0 ? 'Start rewrite' : 'Start quiz'}
                          </span>
                          <span className="btn-chevron" aria-hidden="true">→</span>
                        </button>
                      ) : (
                        <button type="button" className="btn btn-secondary flex-1" disabled>
                          <span>{decision.reason === 'passed' ? 'Topic mastered' : decision.reason === 'cooldown' ? 'Rewrite not open yet' : 'No attempts remaining'}</span>
                          <span className="btn-chevron" aria-hidden="true">→</span>
                        </button>
                      )}
                      <span className="flex-none text-xs font-medium text-[#6a7f91]">{item.attemptsUsed}/3 used</span>
                    </div>
                  </article>
                )
              })}
            </div>
          </section>
        ))}
      </div>
    </PageShell>
  )
}
