import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { Link, createFileRoute, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { CalendarClock, Check, Clock, LockKeyhole, Play, RotateCcw, ShieldCheck } from 'lucide-react'
import { useState } from 'react'
import { SubjectCodeTile } from '@/components/SubjectGlyph'
import { Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { SUBJECTS, SUBJECT_BY_SLUG, type SubjectSlug } from '@/lib/constants'
import { requireStudentRoute } from '@/lib/guards'
import { formatDateTime } from '@/lib/format'
import { getEntranceOverviewFn, startEntranceFn, startPaperFn } from '@/server/assessment.functions'

export const Route = createFileRoute('/assessments/entrance')({
  head: () => ({
    meta: [
      { title: 'Entrance Assessment | MP Academy' },
      { name: 'description', content: 'Choose one subject or a pair, then pass a 20-minute entrance paper for each to unlock registration.' },
    ],
  }),
  beforeLoad: requireStudentRoute,
  loader: ({ context }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['entrance-overview'],
      queryFn: () => getEntranceOverviewFn(),
    }),
  component: EntrancePage,
})

function EntrancePage() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const fetchOverview = useServerFn(getEntranceOverviewFn)
  const startEntrance = useServerFn(startEntranceFn)
  const startPaper = useServerFn(startPaperFn)

  const { data: result } = useSuspenseQuery({
    queryKey: ['entrance-overview'],
    queryFn: () => fetchOverview(),
  })
  const [selected, setSelected] = useState<SubjectSlug[]>([])
  const [error, setError] = useState<string | null>(null)

  const startEntranceMutation = useMutation({
    mutationFn: async (subjects: SubjectSlug[]) => {
      return startEntrance({ data: { subjects, firstSubject: subjects[0]! } })
    },
    onSuccess: async (response, subjects) => {
      if (!response.ok) {
        setError(response.error)
        return
      }
      await queryClient.invalidateQueries({ queryKey: ['entrance-overview'] })
      await queryClient.invalidateQueries({ queryKey: ['dashboard'] })
      await router.navigate({ to: '/assessments/paper/$attemptId', params: { attemptId: response.data.attemptId } })
    },
    onError: () => setError('Could not start your paper. Please try again.'),
  })

  const startPaperMutation = useMutation({
    mutationFn: (subject: SubjectSlug) => startPaper({ data: { kind: 'entrance', subject } }),
    onSuccess: async (response) => {
      if (!response.ok) {
        setError(response.error)
        return
      }
      await queryClient.invalidateQueries({ queryKey: ['entrance-overview'] })
      await router.navigate({ to: '/assessments/paper/$attemptId', params: { attemptId: response.data.attemptId } })
    },
    onError: () => setError('Could not open that paper. Please try again.'),
  })

  if (!result.ok) {
    return (
      <PageShell>
        <PageHeader eyebrow="Entrance assessment" title="Entrance papers" />
        <Notice tone="danger" title="We could not load your entrance assessment" >{result.error}</Notice>
      </PageShell>
    )
  }

  const overview = result.data
  const busy = startEntranceMutation.isPending || startPaperMutation.isPending

  function toggleSubject(slug: SubjectSlug) {
    setError(null)
    setSelected((current) => {
      if (current.includes(slug)) return current.filter((item) => item !== slug)
      if (current.length >= 2) return current
      return [...current, slug]
    })
  }

  return (
    <PageShell>
      <PageHeader
        eyebrow="Assessments · Entrance"
        title="One subject or a pair. One clear next step."
        description={
          <>
            Take a single subject on its own, or add a second for the pair price. Each entrance paper confirms that you are ready for Grade {overview.grade}: 10 questions, 20 minutes, 20 marks. Score at least 13 to pass.
          </>
        }
      />

      {error && (
        <div className="mt-6">
          <Notice tone="danger" title="That step did not go through">{error}</Notice>
        </div>
      )}

      {!overview.choice ? (
        <section className="mt-9" aria-labelledby="choose-subjects-heading">
          <div className="panel">
            <div className="border-b border-line p-6 sm:p-8">
              <p className="eyebrow">Step 1 of 2</p>
              <h2 id="choose-subjects-heading" className="mt-2 text-2xl font-semibold">Choose your subject or pair</h2>
              <p className="mt-3 max-w-2xl text-[0.95rem] leading-relaxed text-[#52697c]">
                Pick one subject if you want to study it on its own, or add a second to take the pair. Your choice locks as soon as you start your first paper. Select a subject to add it, then select it again to remove it.
              </p>
            </div>

            <fieldset className="p-6 sm:p-8">
              <legend className="sr-only">Choose one or two entrance subjects</legend>
              <div className="grid gap-4 md:grid-cols-3">
                {SUBJECTS.map((subject) => {
                  const active = selected.includes(subject.slug)
                  const order = selected.indexOf(subject.slug)
                  const disabled = busy || (!active && selected.length >= 2)
                  return (
                    <button
                      key={subject.slug}
                      type="button"
                      role="checkbox"
                      aria-checked={active}
                      disabled={disabled}
                      onClick={() => toggleSubject(subject.slug)}
                      className={`group relative flex flex-col items-start border p-5 text-left transition-all ${
                        active
                          ? 'border-teal bg-[#eef7f6] shadow-[inset_0_0_0_1px_var(--color-teal)]'
                          : 'border-line bg-white hover:border-teal hover:bg-[#f5faf9]'
                      } disabled:cursor-not-allowed disabled:opacity-50`}
                    >
                      <span className="flex w-full items-start justify-between gap-3">
                        <SubjectCodeTile subject={subject.slug} size="md" />
                        <span
                          className={`flex h-6 w-6 flex-none items-center justify-center border ${
                            active ? 'border-teal bg-teal text-white' : 'border-line bg-white text-transparent'
                          }`}
                          aria-hidden="true"
                        >
                          {active && order === 0 ? <span className="font-display text-[11px] font-bold">1</span> : <Check size={14} strokeWidth={3} />}
                        </span>
                      </span>
                      <span className="mt-4 font-display text-lg font-semibold text-navy">{subject.name}</span>
                      <span className="mt-1.5 text-sm leading-relaxed text-[#5a7083]">{subject.blurb}</span>
                      <span className="mt-4 border-t border-line pt-3 text-[0.72rem] font-semibold uppercase tracking-[0.12em] text-[#6a8092]">
                        {active ? (order === 0 ? 'Starts first' : 'Second paper') : 'Select subject'}
                      </span>
                    </button>
                  )
                })}
              </div>

              <div className="mt-7 flex flex-col gap-4 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-sm font-semibold text-navy">
                    {selected.length === 0 && 'No subjects selected yet'}
                    {selected.length === 1 && `${SUBJECT_BY_SLUG[selected[0]!].name} selected — start now, or add a second subject`}
                    {selected.length === 2 && `${SUBJECT_BY_SLUG[selected[0]!].name} + ${SUBJECT_BY_SLUG[selected[1]!].name} selected`}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#62788a]">
                    {selected.length === 2
                      ? `Your first paper will be ${SUBJECT_BY_SLUG[selected[0]!].name}. Deselect and reselect to change the order.`
                      : selected.length === 1
                        ? `You can study ${SUBJECT_BY_SLUG[selected[0]!].name} on its own and register for it once you pass. Add a second subject for the pair price.`
                        : 'You can choose one subject or two, and change your selection until you start the first paper.'}
                  </p>
                </div>
                <button
                  type="button"
                  className="btn btn-primary btn-lg w-full sm:w-auto"
                  disabled={selected.length < 1 || busy}
                  onClick={() => {
                    if (selected.length >= 1) {
                      setError(null)
                      startEntranceMutation.mutate(selected.slice(0, 2))
                    }
                  }}
                >
                  <span className="flex-1">
                    {startEntranceMutation.isPending
                      ? 'Preparing your paper…'
                      : selected.length === 2
                        ? 'Lock choice and start first paper'
                        : 'Lock choice and start paper'}
                  </span>
                  <span className="btn-chevron" aria-hidden="true">→</span>
                </button>
              </div>
            </fieldset>
          </div>

          <div className="mt-6 grid gap-4 sm:grid-cols-3">
            {[
              { icon: Clock, title: '20 minutes per paper', text: 'The timer starts the moment you open a paper and cannot be paused.' },
              { icon: ShieldCheck, title: 'Grade-specific questions', text: `Every question is drawn from the Grade ${overview.grade} bank for your chosen subject.` },
              { icon: LockKeyhole, title: 'Answers stay private', text: 'Entrance papers never reveal correct answers or explanations — only your score.' },
            ].map(({ icon: Icon, title, text }) => (
              <div key={title} className="flex gap-3 border border-line bg-white p-5">
                <Icon size={19} className="mt-0.5 flex-none text-teal-deep" aria-hidden="true" />
                <div>
                  <p className="font-display text-sm font-semibold text-navy">{title}</p>
                  <p className="mt-1.5 text-sm leading-relaxed text-[#52697c]">{text}</p>
                </div>
              </div>
            ))}
          </div>
        </section>
      ) : (
        <section className="mt-9" aria-labelledby="papers-heading">
          <div className="flex flex-col gap-4 border border-line bg-white p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div>
              <p className="eyebrow">Your chosen subjects</p>
              <h2 id="papers-heading" className="mt-2 text-2xl font-semibold">
                {overview.choice.map((slug) => SUBJECT_BY_SLUG[slug].name).join(' + ')}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#52697c]">
                Chosen {overview.chosenAt ? formatDateTime(overview.chosenAt) : 'earlier'}. Your choice is locked for all entrance attempts.
              </p>
            </div>
            <div className="flex items-center gap-2 border border-line bg-paper px-4 py-3 text-sm text-[#42596c]">
              <LockKeyhole size={16} className="flex-none text-teal-deep" aria-hidden="true" />
              Subject choice locked
            </div>
          </div>

          {overview.canRegister && (
            <div className="mt-6">
              <Notice
                tone="success"
                title={`${overview.passedSubjects.map((slug) => SUBJECT_BY_SLUG[slug].name).join(' and ')} passed — registration is unlocked`}
                action={
                  <Link to="/account/registration" className="btn btn-primary btn-sm">
                    <span>Start registration</span>
                    <span className="btn-chevron" aria-hidden="true">→</span>
                  </Link>
                }
              >
                {overview.passedSubjects.length === 1
                  ? `You passed your entrance paper. You can register to study ${SUBJECT_BY_SLUG[overview.passedSubjects[0]!].name} on its own.`
                  : `You passed ${overview.passedSubjects.map((slug) => SUBJECT_BY_SLUG[slug].name).join(' and ')}. Your programme is ready for your application.`}
              </Notice>
            </div>
          )}

          <div className={`mt-6 grid gap-6${overview.papers.length > 1 ? ' md:grid-cols-2' : ''}`}>
            {overview.papers.map((paper) => {
              const subject = SUBJECT_BY_SLUG[paper.subject]
              const { decision } = paper
              const inProgress = paper.attempts.find((attempt) => attempt.status === 'in_progress')
              const bestSubmitted = paper.attempts.filter((attempt) => attempt.status === 'submitted' && (attempt.score ?? 0) > 0)
              const bestScore = bestSubmitted.length
                ? Math.max(...bestSubmitted.map((attempt) => attempt.score ?? 0))
                : decision.bestScore
              const isPassed = decision.reason === 'passed'
              return (
                <article key={paper.subject} className="panel flex flex-col">
                  <div className="flex items-start justify-between gap-4 border-b border-line p-5 sm:p-6">
                    <div className="flex items-center gap-4">
                      <SubjectCodeTile subject={paper.subject} size="md" />
                      <div>
                        <p className="eyebrow">{subject.code} · Entrance paper</p>
                        <h3 className="mt-1 text-xl font-semibold">{subject.name}</h3>
                      </div>
                    </div>
                    {isPassed && (
                      <span className="tag tag-teal">
                        <Check size={12} strokeWidth={3} aria-hidden="true" />
                        Passed
                      </span>
                    )}
                  </div>

                  <div className="flex flex-1 flex-col p-5 sm:p-6">
                    <div className="grid grid-cols-3 gap-px border border-line bg-line text-center">
                      <div className="bg-white px-2 py-3">
                        <p className="font-display text-lg font-semibold text-navy">{decision.bestScore ?? '—'}<span className="text-xs font-normal text-[#758a9b]">/20</span></p>
                        <p className="mt-0.5 text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-[#6d8293]">Best score</p>
                      </div>
                      <div className="bg-white px-2 py-3">
                        <p className="font-display text-lg font-semibold text-navy">{decision.attemptsUsed}<span className="text-xs font-normal text-[#758a9b]">/3</span></p>
                        <p className="mt-0.5 text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-[#6d8293]">Attempts</p>
                      </div>
                      <div className="bg-white px-2 py-3">
                        <p className="font-display text-lg font-semibold text-navy">13<span className="text-xs font-normal text-[#758a9b]">/20</span></p>
                        <p className="mt-0.5 text-[0.65rem] font-semibold uppercase tracking-[0.1em] text-[#6d8293]">To pass</p>
                      </div>
                    </div>

                    <p className="mt-5 text-sm leading-relaxed text-[#4b6275]">{decision.message}</p>
                    {decision.reason === 'cooldown' && decision.nextAttemptAt && (
                      <p className="mt-3 flex items-start gap-2 border border-gold/50 bg-[#fdf5e4] p-3 text-sm text-[#624913]">
                        <CalendarClock size={17} className="mt-0.5 flex-none" aria-hidden="true" />
                        <span>Your next {subject.name} paper opens on <strong className="font-semibold">{formatDateTime(decision.nextAttemptAt)}</strong>.</span>
                      </p>
                    )}

                    <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                      {inProgress ? (
                        <Link
                          to="/assessments/paper/$attemptId"
                          params={{ attemptId: inProgress.id }}
                          className="btn btn-primary flex-1"
                        >
                          <span className="flex items-center gap-2">
                            <Play size={15} aria-hidden="true" />
                            Resume paper
                          </span>
                          <span className="btn-chevron" aria-hidden="true">→</span>
                        </Link>
                      ) : decision.allowed ? (
                        <button
                          type="button"
                          className="btn btn-primary flex-1"
                          disabled={busy}
                          onClick={() => {
                            setError(null)
                            startPaperMutation.mutate(paper.subject)
                          }}
                        >
                          <span className="flex items-center gap-2">
                            {decision.attemptsUsed > 0 ? <RotateCcw size={15} aria-hidden="true" /> : <Play size={15} aria-hidden="true" />}
                            {startPaperMutation.isPending ? 'Preparing paper…' : decision.attemptsUsed > 0 ? 'Start rewrite' : 'Start paper'}
                          </span>
                          <span className="btn-chevron" aria-hidden="true">→</span>
                        </button>
                      ) : (
                        <button type="button" className="btn btn-secondary flex-1" disabled>
                          <span>{isPassed ? 'Paper passed' : decision.reason === 'cooldown' ? 'Rewrite not open yet' : 'No attempts remaining'}</span>
                          <span className="btn-chevron" aria-hidden="true">→</span>
                        </button>
                      )}
                      {bestSubmitted.length > 0 && bestSubmitted[0] && (
                        <Link
                          to="/assessments/results/$attemptId"
                          params={{ attemptId: bestSubmitted[0].id }}
                          className="btn btn-secondary sm:w-auto"
                        >
                          <span>Latest result</span>
                          <span className="btn-chevron" aria-hidden="true">→</span>
                        </Link>
                      )}
                    </div>
                  </div>
                </article>
              )
            })}
          </div>

          <div className="mt-8 flex flex-col gap-4 border border-line bg-white p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6">
            <p className="text-sm leading-relaxed text-[#52697c]">
              <strong className="font-semibold text-navy">Before you open a paper:</strong> find a quiet spot with a stable connection. The 20-minute countdown begins as soon as the paper loads, and an unsubmitted paper expires as 0.
            </p>
            <Link to="/assessments/results" className="btn btn-secondary btn-sm flex-none">
              <span>All results</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
          </div>
        </section>
      )}
    </PageShell>
  )
}
