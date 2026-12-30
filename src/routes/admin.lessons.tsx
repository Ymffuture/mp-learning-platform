import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useForm } from '@tanstack/react-form'
import { BookOpen, Plus } from 'lucide-react'
import { useState } from 'react'
import { SubjectCodeTile } from '@/components/SubjectGlyph'
import { Button } from '@/components/ui/Button'
import { CheckboxField, SelectField, TextAreaField, TextField } from '@/components/ui/Field'
import { Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { useToast } from '@/components/ui/Toast'
import { SUBJECTS, SUBJECT_BY_SLUG, SUBJECT_SLUGS, type Grade, type SubjectSlug } from '@/lib/constants'
import { fieldError, zodFieldError } from '@/lib/form'
import { formatDateTime } from '@/lib/format'
import { requireAdminRoute } from '@/lib/guards'
import { adminLessonSchema } from '@/lib/schemas'
import { adminListLessonsFn, adminSaveLessonFn } from '@/server/admin-content.functions'
import type { AdminLesson } from '@/server/admin-content.server'

export const Route = createFileRoute('/admin/lessons')({
  head: () => ({
    meta: [
      { title: 'Lessons | MP Academy Admin' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  beforeLoad: requireAdminRoute,
  loader: ({ context }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['admin-lessons'],
      queryFn: () => adminListLessonsFn(),
    }),
  component: AdminLessonsPage,
})

function AdminLessonsPage() {
  const fetchLessons = useServerFn(adminListLessonsFn)
  const { toast } = useToast()
  const { data: result } = useSuspenseQuery({ queryKey: ['admin-lessons'], queryFn: () => fetchLessons() })
  const [editing, setEditing] = useState<AdminLesson | null | 'new'>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [subjectFilter, setSubjectFilter] = useState<'all' | SubjectSlug>('all')
  const [gradeFilter, setGradeFilter] = useState<'all' | '10' | '11' | '12'>('all')

  if (!result.ok) {
    return (
      <PageShell>
        <PageHeader eyebrow="Admin workspace" title="Lessons" />
        <Notice tone="danger" title="Could not load lessons">{result.error}</Notice>
      </PageShell>
    )
  }

  const lessons = result.data.lessons.filter(
    (lesson) =>
      (subjectFilter === 'all' || lesson.subject === subjectFilter) &&
      (gradeFilter === 'all' || String(lesson.grade) === gradeFilter),
  )

  return (
    <PageShell>
      <PageHeader
        eyebrow="Admin workspace · Curriculum"
        title="Lessons"
        description="Create and edit grade-specific lessons for Mathematics, Physics and Life Sciences. Saved lessons are immediately available in the learner library for that grade."
        actions={
          <Button onClick={() => { setEditing('new'); setNotice(null) }}>
            <span className="flex items-center gap-2"><Plus size={16} aria-hidden="true" /> New lesson</span>
          </Button>
        }
      />

      {notice && (
        <div className="mt-6"><Notice tone="success" title="Lesson saved">{notice}</Notice></div>
      )}

      {editing !== null && (
        <LessonEditor
          key={editing === 'new' ? 'new' : editing.id}
          lesson={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null)
            setNotice(message)
            toast({ title: 'Lesson saved', description: message, tone: 'success' })
          }}
        />
      )}

      <div className="mt-6 flex flex-col gap-3 border border-line bg-white p-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div>
            <label htmlFor="lesson-filter-subject" className="field-label">Subject</label>
            <select id="lesson-filter-subject" className="field-select min-w-[180px]" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value as 'all' | SubjectSlug)}>
              <option value="all">All subjects</option>
              {SUBJECTS.map((subject) => <option key={subject.slug} value={subject.slug}>{subject.name}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="lesson-filter-grade" className="field-label">Grade</label>
            <select id="lesson-filter-grade" className="field-select min-w-[140px]" value={gradeFilter} onChange={(e) => setGradeFilter(e.target.value as 'all' | '10' | '11' | '12')}>
              <option value="all">All grades</option>
              <option value="10">Grade 10</option>
              <option value="11">Grade 11</option>
              <option value="12">Grade 12</option>
            </select>
          </div>
        </div>
        <p className="text-xs font-medium text-[#63798b]">{lessons.length} of {result.data.lessons.length} lessons</p>
      </div>

      {lessons.length === 0 ? (
        <div className="panel mt-5 border-dashed p-8">
          <p className="font-display font-semibold text-navy">No lessons match these filters.</p>
          <p className="mt-1 text-sm text-[#52697c]">Clear a filter or create a new lesson for this subject and grade.</p>
        </div>
      ) : (
        <div className="mt-5 grid gap-4 md:grid-cols-2">
          {lessons.map((lesson) => (
            <article key={lesson.id} className="panel flex flex-col p-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex items-center gap-3">
                  <SubjectCodeTile subject={lesson.subject} size="sm" />
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.12em] text-[#63798b]">Grade {lesson.grade} · {lesson.topic}</p>
                    <h2 className="mt-1 text-[1.05rem] font-semibold leading-snug">{lesson.title}</h2>
                  </div>
                </div>
                <span className={lesson.published ? 'tag tag-teal flex-none' : 'tag flex-none'}>{lesson.published ? 'Published' : 'Hidden'}</span>
              </div>
              <p className="mt-3 flex-1 text-sm leading-relaxed text-[#52697c]">{lesson.summary}</p>
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-mist pt-4">
                <span className="text-xs text-[#63798b]">{lesson.estimatedMinutes} min · Updated {formatDateTime(lesson.updatedAt)}</span>
                <Button size="sm" variant="secondary" onClick={() => { setEditing(lesson); setNotice(null) }}>
                  Edit lesson
                </Button>
              </div>
            </article>
          ))}
        </div>
      )}
    </PageShell>
  )
}

type LessonFormValues = {
  subject: SubjectSlug
  grade: Grade
  topic: string
  title: string
  summary: string
  content: string
  estimatedMinutes: number
  published: boolean
}

const lessonShape = adminLessonSchema.shape

function validateLessonField(name: keyof typeof lessonShape, value: unknown): string | undefined {
  return zodFieldError(lessonShape[name].safeParse(value))
}

function LessonEditor({
  lesson,
  onClose,
  onSaved,
}: {
  lesson: AdminLesson | null
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const queryClient = useQueryClient()
  const saveLesson = useServerFn(adminSaveLessonFn)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showErrors, setShowErrors] = useState(false)
  const [topicHint, setTopicHint] = useState(lesson?.subject ?? 'mathematics')

  const form = useForm({
    defaultValues: {
      subject: lesson?.subject ?? 'mathematics',
      grade: (lesson?.grade ?? 10) as Grade,
      topic: lesson?.topic ?? '',
      title: lesson?.title ?? '',
      summary: lesson?.summary ?? '',
      content: lesson?.content ?? '',
      estimatedMinutes: lesson?.estimatedMinutes ?? 12,
      published: lesson?.published ?? true,
    } as LessonFormValues,
    onSubmit: async ({ value }) => {
      setError(null)
      setPending(true)
      try {
        const response = await saveLesson({
          data: {
            id: lesson?.id,
            subject: value.subject,
            grade: value.grade,
            topic: value.topic.trim(),
            title: value.title.trim(),
            summary: value.summary.trim(),
            content: value.content.trim(),
            estimatedMinutes: value.estimatedMinutes,
            published: value.published,
          },
        })
        if (!response.ok) {
          setError(response.error)
          return
        }
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['admin-lessons'] }),
          queryClient.invalidateQueries({ queryKey: ['lesson-library'] }),
          queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        ])
        onSaved(lesson ? 'Lesson updated and live for learners in that grade.' : 'New lesson created and added to the library.')
      } catch {
        setError('Could not save the lesson right now. Please try again.')
      } finally {
        setPending(false)
      }
    },
  })

  const err = (fieldState: { meta: { isTouched: boolean; errors: unknown[] } }) =>
    showErrors || fieldState.meta.isTouched ? fieldError(fieldState.meta.errors[0]) : undefined

  return (
    <section className="panel mt-6 border-t-4 border-t-gold p-5 sm:p-7" aria-labelledby="lesson-editor-heading">
      <div className="flex flex-col gap-3 border-b border-mist pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="eyebrow">{lesson ? 'Edit lesson' : 'New lesson'}</p>
          <h2 id="lesson-editor-heading" className="mt-1 text-2xl font-semibold">{lesson ? lesson.title : 'Write a new lesson'}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#52697c]">
            Markdown supported: # headings, ## sections, **bold**, - bullet lists, 1. numbered lists, &gt; quotes and GFM tables. Maths equations render with KaTeX: use $...$ for inline and $$...$$ for display equations. Raw HTML is never executed.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={onClose} disabled={pending}>
          <span>Close editor</span>
        </Button>
      </div>

      {error && <div className="mt-5"><Notice tone="danger" title="Lesson not saved">{error}</Notice></div>}

      <form
        className="mt-6"
        noValidate
        onSubmit={async (event) => {
          event.preventDefault()
          event.stopPropagation()
          setShowErrors(true)
          setError(null)
          await form.validateAllFields('change')
          if (!form.state.canSubmit) {
            setError('Please fix the highlighted fields before saving.')
            return
          }
          await form.handleSubmit()
        }}
      >
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <form.Field name="subject" validators={{ onChange: ({ value }) => validateLessonField('subject', value) }}>
            {(field) => (
              <SelectField id="lesson-subject" label="Subject" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => { const next = e.target.value as SubjectSlug; field.handleChange(next); setTopicHint(next); if (!SUBJECT_BY_SLUG[next].topics.includes(form.getFieldValue('topic'))) form.setFieldValue('topic', '') }} error={err(field.state)} required>
                {SUBJECTS.map((subject) => <option key={subject.slug} value={subject.slug}>{subject.name}</option>)}
              </SelectField>
            )}
          </form.Field>
          <form.Field name="grade" validators={{ onChange: ({ value }) => validateLessonField('grade', value) }}>
            {(field) => (
              <SelectField id="lesson-grade" label="Grade" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(Number(e.target.value) as Grade)} error={err(field.state)} required>
                <option value={10}>Grade 10</option><option value={11}>Grade 11</option><option value={12}>Grade 12</option>
              </SelectField>
            )}
          </form.Field>
          <form.Field name="topic" validators={{ onChange: ({ value }) => validateLessonField('topic', value) }}>
            {(field) => (
              <SelectField id="lesson-topic" label="Topic" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={err(field.state)} required>
                <option value="">Select a topic</option>
                {SUBJECT_BY_SLUG[topicHint].topics.map((topic) => <option key={topic} value={topic}>{topic}</option>)}
              </SelectField>
            )}
          </form.Field>
          <form.Field name="estimatedMinutes" validators={{ onChange: ({ value }) => validateLessonField('estimatedMinutes', value) }}>
            {(field) => (
              <TextField id="lesson-minutes" type="number" min={3} max={90} label="Read time (minutes)" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(Number(e.target.value))} error={err(field.state)} required />
            )}
          </form.Field>
        </div>

        <div className="mt-5 grid gap-5">
          <form.Field name="title" validators={{ onChange: ({ value }) => validateLessonField('title', value) }}>
            {(field) => (
              <TextField id="lesson-title" label="Lesson title" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={err(field.state)} required />
            )}
          </form.Field>
          <form.Field name="summary" validators={{ onChange: ({ value }) => validateLessonField('summary', value) }}>
            {(field) => (
              <TextAreaField id="lesson-summary" label="Summary" rows={2} hint="One or two sentences shown on lesson cards and the dashboard." value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={err(field.state)} required />
            )}
          </form.Field>
          <form.Field name="content" validators={{ onChange: ({ value }) => validateLessonField('content', value) }}>
            {(field) => (
              <TextAreaField id="lesson-content" label="Lesson notes (Markdown)" rows={18} className="font-mono text-[0.86rem] leading-relaxed" hint="These notes are also what learners download as revision notes." value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={err(field.state)} required />
            )}
          </form.Field>
          <form.Field name="published" validators={{ onChange: ({ value }) => validateLessonField('published', value) }}>
            {(field) => (
              <CheckboxField id="lesson-published" checked={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.checked)} label="Published — visible to learners in this grade immediately" />
            )}
          </form.Field>
        </div>

        <div className="mt-6 flex flex-wrap items-center gap-3 border-t border-line pt-5">
          <Button type="submit" loading={pending} disabled={pending}>
            {lesson ? 'Save changes' : 'Create lesson'}
          </Button>
          <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>
            Cancel
          </Button>
        </div>
      </form>
    </section>
  )
}
