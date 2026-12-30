import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { ArrowUpRight, ClipboardCheck, ListChecks, Trophy } from 'lucide-react'
import { PageHeader, PageShell } from '@/components/ui/PageHeader'
import { getSessionFn } from '@/server/auth.functions'

export const Route = createFileRoute('/assessments/')({
  head: () => ({
    meta: [
      { title: 'Assessments | MP Academy' },
      { name: 'description', content: 'Entrance papers, topic quizzes and results — understand how assessment works at MP Academy.' },
    ],
  }),
  component: AssessmentsHub,
})

const cards = [
  {
    title: 'Entrance Assessment',
    eyebrow: 'Unlock registration',
    icon: ClipboardCheck,
    body: 'Choose one subject to study on its own, or a pair. Write one 20-minute paper per subject — each has 10 questions and is worth 20 marks.',
    points: ['13/20 (65%) passes a paper', 'One attempt per subject at a time', 'Pass your chosen papers to unlock registration'],
    to: '/assessments/entrance',
    cta: 'Go to entrance assessment',
  },
  {
    title: 'Topic Quizzes',
    eyebrow: 'Practise and get feedback',
    icon: ListChecks,
    body: 'Short, grade-specific quizzes for each topic. Submit your answers to see your score, the correct answers and a worked explanation for every question.',
    points: ['10 questions · 20 marks each', 'Feedback after you submit', 'Built only from your grade’s question bank'],
    to: '/assessments/quizzes',
    cta: 'Choose a topic quiz',
  },
  {
    title: 'Results',
    eyebrow: 'Know where you stand',
    icon: Trophy,
    body: 'Every submitted paper appears here with its score, outcome and next available attempt date. Entrance papers never reveal their answers.',
    points: ['Instant scores and pass status', 'Retake windows shown clearly', 'Quiz feedback stays available to review'],
    to: '/assessments/results',
    cta: 'View your results',
  },
]

function AssessmentsHub() {
  const fetchSession = useServerFn(getSessionFn)
  const { data: user } = useQuery({ queryKey: ['session'], queryFn: () => fetchSession(), staleTime: 0 })
  const signedIn = Boolean(user)

  return (
    <PageShell>
      <PageHeader
        eyebrow="Assessments"
        title="Test your footing before the climb."
        description="Assessment at MP Academy is here to guide you, not to catch you out. Start with your entrance paper, keep learning with topic quizzes, and always know exactly where you stand."
      />

      <div className="mt-10 grid gap-6 lg:grid-cols-3">
        {cards.map(({ title, eyebrow, icon: Icon, body, points, to, cta }) => (
          <article key={title} className="panel flex flex-col">
            <div className="border-b border-line bg-navy p-5 text-white">
              <div className="flex items-center justify-between gap-4">
                <span className="flex h-11 w-11 items-center justify-center border border-white/20 bg-white/5 text-gold">
                  <Icon size={21} aria-hidden="true" />
                </span>
                <span className="text-[0.65rem] font-semibold uppercase tracking-[0.16em] text-gold">{eyebrow}</span>
              </div>
              <h2 className="mt-5 text-[1.45rem] font-semibold text-white">{title}</h2>
            </div>
            <div className="flex flex-1 flex-col p-6">
              <p className="text-[0.95rem] leading-relaxed text-[#52697c]">{body}</p>
              <ul className="mt-5 space-y-2.5 border-t border-mist pt-5 text-sm text-[#3f566a]">
                {points.map((point) => (
                  <li key={point} className="flex items-start gap-2.5">
                    <span className="mt-2 h-1.5 w-1.5 flex-none bg-teal" aria-hidden="true" />
                    {point}
                  </li>
                ))}
              </ul>
              <div className="mt-6 flex-1" />
              <Link to={to as never} className="btn btn-primary btn-block">
                <span>{cta}</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            </div>
          </article>
        ))}
      </div>

      <div className="mt-8 grid gap-5 border border-line bg-white p-6 sm:grid-cols-[1fr_auto] sm:items-center sm:p-7">
        <div>
          <p className="eyebrow">Before you start</p>
          <p className="mt-2 max-w-3xl text-[0.95rem] leading-relaxed text-[#4d6477]">
            You need a free learner account to write assessments. Your papers are always drawn from your own grade. Each paper runs for 20 minutes from the moment you open it; an unsubmitted paper expires and counts as 0.
          </p>
        </div>
        {signedIn ? (
          <Link to="/account/dashboard" className="btn btn-secondary">
            <span>Open dashboard</span>
            <span className="btn-chevron" aria-hidden="true">→</span>
          </Link>
        ) : (
          <Link to="/account/register" className="btn btn-secondary">
            <span>Create free account</span>
            <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        )}
      </div>
    </PageShell>
  )
}
