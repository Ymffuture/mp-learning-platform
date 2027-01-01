import { useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useEffect, useState } from 'react'
import { EmptyState, Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { SUBJECT_BY_SLUG, SUBJECTS, type SubjectSlug } from '@/lib/constants'
import { requireUserRoute } from '@/lib/guards'
import { getLessonLibraryFn } from '@/server/lesson.functions'

export const Route = createFileRoute('/exam-prep')({
  head: () => ({ meta: [{ title: 'Exam prep | MP Academy' }] }),
  beforeLoad: async (args) => ({ viewer: await requireUserRoute(args) }),
  component: ExamPrepPage,
})

function ExamPrepPage() {
  const { viewer } = Route.useRouteContext()
  if (viewer.role !== 'student') {
    return (
      <PageShell>
        <PageHeader eyebrow="Exam prep" title="Exam prep is a learner tool" />
        <div className="mt-6">
          <Notice title="Sign in as a learner">The revision planner follows a learner’s grade and lesson progress.</Notice>
        </div>
      </PageShell>
    )
  }
  return <Planner userId={viewer.id} />
}

/** State that survives reloads. Saved in this browser only. */
function useStored(key: string) {
  const [value, setValue] = useState('')
  useEffect(() => {
    try {
      setValue(localStorage.getItem(key) ?? '')
    } catch {}
  }, [key])
  function save(next: string) {
    setValue(next)
    try {
      localStorage.setItem(key, next)
    } catch {}
  }
  return [value, save] as const
}

function daysUntil(date: string) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((new Date(`${date}T00:00:00`).getTime() - today.getTime()) / 86_400_000)
}

function ExamTimer() {
  const [minutes, setMinutes] = useState(60)
  const [endsAt, setEndsAt] = useState<number | null>(null)
  const [left, setLeft] = useState<number | null>(null)

  useEffect(() => {
    if (endsAt === null) return
    // Measure against the end time so background tabs do not drift.
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((endsAt - Date.now()) / 1000))
      setLeft(seconds)
      if (seconds === 0) setEndsAt(null)
    }
    tick()
    const id = setInterval(tick, 500)
    return () => clearInterval(id)
  }, [endsAt])

  const shown = left ?? minutes * 60
  const clock = [Math.floor(shown / 3600), Math.floor(shown / 60) % 60, shown % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':')

  return (
    <section className="panel p-5">
      <h2 className="text-lg font-semibold">Timed practice</h2>
      <p className="mt-3 font-display text-4xl tabular-nums">{clock}</p>
      {left === 0 && <p role="alert" className="mt-1 text-sm font-semibold">Time is up. Put your pen down.</p>}
      <div className="mt-4 flex flex-wrap gap-2">
        {[30, 60, 120, 180].map((option) => (
          <button
            key={option}
            type="button"
            className={`btn btn-sm ${minutes === option ? 'btn-primary' : 'btn-secondary'}`}
            disabled={endsAt !== null}
            onClick={() => {
              setMinutes(option)
              setLeft(null)
            }}
          >
            {option} min
          </button>
        ))}
        <button
          type="button"
          className="btn btn-primary btn-sm"
          onClick={() => {
            if (endsAt !== null) return setEndsAt(null)
            setEndsAt(Date.now() + (left || minutes * 60) * 1000)
          }}
        >
          {endsAt !== null ? 'Pause' : left ? 'Resume' : 'Start'}
        </button>
        <button
          type="button"
          className="btn btn-secondary btn-sm"
          onClick={() => {
            setEndsAt(null)
            setLeft(null)
          }}
        >
          Reset
        </button>
      </div>
    </section>
  )
}

function Planner({ userId }: { userId: string }) {
  const fetchLibrary = useServerFn(getLessonLibraryFn)
  const { data: result } = useSuspenseQuery({ queryKey: ['lesson-library', userId], queryFn: () => fetchLibrary() })
  const [subject, setSubject] = useState<SubjectSlug>(SUBJECTS[0]!.slug)
  const [examDate, setExamDate] = useStored(`mp-exam-date:${userId}:${subject}`)
  const [revisedRaw, setRevised] = useStored(`mp-revised:${userId}`)

  if (!result.ok) {
    return (
      <PageShell>
        <Notice tone="danger" title="We could not load exam prep">{result.error}</Notice>
      </PageShell>
    )
  }

  const lessons = result.data.lessons.filter((lesson) => lesson.subject === subject)
  const revised = new Set(revisedRaw.split(',').filter(Boolean))
  const remaining = lessons.filter((lesson) => !revised.has(lesson.id))
  const done = lessons.length - remaining.length
  const days = examDate ? daysUntil(examDate) : null
  const perDay = days !== null && days > 0 ? Math.ceil(remaining.length / days) : null

  function toggle(id: string) {
    if (revised.has(id)) revised.delete(id)
    else revised.add(id)
    setRevised([...revised].join(','))
  }

  return (
    <PageShell>
      <PageHeader
        eyebrow={`Grade ${result.data.grade}`}
        title="Exam prep"
        description="Set your exam date, revise topic by topic and practise against the clock."
      />

      <div className="mt-8 flex flex-wrap gap-2">
        {SUBJECTS.map((item) => (
          <button
            key={item.slug}
            type="button"
            aria-pressed={subject === item.slug}
            className={`btn btn-sm ${subject === item.slug ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setSubject(item.slug)}
          >
            {item.name}
          </button>
        ))}
      </div>

      <div className="mt-6 grid gap-5 md:grid-cols-2">
        <section className="panel p-5">
          <h2 className="text-lg font-semibold">{SUBJECT_BY_SLUG[subject].name} countdown</h2>
          <label className="mt-3 block text-sm">
            Exam date
            <input
              type="date"
              value={examDate}
              onChange={(event) => setExamDate(event.target.value)}
              className="mt-1 block w-full border border-line p-2"
            />
          </label>
          <p className="mt-3 text-sm" role="status">
            {days === null && 'Add your date to get a daily target.'}
            {days !== null && days < 0 && 'That date has passed. Pick your next exam.'}
            {days === 0 && 'Your exam is today. Good luck!'}
            {perDay !== null && `${days} days left. Revise ${perDay} ${perDay === 1 ? 'topic' : 'topics'} a day.`}
          </p>
          <label className="mt-3 block text-sm">
            Revised {done} of {lessons.length}
            <progress className="mt-1 block w-full" value={done} max={lessons.length || 1} />
          </label>
        </section>
        <ExamTimer />
      </div>

      <h2 className="mt-10 text-xl font-semibold">Revision checklist</h2>
      {lessons.length === 0 ? (
        <div className="mt-4">
          <EmptyState title="No lessons yet" description="Topics appear here once lessons are published for your grade." />
        </div>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {lessons.map((lesson) => (
            <li key={lesson.id} className="panel flex flex-wrap items-center gap-3 p-4">
              <label className="flex min-w-0 flex-1 items-center gap-3">
                <input type="checkbox" checked={revised.has(lesson.id)} onChange={() => toggle(lesson.id)} />
                <span>
                  <span className="block font-semibold">{lesson.title}</span>
                  <span className="text-xs">{lesson.topic}</span>
                </span>
              </label>
              <Link to="/lessons/$slug" params={{ slug: lesson.slug }} className="btn btn-secondary btn-sm">Study</Link>
              <Link to="/assignments/$slug" params={{ slug: lesson.slug }} className="btn btn-primary btn-sm">Practise</Link>
            </li>
          ))}
        </ul>
      )}
    </PageShell>
  )
}
