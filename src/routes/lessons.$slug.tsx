import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { ArrowLeft, BookOpen, CheckCircle2, Clapperboard, Clock, Download, MessageCircle, NotebookPen } from 'lucide-react'
import { LessonVideos } from '@/components/lessons/LessonVideos'
import { MarkdownContent } from '@/components/MarkdownContent'
import { SubjectCodeTile } from '@/components/SubjectGlyph'
import { Button } from '@/components/ui/Button'
import { Notice } from '@/components/ui/PageHeader'
import { useToast } from '@/components/ui/Toast'
import { SUBJECT_BY_SLUG, type SubjectSlug } from '@/lib/constants'
import { getLessonVideos } from '@/lib/lesson-videos'
import { formatDate } from '@/lib/format'
import { requireStudentRoute } from '@/lib/guards'
import { getLessonFn, setLessonCompleteFn } from '@/server/lesson.functions'

export const Route = createFileRoute('/lessons/$slug')({
  head: ({ params }) => ({
    meta: [
      { title: 'Lesson notes | MP Academy' },
      { name: 'description', content: `Grade-specific lesson notes: ${params.slug.replace(/-/g, ' ')}.` },
    ],
  }),
  beforeLoad: requireStudentRoute,
  loader: ({ context, params }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['lesson', params.slug],
      queryFn: () => getLessonFn({ data: { slug: params.slug } }),
    }),
  component: LessonPage,
})

function LessonPage() {
  const { slug } = Route.useParams()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const fetchLesson = useServerFn(getLessonFn)
  const setComplete = useServerFn(setLessonCompleteFn)
  const { data: result } = useSuspenseQuery({
    queryKey: ['lesson', slug],
    queryFn: () => fetchLesson({ data: { slug } }),
  })

  const mutation = useMutation({
    mutationFn: (payload: { lessonId: string; complete: boolean }) => setComplete({ data: payload }),
    onSuccess: async (response, variables) => {
      if (!response.ok) {
        toast({ title: 'Could not update progress', description: response.error, tone: 'error' })
        return
      }
      toast({
        title: variables.complete ? 'Lesson marked complete' : 'Lesson marked as not complete',
        description: variables.complete
          ? 'It now counts towards your dashboard progress.'
          : 'You can mark it complete again whenever you are ready.',
        tone: variables.complete ? 'success' : 'info',
      })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['lesson', slug] }),
        queryClient.invalidateQueries({ queryKey: ['lesson-library'] }),
        queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
      ])
    },
    onError: () => {
      toast({ title: 'Could not update progress', description: 'Check your connection and try again.', tone: 'error' })
    },
  })

  if (!result.ok) {
    return (
      <div className="mx-auto max-w-4xl px-5 py-10 sm:px-8">
        <Link to="/lessons" className="inline-flex items-center gap-2 font-display text-sm font-semibold text-teal-deep hover:text-navy">
          <ArrowLeft size={16} aria-hidden="true" />
          Lesson library
        </Link>
        <div className="mt-6">
          <Notice tone="danger" title="We could not open this lesson">{result.error}</Notice>
        </div>
      </div>
    )
  }

  const lesson = result.data
  if (!lesson) {
    return (
      <div className="mx-auto max-w-4xl px-5 py-10 sm:px-8">
        <Link to="/lessons" className="inline-flex items-center gap-2 font-display text-sm font-semibold text-teal-deep hover:text-navy">
          <ArrowLeft size={16} aria-hidden="true" />
          Lesson library
        </Link>
        <div className="mt-6">
          <Notice tone="info" title="This lesson is not available for your grade">
            It may belong to another grade or no longer be published. Your lesson library only shows notes written for your current grade.
          </Notice>
        </div>
      </div>
    )
  }

  const subjectName = SUBJECT_BY_SLUG[lesson.subject as SubjectSlug]?.name ?? lesson.subject
  const videoCount = getLessonVideos(lesson.subject, lesson.topic).length

  return (
    <div className="mx-auto max-w-[1180px] px-5 py-10 sm:px-8 sm:py-12 lg:px-10">
      <Link to="/lessons" className="inline-flex items-center gap-2 font-display text-sm font-semibold text-teal-deep hover:text-navy">
        <ArrowLeft size={16} aria-hidden="true" />
        Lesson library
      </Link>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_280px]">
        <div>
          <header className="border border-line border-t-4 border-t-gold bg-white p-6 sm:p-8">
            <div className="flex flex-wrap items-center gap-3">
              <SubjectCodeTile subject={lesson.subject} size="sm" />
              <span className="eyebrow">Grade {lesson.grade} · {subjectName}</span>
              {lesson.completed && (
                <span className="tag tag-teal">
                  <CheckCircle2 size={12} aria-hidden="true" />
                  Completed
                </span>
              )}
            </div>
            <p className="mt-5 text-xs font-semibold uppercase tracking-[0.14em] text-teal-deep">{lesson.topic}</p>
            <h1 className="mt-2 text-balance text-[2rem] font-semibold leading-[1.1] sm:text-[2.5rem]">{lesson.title}</h1>
            <p className="mt-4 max-w-2xl text-pretty text-[1.02rem] leading-relaxed text-[#4f6679]">{lesson.summary}</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-mist pt-4 text-xs font-medium text-[#62788a]">
              <span className="flex items-center gap-1.5"><Clock size={14} aria-hidden="true" /> {lesson.estimatedMinutes} min read</span>
              <span className="flex items-center gap-1.5"><BookOpen size={14} aria-hidden="true" /> Lesson notes</span>
              {videoCount > 0 && (
                <span className="flex items-center gap-1.5"><Clapperboard size={14} aria-hidden="true" /> {videoCount} videos</span>
              )}
              {lesson.completedAt && <span>Completed {formatDate(lesson.completedAt)}</span>}
            </div>
          </header>

          <article className="panel mt-5 p-6 sm:p-8 lg:p-10">
            <MarkdownContent content={lesson.content} />
          </article>

          <LessonVideos subject={lesson.subject} topic={lesson.topic} />
        </div>

        <aside className="space-y-4 lg:sticky lg:top-8 lg:self-start">
          <div className="panel p-5">
            <p className="eyebrow">Lesson actions</p>
            <p className="mt-2 text-sm leading-relaxed text-[#52697c]">
              {lesson.completed
                ? 'You have marked this lesson complete. Revisit it whenever you need a refresher.'
                : 'Finished reading? Mark it complete so it counts towards your dashboard progress.'}
            </p>
            <div className="mt-4 flex flex-col gap-2.5">
              {mutation.isError && (
                <p className="text-xs font-medium text-[#8c1d17]" role="alert">Could not update progress. Please try again.</p>
              )}
              <Button
                block
                variant={lesson.completed ? 'secondary' : 'primary'}
                loading={mutation.isPending}
                onClick={() => mutation.mutate({ lessonId: lesson.id, complete: !lesson.completed })}
              >
                {lesson.completed ? 'Mark as not complete' : 'Mark lesson complete'}
              </Button>
              <Link to="/assignments/$slug" params={{ slug: lesson.slug }} className="btn btn-secondary btn-block">
                <span className="flex items-center gap-2"><NotebookPen size={15} aria-hidden="true" /> Practice assignment</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
              <a href={`/api/notes/${lesson.slug}`} className="btn btn-secondary btn-block" download>
                <span className="flex items-center gap-2"><Download size={15} aria-hidden="true" /> Download notes</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </a>
              <button
                type="button"
                className="btn btn-secondary btn-block"
                onClick={() => window.dispatchEvent(new CustomEvent('mp:open-sona'))}
              >
                <span className="flex items-center gap-2"><MessageCircle size={15} aria-hidden="true" /> Ask Sona about this</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </button>
            </div>
            <p className="mt-3 text-xs leading-relaxed text-[#6a7f91]">
              Notes download as a Markdown file you can open offline or import into your own notes app.
            </p>
          </div>

          <div className="border border-line bg-white p-5">
            <p className="eyebrow">Lesson details</p>
            <dl className="mt-3 space-y-2.5 text-sm">
              <div className="flex justify-between gap-3">
                <dt className="text-[#607688]">Subject</dt>
                <dd className="text-right font-medium text-navy">{subjectName}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#607688]">Grade</dt>
                <dd className="text-right font-medium text-navy">Grade {lesson.grade}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#607688]">Topic</dt>
                <dd className="text-right font-medium text-navy">{lesson.topic}</dd>
              </div>
            </dl>
          </div>

          <div className="border border-teal/30 bg-[#eef8f6] p-5">
            <p className="font-display text-sm font-semibold text-navy">Ready to test it?</p>
            <p className="mt-1.5 text-xs leading-relaxed text-[#456174]">
              Practise this topic with a 10-question quiz and get worked feedback on every answer.
            </p>
            <Link to="/assessments/quizzes" className="btn btn-primary btn-sm btn-block mt-3">
              <span>Open topic quizzes</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
          </div>
        </aside>
      </div>
    </div>
  )
}
