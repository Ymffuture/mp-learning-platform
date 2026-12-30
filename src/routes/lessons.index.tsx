import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { ArrowUpRight, CheckCircle2, Clock } from 'lucide-react'
import { SubjectCodeTile } from '@/components/SubjectGlyph'
import { EmptyState, Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { SUBJECTS } from '@/lib/constants'
import { requireStudentRoute } from '@/lib/guards'
import { getLessonLibraryFn } from '@/server/lesson.functions'

export const Route = createFileRoute('/lessons/')({
  head: () => ({
    meta: [
      { title: 'Lesson library | MP Academy' },
      { name: 'description', content: 'Grade-specific Mathematics, Physics and Life Sciences lessons with downloadable revision notes.' },
    ],
  }),
  beforeLoad: requireStudentRoute,
  loader: ({ context }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['lesson-library'],
      queryFn: () => getLessonLibraryFn(),
    }),
  component: LessonsPage,
})

function LessonsPage() {
  const fetchLibrary = useServerFn(getLessonLibraryFn)
  const { data: result } = useSuspenseQuery({ queryKey: ['lesson-library'], queryFn: () => fetchLibrary() })

  if (!result.ok) {
    return (
      <PageShell>
        <PageHeader eyebrow="Lessons" title="Lesson library" />
        <Notice tone="danger" title="We could not load your lesson library">{result.error}</Notice>
      </PageShell>
    )
  }

  const { grade, lessons, completedCount } = result.data
  const progress = lessons.length ? Math.round((completedCount / lessons.length) * 100) : 0

  return (
    <PageShell>
      <PageHeader
        eyebrow={`Lesson library · Grade ${grade}`}
        title="Learn it once. Understand it properly."
        description="Short, focused notes written for your grade, each with three useful videos. Read a lesson, watch the videos, check your understanding, mark it complete, then download the revision notes to keep offline."
      />

      <div className="mt-8 border border-line bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="font-display text-sm font-semibold text-navy">Grade {grade} progress</p>
            <p className="mt-1 text-sm text-[#5b7183]">
              {completedCount} of {lessons.length} lessons marked complete
            </p>
          </div>
          <span className="font-display text-2xl font-semibold text-teal-deep">{progress}%</span>
        </div>
        <div className="mt-4 h-2 w-full bg-mist" aria-hidden="true">
          <div className="h-full bg-teal transition-[width] duration-500" style={{ width: `${progress}%` }} />
        </div>
      </div>

      {lessons.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            title="No lessons published for your grade yet"
            description="Your lesson library is being prepared. In the meantime, you can practise with topic quizzes or start an entrance paper."
            action={
              <Link to="/assessments" className="btn btn-primary">
                <span>Go to assessments</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-10 space-y-12">
          {SUBJECTS.map((subject) => {
            const subjectLessons = lessons.filter((lesson) => lesson.subject === subject.slug)
            if (!subjectLessons.length) return null
            return (
              <section key={subject.slug} aria-labelledby={`lessons-${subject.slug}`}>
                <div className="flex items-center gap-4 border-b border-line pb-4">
                  <SubjectCodeTile subject={subject.slug} size="md" />
                  <div>
                    <p className="eyebrow">Grade {grade} · {subject.code}</p>
                    <h2 id={`lessons-${subject.slug}`} className="mt-1 text-2xl font-semibold">{subject.name}</h2>
                  </div>
                </div>

                <div className="mt-5 grid gap-4 md:grid-cols-2">
                  {subjectLessons.map((lesson) => (
                    <article key={lesson.id} className="panel group flex flex-col p-5 sm:p-6">
                      <div className="flex items-start justify-between gap-4">
                        <span className="tag">{lesson.topic}</span>
                        {lesson.completed ? (
                          <span className="tag tag-teal flex-none">
                            <CheckCircle2 size={12} aria-hidden="true" />
                            Completed
                          </span>
                        ) : (
                          <span className="flex flex-none items-center gap-1.5 text-xs text-[#667c8e]">
                            <Clock size={13} aria-hidden="true" />
                            {lesson.estimatedMinutes} min
                          </span>
                        )}
                      </div>
                      <h3 className="mt-4 text-balance text-[1.2rem] font-semibold leading-snug">{lesson.title}</h3>
                      <p className="mt-2.5 flex-1 text-sm leading-relaxed text-[#52697c]">{lesson.summary}</p>
                      <Link
                        to="/lessons/$slug"
                        params={{ slug: lesson.slug }}
                        className="btn btn-secondary btn-block mt-5"
                      >
                        <span>{lesson.completed ? 'Revisit lesson' : 'Open lesson'}</span>
                        <ArrowUpRight size={15} aria-hidden="true" />
                      </Link>
                    </article>
                  ))}
                </div>
              </section>
            )
          })}
        </div>
      )}
    </PageShell>
  )
}
