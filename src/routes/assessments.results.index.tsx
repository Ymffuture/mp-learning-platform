import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { ArrowUpRight, CheckCircle2, Clock3, XCircle } from 'lucide-react'
import { SubjectCodeTile } from '@/components/SubjectGlyph'
import { EmptyState, Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { formatDateTime } from '@/lib/format'
import { requireStudentRoute } from '@/lib/guards'
import { getResultsFn } from '@/server/assessment.functions'

export const Route = createFileRoute('/assessments/results/')({
  head: () => ({
    meta: [
      { title: 'Results | MP Academy' },
      { name: 'description', content: 'Review your entrance paper and topic quiz results.' },
    ],
  }),
  beforeLoad: requireStudentRoute,
  loader: ({ context }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['results'],
      queryFn: () => getResultsFn(),
    }),
  component: ResultsPage,
})

function ResultsPage() {
  const fetchResults = useServerFn(getResultsFn)
  const { data: result } = useSuspenseQuery({ queryKey: ['results'], queryFn: () => fetchResults() })

  if (!result.ok) {
    return (
      <PageShell>
        <PageHeader eyebrow="Assessments" title="Your results" />
        <Notice tone="danger" title="We could not load your results">{result.error}</Notice>
      </PageShell>
    )
  }

  const { results } = result.data
  const inProgress = results.find((item) => item.status === 'in_progress')
  const completed = results.filter((item) => item.status !== 'in_progress')
  const passed = completed.filter((item) => item.passed)

  return (
    <PageShell>
      <PageHeader
        eyebrow="Assessments · Results"
        title="Every paper tells you something."
        description="Your scores, pass status and next available attempt dates — all in one place. Open a result for the detail."
        actions={
          <>
            <Link to="/assessments/entrance" className="btn btn-secondary">
              <span>Entrance papers</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
            <Link to="/assessments/quizzes" className="btn btn-primary">
              <span>Topic quizzes</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
          </>
        }
      />

      {inProgress && (
        <div className="mt-7">
          <Notice
            tone="warning"
            title="You have a paper in progress"
            action={
              <Link to="/assessments/paper/$attemptId" params={{ attemptId: inProgress.id }} className="btn btn-primary btn-sm">
                <span>Resume paper</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            }
          >
            <span className="flex items-center gap-2">
              <Clock3 size={15} aria-hidden="true" />
              {inProgress.subjectName} {inProgress.kind === 'entrance' ? 'entrance paper' : `quiz: ${inProgress.topic}`} is still open. The 20-minute timer keeps running.
            </span>
          </Notice>
        </div>
      )}

      {results.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="No papers yet"
            description="Start with your entrance assessment, or warm up with a topic quiz. Every attempt you submit will appear here."
            action={
              <Link to="/assessments/entrance" className="btn btn-primary">
                <span>Start entrance assessment</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <div className="mt-8 grid gap-4 sm:grid-cols-3">
            <div className="panel p-5">
              <p className="eyebrow">Submitted papers</p>
              <p className="mt-2 font-display text-3xl font-semibold text-navy">{completed.length}</p>
            </div>
            <div className="panel p-5">
              <p className="eyebrow">Passed at 65%+</p>
              <p className="mt-2 font-display text-3xl font-semibold text-teal-deep">{passed.length}</p>
            </div>
            <div className="panel p-5">
              <p className="eyebrow">Best percentage</p>
              <p className="mt-2 font-display text-3xl font-semibold text-navy">
                {completed.length
                  ? `${Math.max(...completed.map((item) => Math.round(((item.score ?? 0) / item.maxScore) * 100)))}%`
                  : '—'}
              </p>
            </div>
          </div>

          <div className="panel mt-6 overflow-hidden">
            <div className="border-b border-line px-5 py-4 sm:px-6">
              <h2 className="font-display text-base font-semibold">All attempts</h2>
            </div>
            <ul className="divide-y divide-mist">
              {results.map((item) => {
                const percentage = Math.round(((item.score ?? 0) / item.maxScore) * 100)
                return (
                  <li key={item.id} className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <div className="flex min-w-0 items-start gap-4">
                      <SubjectCodeTile subject={item.subject} size="sm" />
                      <div className="min-w-0">
                        <p className="font-display text-[0.95rem] font-semibold text-navy">
                          {item.kind === 'entrance' ? `${item.subjectName} entrance paper` : item.topic}
                        </p>
                        <p className="mt-0.5 text-xs leading-relaxed text-[#63798b]">
                          {item.kind === 'entrance' ? 'Entrance assessment' : item.subjectName} · Attempt {item.attemptNumber}
                          {item.submittedAt ? ` · ${formatDateTime(item.submittedAt)}` : ''}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          {item.status === 'in_progress' && <span className="tag tag-gold">In progress</span>}
                          {item.status === 'expired' && <span className="tag tag-red">Expired · 0/20</span>}
                          {item.status === 'submitted' && item.passed && (
                            <span className="tag tag-teal"><CheckCircle2 size={12} aria-hidden="true" /> Passed</span>
                          )}
                          {item.status === 'submitted' && !item.passed && (
                            <span className="tag tag-red"><XCircle size={12} aria-hidden="true" /> Not passed</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-none items-center justify-between gap-5 border-t border-mist pt-4 sm:border-t-0 sm:pt-0">
                      <div className="text-left sm:text-right">
                        <p className="font-display text-xl font-semibold text-navy">
                          {item.score === null ? '—' : item.score}
                          <span className="text-xs font-normal text-[#748999]">/{item.maxScore}</span>
                        </p>
                        <p className="text-xs text-[#63798b]">{item.status === 'in_progress' ? 'Not submitted' : `${percentage}%`}</p>
                      </div>
                      <Link
                        to={item.status === 'in_progress' ? '/assessments/paper/$attemptId' : '/assessments/results/$attemptId'}
                        params={{ attemptId: item.id }}
                        className="btn btn-secondary btn-sm"
                      >
                        <span>{item.status === 'in_progress' ? 'Resume' : 'View'}</span>
                        <ArrowUpRight size={14} aria-hidden="true" />
                      </Link>
                    </div>
                  </li>
                )
              })}
            </ul>
          </div>
        </>
      )}
    </PageShell>
  )
}
