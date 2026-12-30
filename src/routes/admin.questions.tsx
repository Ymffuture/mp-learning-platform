import { useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useForm } from '@tanstack/react-form'
import { Plus } from 'lucide-react'
import { useEffect, useState } from 'react'
import { z } from 'zod'
import { MathText } from '@/components/MathText'
import { Button } from '@/components/ui/Button'
import { CheckboxField, SelectField, TextAreaField, TextField } from '@/components/ui/Field'
import { Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { useToast } from '@/components/ui/Toast'
import { SUBJECTS, SUBJECT_BY_SLUG, type Grade, type SubjectSlug } from '@/lib/constants'
import { fieldError, zodFieldError } from '@/lib/form'
import { requireAdminRoute } from '@/lib/guards'
import { adminQuestionSchema } from '@/lib/schemas'
import { adminListQuestionsFn, adminSaveQuestionFn } from '@/server/admin-content.functions'
import type { AdminQuestion } from '@/server/admin-content.server'

export const Route = createFileRoute('/admin/questions')({
  head: () => ({
    meta: [
      { title: 'Questions | MP Academy Admin' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  beforeLoad: requireAdminRoute,
  loader: ({ context }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['admin-questions'],
      queryFn: () => adminListQuestionsFn(),
    }),
  component: AdminQuestionsPage,
})

function AdminQuestionsPage() {
  const fetchQuestions = useServerFn(adminListQuestionsFn)
  const { toast } = useToast()
  const { data: result } = useSuspenseQuery({ queryKey: ['admin-questions'], queryFn: () => fetchQuestions() })
  const [editing, setEditing] = useState<AdminQuestion | null | 'new'>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [subjectFilter, setSubjectFilter] = useState<'all' | SubjectSlug>('all')
  const [gradeFilter, setGradeFilter] = useState<'all' | '10' | '11' | '12'>('all')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [search, setSearch] = useState('')
  const [showCount, setShowCount] = useState(30)

  useEffect(() => { setShowCount(30) }, [subjectFilter, gradeFilter, statusFilter, search])

  if (!result.ok) {
    return (
      <PageShell>
        <PageHeader eyebrow="Admin workspace" title="Questions" />
        <Notice tone="danger" title="Could not load the question bank">{result.error}</Notice>
      </PageShell>
    )
  }

  const allQuestions = result.data.questions
  const query = search.trim().toLowerCase()
  const filtered = allQuestions.filter((question) => {
    if (subjectFilter !== 'all' && question.subject !== subjectFilter) return false
    if (gradeFilter !== 'all' && String(question.grade) !== gradeFilter) return false
    if (statusFilter === 'active' && !question.active) return false
    if (statusFilter === 'inactive' && question.active) return false
    if (query && !`${question.prompt} ${question.topic} ${question.options.join(' ')}`.toLowerCase().includes(query)) return false
    return true
  })
  const visible = filtered.slice(0, showCount)

  return (
    <PageShell>
      <PageHeader
        eyebrow="Admin workspace · Question bank"
        title="Questions"
        description={`Add, edit and deactivate questions in the grade-specific bank. ${allQuestions.length.toLocaleString('en-ZA')} questions are currently stored. Deactivated questions stay in history but are never selected for new papers or quizzes.`}
        actions={
          <Button onClick={() => { setEditing('new'); setNotice(null) }}>
            <span className="flex items-center gap-2"><Plus size={16} aria-hidden="true" /> New question</span>
          </Button>
        }
      />

      {notice && <div className="mt-6"><Notice tone="success" title="Question saved">{notice}</Notice></div>}

      {editing !== null && (
        <QuestionEditor
          key={editing === 'new' ? 'new' : editing.id}
          question={editing === 'new' ? null : editing}
          onClose={() => setEditing(null)}
          onSaved={(message) => {
            setEditing(null)
            setNotice(message)
            toast({ title: 'Question saved', description: message, tone: 'success' })
          }}
        />
      )}

      <div className="mt-6 grid gap-3 border border-line bg-white p-4 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label htmlFor="q-filter-subject" className="field-label">Subject</label>
          <select id="q-filter-subject" className="field-select" value={subjectFilter} onChange={(e) => setSubjectFilter(e.target.value as 'all' | SubjectSlug)}>
            <option value="all">All subjects</option>
            {SUBJECTS.map((subject) => <option key={subject.slug} value={subject.slug}>{subject.name}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor="q-filter-grade" className="field-label">Grade</label>
          <select id="q-filter-grade" className="field-select" value={gradeFilter} onChange={(e) => setGradeFilter(e.target.value as 'all' | '10' | '11' | '12')}>
            <option value="all">All grades</option><option value="10">Grade 10</option><option value="11">Grade 11</option><option value="12">Grade 12</option>
          </select>
        </div>
        <div>
          <label htmlFor="q-filter-status" className="field-label">Status</label>
          <select id="q-filter-status" className="field-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}>
            <option value="all">All questions</option><option value="active">Active only</option><option value="inactive">Inactive only</option>
          </select>
        </div>
        <div className="sm:col-span-2">
          <label htmlFor="q-filter-search" className="field-label">Search</label>
          <input id="q-filter-search" type="search" className="field-input" placeholder="Search prompt, options or topic…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      <p className="mt-3 text-xs font-medium text-[#63798b]">Showing {visible.length} of {filtered.length} matching questions</p>

      <section className="panel mt-3 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-8">
            <p className="font-display font-semibold text-navy">No questions match these filters.</p>
            <p className="mt-1 text-sm text-[#52697c]">Try a broader search or add a new question to this pool.</p>
          </div>
        ) : (
          <>
            <ul className="divide-y divide-mist md:hidden">
              {visible.map((question) => (
                <li key={question.id} className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <MathText as="p" text={question.prompt} className="text-sm font-medium text-navy" />
                      <p className="mt-1 text-xs text-[#6a7f91]">
                        {question.id.startsWith('q_custom_') ? 'Custom question' : 'Generated bank question'} · {question.options.length} options
                      </p>
                    </div>
                    <span className={`${question.active ? 'tag tag-teal' : 'tag tag-red'} flex-none`}>{question.active ? 'Active' : 'Inactive'}</span>
                  </div>
                  <p className="mt-3 text-xs text-[#63798b]">
                    {SUBJECT_BY_SLUG[question.subject].shortName} · Grade {question.grade} · {question.topic}
                  </p>
                  <p className="mt-2 text-xs leading-relaxed text-[#3f566a]">
                    <span className="font-medium text-navy">Correct answer:</span>{' '}
                    {question.options[question.correctIndex] ? (
                      <MathText text={question.options[question.correctIndex]!} />
                    ) : (
                      '—'
                    )}
                  </p>
                  <Button block size="sm" variant="secondary" className="mt-3" onClick={() => { setEditing(question); setNotice(null) }}>Edit</Button>
                </li>
              ))}
            </ul>

            <div className="relative hidden overflow-x-auto md:block">
              <table className="table-clean min-w-[980px]">
                <thead>
                  <tr><th>Question</th><th>Pool</th><th>Correct answer</th><th>Status</th><th><span className="sr-only">Action</span></th></tr>
                </thead>
                <tbody>
                  {visible.map((question) => (
                    <tr key={question.id}>
                      <td className="max-w-[420px]">
                        <MathText as="p" text={question.prompt} className="line-clamp-2 text-sm font-medium text-navy" />
                        <p className="mt-1 text-xs text-[#6a7f91]">{question.id.startsWith('q_custom_') ? 'Custom question' : 'Generated bank question'} · {question.options.length} options</p>
                      </td>
                      <td className="text-sm">
                        {SUBJECT_BY_SLUG[question.subject].shortName} · Grade {question.grade}
                        <span className="mt-0.5 block text-xs text-[#63798b]">{question.topic}</span>
                      </td>
                      <td className="max-w-[220px] text-sm">
                        {question.options[question.correctIndex] ? (
                          <MathText text={question.options[question.correctIndex]!} className="line-clamp-2 text-[#3f566a]" />
                        ) : (
                          <span className="text-[#3f566a]">—</span>
                        )}
                      </td>
                      <td>
                        <span className={question.active ? 'tag tag-teal' : 'tag tag-red'}>{question.active ? 'Active' : 'Inactive'}</span>
                      </td>
                      <td className="text-right">
                        <Button size="sm" variant="secondary" onClick={() => { setEditing(question); setNotice(null) }}>Edit</Button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {showCount < filtered.length && (
              <div className="flex justify-center border-t border-line p-4">
                <Button variant="secondary" size="sm" onClick={() => setShowCount((count) => count + 30)}>
                  Show 30 more questions
                </Button>
              </div>
            )}
          </>
        )}
      </section>

      <p className="mt-6 text-xs leading-relaxed text-[#6b8091]">
        Questions must use one of the official topics so they can be selected for topic quizzes, entrance papers and practice assignments. Write maths in plain notation (for example x^4 or x²) or as LaTeX inside $...$; it is typeset automatically for learners. The correct answer is stored separately from the order learners see; options are shuffled per attempt when a paper is created.
      </p>
    </PageShell>
  )
}

type QuestionFormValues = {
  subject: SubjectSlug
  grade: Grade
  topic: string
  prompt: string
  optionA: string
  optionB: string
  optionC: string
  optionD: string
  correctIndex: number
  explanation: string
  active: boolean
}

const qShape = adminQuestionSchema.shape
const optionSchema = z.string().trim().min(1, 'Enter an answer option.').max(240, 'Keep each option under 240 characters.')

function QuestionEditor({
  question,
  onClose,
  onSaved,
}: {
  question: AdminQuestion | null
  onClose: () => void
  onSaved: (message: string) => void
}) {
  const queryClient = useQueryClient()
  const saveQuestion = useServerFn(adminSaveQuestionFn)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [showErrors, setShowErrors] = useState(false)
  const [topicSubject, setTopicSubject] = useState<SubjectSlug>(question?.subject ?? 'mathematics')

  const form = useForm({
    defaultValues: {
      subject: question?.subject ?? 'mathematics',
      grade: (question?.grade ?? 10) as Grade,
      topic: question?.topic ?? '',
      prompt: question?.prompt ?? '',
      optionA: question?.options[0] ?? '',
      optionB: question?.options[1] ?? '',
      optionC: question?.options[2] ?? '',
      optionD: question?.options[3] ?? '',
      correctIndex: question?.correctIndex ?? 0,
      explanation: question?.explanation ?? '',
      active: question?.active ?? true,
    } as QuestionFormValues,
    onSubmit: async ({ value }) => {
      setError(null)
      const payload = {
        id: question?.id,
        subject: value.subject,
        grade: value.grade,
        topic: value.topic,
        prompt: value.prompt.trim(),
        options: [value.optionA, value.optionB, value.optionC, value.optionD] as [string, string, string, string],
        correctIndex: value.correctIndex,
        explanation: value.explanation.trim(),
        active: value.active,
      }
      const parsed = adminQuestionSchema.safeParse(payload)
      if (!parsed.success) {
        setError(parsed.error.issues[0]?.message ?? 'Check the question fields.')
        return
      }
      setPending(true)
      try {
        const response = await saveQuestion({ data: parsed.data })
        if (!response.ok) {
          setError(response.error)
          return
        }
        await queryClient.invalidateQueries({ queryKey: ['admin-questions'] })
        onSaved(question ? 'Question updated. Changes apply to new papers and quizzes from now on.' : 'New question added to the active Grade bank.')
      } catch {
        setError('Could not save the question right now. Please try again.')
      } finally {
        setPending(false)
      }
    },
  })

  const err = (fieldState: { meta: { isTouched: boolean; errors: unknown[] } }) =>
    showErrors || fieldState.meta.isTouched ? fieldError(fieldState.meta.errors[0]) : undefined

  const errorFrom = (result: { success: true } | { success: false; error: { issues: Array<{ message: string }> } }) => zodFieldError(result)

  return (
    <section className="panel mt-6 border-t-4 border-t-gold p-5 sm:p-7" aria-labelledby="question-editor-heading">
      <div className="flex flex-col gap-3 border-b border-mist pb-5 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <p className="eyebrow">{question ? 'Edit question' : 'New question'}</p>
          <h2 id="question-editor-heading" className="mt-1 text-2xl font-semibold">{question ? 'Update question' : 'Write a new question'}</h2>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#52697c]">
            Four different options are required. Questions are drawn only for the subject, grade and topic selected here. Save as inactive to remove a question from new papers without deleting it.
          </p>
        </div>
        <Button variant="secondary" size="sm" onClick={onClose} disabled={pending}>Close editor</Button>
      </div>

      {error && <div className="mt-5"><Notice tone="danger" title="Question not saved">{error}</Notice></div>}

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
        <div className="grid gap-5 sm:grid-cols-3">
          <form.Field name="subject" validators={{ onChange: ({ value }) => errorFrom(qShape.subject.safeParse(value)) }}>
            {(field) => (
              <SelectField id="q-subject" label="Subject" value={field.state.value} onChange={(e) => { const next = e.target.value as SubjectSlug; field.handleChange(next); setTopicSubject(next); form.setFieldValue('topic', '') }} error={err(field.state)} required>
                {SUBJECTS.map((subject) => <option key={subject.slug} value={subject.slug}>{subject.name}</option>)}
              </SelectField>
            )}
          </form.Field>
          <form.Field name="grade" validators={{ onChange: ({ value }) => errorFrom(qShape.grade.safeParse(value)) }}>
            {(field) => (
              <SelectField id="q-grade" label="Grade" value={field.state.value} onChange={(e) => field.handleChange(Number(e.target.value) as Grade)} error={err(field.state)} required>
                <option value={10}>Grade 10</option><option value={11}>Grade 11</option><option value={12}>Grade 12</option>
              </SelectField>
            )}
          </form.Field>
          <form.Field name="topic" validators={{ onChange: ({ value }) => errorFrom(qShape.topic.safeParse(value)) }}>
            {(field) => (
              <SelectField id="q-topic" label="Topic" value={field.state.value} onChange={(e) => field.handleChange(e.target.value)} error={err(field.state)} required>
                <option value="">Select a topic</option>
                {SUBJECT_BY_SLUG[topicSubject].topics.map((topic) => <option key={topic} value={topic}>{topic}</option>)}
              </SelectField>
            )}
          </form.Field>
        </div>

        <div className="mt-5">
          <form.Field name="prompt" validators={{ onChange: ({ value }) => errorFrom(qShape.prompt.safeParse(value)) }}>
            {(field) => <TextAreaField id="q-prompt" label="Question prompt" rows={3} value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={err(field.state)} required />}
          </form.Field>
        </div>

        <fieldset className="mt-6">
          <legend className="field-label">Answer options <span className="text-teal-deep" aria-hidden="true">*</span></legend>
          <div className="grid gap-4 sm:grid-cols-2">
            {([
              ['optionA', 'Option A'], ['optionB', 'Option B'], ['optionC', 'Option C'], ['optionD', 'Option D'],
            ] as const).map(([name, label]) => (
              <form.Field key={name} name={name} validators={{ onChange: ({ value }) => errorFrom(optionSchema.safeParse(value)) }}>
                {(field) => (
                  <TextField id={`q-${name}`} label={label} value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={err(field.state)} required />
                )}
              </form.Field>
            ))}
          </div>
        </fieldset>

        <div className="mt-5 grid gap-5 sm:grid-cols-[220px_1fr]">
          <form.Field name="correctIndex" validators={{ onChange: ({ value }) => errorFrom(qShape.correctIndex.safeParse(value)) }}>
            {(field) => (
              <SelectField id="q-correct" label="Correct option" value={field.state.value} onChange={(e) => field.handleChange(Number(e.target.value))} error={err(field.state)} required>
                <option value={0}>A</option><option value={1}>B</option><option value={2}>C</option><option value={3}>D</option>
              </SelectField>
            )}
          </form.Field>
          <form.Field name="explanation" validators={{ onChange: ({ value }) => errorFrom(qShape.explanation.safeParse(value)) }}>
            {(field) => <TextAreaField id="q-explanation" label="Worked explanation" rows={3} value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={err(field.state)} required />}
          </form.Field>
        </div>

        <div className="mt-5">
          <form.Field name="active" validators={{ onChange: ({ value }) => errorFrom(qShape.active.safeParse(value)) }}>
            {(field) => <CheckboxField id="q-active" checked={field.state.value} onChange={(e) => field.handleChange(e.target.checked)} label="Active — available for new papers and quizzes" />}
          </form.Field>
        </div>

        <div className="mt-6 flex flex-wrap gap-3 border-t border-line pt-5">
          <Button type="submit" loading={pending} disabled={pending}>{question ? 'Save question' : 'Add question'}</Button>
          <Button type="button" variant="secondary" onClick={onClose} disabled={pending}>Cancel</Button>
        </div>
      </form>
    </section>
  )
}
