import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { ArrowUpRight, CheckCircle2, ClipboardCheck, NotebookPen, RotateCcw } from 'lucide-react'
import { SubjectCodeTile } from '@/components/SubjectGlyph'
import { EmptyState, Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { ASSIGNMENT_RULES, SUBJECTS, type SubjectSlug } from '@/lib/constants'
import { requireStudentRoute } from '@/lib/guards'
import { getAssignmentsFn } from '@/server/assignment.functions'
import type { AssignmentSummary } from '@/server/assignment.server'

export const Route = createFileRoute('/assignments/')({
  head: () => ({
    meta: [
      { title: 'Assignments | MP Academy' },
      {
        name: 'description',
        content: 'Short practice assignments for every lesson, with worked answers and clear feedback.',
      },
    ],
  }),
  beforeLoad: requireStudentRoute,
  loader: ({ context }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['assignments'],
      queryFn: () => getAssignmentsFn(),
    }),
  component: AssignmentsPage,
})

function AssignmentCard({ assignment }: { assignment: AssignmentSummary }) {
  const { progress } = assignment
  const attempted = progress.attempts > 0 && progress.bestScore !== null
  const completed = progress.completed
  const actionLabel = completed ? 'Practise again' : attempted ? 'Try again' : 'Start assignment'

  return (
    <article className="panel flex flex-col p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <span className="tag min-w-0">{assignment.topic}</span>
        {completed ? (
          <span className="tag tag-teal flex-none">
            <CheckCircle2 size={12} aria-hidden="true" />
            Completed
          </span>
        ) : attempted ? (
          <span className="tag flex-none">
            Best {progress.bestScore}/{progress.bestTotal}
          </span>
        ) : (
          <span className="tag flex-none">New</span>
        )}
      </div>

      <h3 className="mt-4 text-balance text-[1.15rem] font-semibold leading-snug">{assignment.title}</h3>
      <p className="mt-2.5 flex-1 text-sm leading-relaxed text-[#52697c]">{assignment.summary}</p>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-[#63798b]">
        <span className="flex items-center gap-1.5">
          <NotebookPen size={13} aria-hidden="true" />
          {assignment.questionCount} practice questions
        </span>
        <span>{assignment.estimatedMinutes} min lesson</span>
        {attempted && (
          <span>
            {progress.attempts} {progress.attempts === 1 ? 'attempt' : 'attempts'}
          </span>
        )}
      </div>

      <Link to="/assignments/$slug" params={{ slug: assignment.slug }} className="btn btn-primary btn-block mt-5">
        <span className="flex items-center gap-2">
          {attempted ? <RotateCcw size={14} aria-hidden="true" /> : <ClipboardCheck size={14} aria-hidden="true" />}
          {actionLabel}
        </span>
        <span className="btn-chevron" aria-hidden="true">→</span>
      </Link>
    </article>
  )
}

function AssignmentsPage() {
  const fetchAssignments = useServerFn(getAssignmentsFn)
  const { data: result } = useSuspenseQuery({ queryKey: ['assignments'], queryFn: () => fetchAssignments() })

  if (!result.ok) {
    return (
      <PageShell>
        <PageHeader eyebrow="Assignments" title="Practice assignments" />
        <Notice tone="danger" title="We could not load your assignments">{result.error}</Notice>
      </PageShell>
    )
  }

  const catalog = result.data
  const total = catalog.assignments.length
  const completion = total ? Math.round((catalog.completedCount / total) * 100) : 0
  const grouped = SUBJECTS.map((subject) => ({
    subject,
    items: catalog.assignments.filter((assignment) => assignment.subject === (subject.slug as SubjectSlug)),
  })).filter((group) => group.items.length > 0)

  return (
    <PageShell>
      <PageHeader
        eyebrow={`Assignments · Grade ${catalog.grade}`}
        title="Practice until it clicks."
        description={
          <>
            Every lesson has a short assignment of {ASSIGNMENT_RULES.questionsPerAssignment} practice questions.
            Work through them at your own pace, submit when you are ready, and get a worked explanation for every
            answer. You can retry an assignment as often as you like.
          </>
        }
        actions={
          <Link to="/lessons" className="btn btn-secondary">
            <span>Open lesson library</span>
            <span className="btn-chevron" aria-hidden="true">→</span>
          </Link>
        }
      />

      {total === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="No assignments published for your grade yet"
            description="Your assignments are being prepared. In the meantime, you can revise with your lessons or try a topic quiz."
            action={
              <Link to="/lessons" className="btn btn-primary">
                <span>Browse lessons</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            }
          />
        </div>
      ) : (
        <>
          <div className="mt-8 grid gap-px border border-line bg-line sm:grid-cols-3">
            <div className="bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#63798b]">Assignments completed</p>
              <p className="mt-2 font-display text-3xl font-semibold text-navy">
                {catalog.completedCount}
                <span className="text-lg font-normal text-[#7b8f9f]">/{total}</span>
              </p>
              <p className="mt-1 text-xs text-[#63798b]">Full marks on a practice assignment</p>
            </div>
            <div className="bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#63798b]">Average best score</p>
              <p className="mt-2 font-display text-3xl font-semibold text-navy">
                {catalog.averageBestPercentage === null ? '—' : `${catalog.averageBestPercentage}%`}
              </p>
              <p className="mt-1 text-xs text-[#63798b]">
                {catalog.averageBestPercentage === null ? 'Submit an assignment to see this' : 'Across your attempted assignments'}
              </p>
            </div>
            <div className="bg-white p-5">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#63798b]">Grade progress</p>
              <p className="mt-2 font-display text-3xl font-semibold text-teal-deep">{completion}%</p>
              <div className="mt-2 h-2 w-full bg-mist" aria-hidden="true">
                <div className="h-full bg-teal transition-[width] duration-500" style={{ width: `${completion}%` }} />
              </div>
            </div>
          </div>

          <div className="mt-10 space-y-12">
            {grouped.map(({ subject, items }) => (
              <section key={subject.slug} aria-labelledby={`assignments-${subject.slug}`}>
                <div className="flex items-center gap-4 border-b border-line pb-4">
                  <SubjectCodeTile subject={subject.slug} size="md" />
                  <div>
                    <p className="eyebrow">
                      Grade {catalog.grade} · {items.length} {items.length === 1 ? 'assignment' : 'assignments'}
                    </p>
                    <h2 id={`assignments-${subject.slug}`} className="mt-1 text-2xl font-semibold">
                      {subject.name}
                    </h2>
                  </div>
                </div>
                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  {items.map((assignment) => (
                    <AssignmentCard key={assignment.id} assignment={assignment} />
                  ))}
                </div>
              </section>
            ))}
          </div>

          <div className="mt-12 flex flex-col gap-4 border border-line bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <div>
              <p className="font-display text-sm font-semibold text-navy">Want a score that counts?</p>
              <p className="mt-1 text-sm leading-relaxed text-[#52697c]">
                Assignments are for practice. Topic quizzes and entrance papers are the assessments that count towards
                your record.
              </p>
            </div>
            <Link to="/assessments" className="btn btn-secondary flex-none">
              <span>Go to assessments</span>
              <ArrowUpRight size={15} aria-hidden="true" />
            </Link>
          </div>
        </>
      )}
    </PageShell>
  )
}
