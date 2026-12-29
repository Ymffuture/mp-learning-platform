import { useQuery } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { ArrowUpRight, BookOpen, CheckCircle2, Clock, Download, FileCheck2, MessageCircle } from 'lucide-react'
import { FourPointStar } from '@/components/brand/MpLogo'
import { SUBJECT_ACCENT, SubjectCodeTile, SubjectGlyph } from '@/components/SubjectGlyph'
import { Notice, PageShell } from '@/components/ui/PageHeader'
import {
  PAIR_PRICES,
  SUBJECTS,
  SUBJECT_BY_SLUG,
  SUBJECT_SLUGS,
  formatZar,
  pairKey,
  type SubjectSlug,
} from '@/lib/constants'
import { getSessionFn } from '@/server/auth.functions'

export const Route = createFileRoute('/subjects/$slug')({
  head: ({ params }) => {
    const subject = SUBJECT_BY_SLUG[params.slug as SubjectSlug]
    return {
      meta: [
        { title: subject ? `${subject.name} | Grades 10–12 | MP Academy` : 'Subject | MP Academy' },
        {
          name: 'description',
          content: subject
            ? `${subject.name} for Grades 10–12: grade-specific lessons, topic quizzes with worked feedback and a 20-minute entrance paper. ${subject.blurb}`
            : 'Explore Mathematics, Physics and Life Sciences pathways at MP Academy.',
        },
      ],
    }
  },
  component: SubjectPage,
})

const TOPIC_BLURBS: Record<string, string> = {
  'Algebra & Number': 'Exponent laws, surds, quadratics and the algebraic fluency that underpins every later topic.',
  'Functions & Graphs': 'Gradients, intercepts, asymptotes and transformations — and how they connect to calculus in Grade 12.',
  'Trigonometry & Geometry': 'Special angles, identities, general solutions and coordinate geometry, practised in exam language.',
  'Finance, Data & Probability': 'Simple and compound growth, hire purchase, annuities, averages and probability models.',
  Mechanics: 'Motion, forces, momentum and energy. Learn to draw the situation before choosing an equation.',
  'Waves & Light': 'Wave behaviour, sound, refraction, lenses, photons and the photoelectric effect.',
  'Electricity & Magnetism': 'Circuits, resistance, power, alternating current and transformers.',
  'Energy & Change': 'Conservation, work, specific heat, efficiency and power in real systems.',
  'Cells & Molecular Life': 'Cells, membranes, photosynthesis, respiration, DNA and protein synthesis.',
  'Human Systems & Homeostasis': 'Exchange surfaces, transport, nerves, hormones and feedback loops.',
  'Genetics & Reproduction': 'Meiosis, variation, inheritance patterns, pedigrees and genetic disorders.',
  'Ecology & Evolution': 'Energy flow, populations, succession, speciation and evidence for common ancestry.',
}

const GRADE_FOCUS: Record<SubjectSlug, string[]> = {
  mathematics: [
    'Grade 10 builds the grammar: equations, exponents, graphs, special angles and basic finance.',
    'Grade 11 extends it: surds, quadratics, hyperbolas, exponentials and the area rule.',
    'Grade 12 connects it: calculus, inverses, trigonometric identities and financial models.',
  ],
  physics: [
    'Grade 10 focuses on describing motion, basic waves, circuits and energy calculations.',
    'Grade 11 adds momentum, refraction, lenses, parallel circuits and specific heat.',
    'Grade 12 moves into projectiles, photons, AC, transformers and the work–energy theorem.',
  ],
  'life-sciences': [
    'Grade 10 starts with cells, human systems, basic genetics and ecosystems.',
    'Grade 11 deepens energy processes, homeostasis, meiosis and population ecology.',
    'Grade 12 focuses on DNA technology, inheritance patterns, hormones and speciation.',
  ],
}

function SubjectPage() {
  const { slug } = Route.useParams()
  const subject = SUBJECT_BY_SLUG[slug as SubjectSlug]
  const fetchSession = useServerFn(getSessionFn)
  const { data: user } = useQuery({ queryKey: ['session'], queryFn: () => fetchSession(), staleTime: 0 })

  if (!subject) {
    return (
      <PageShell>
        <Notice tone="warning" title="That subject is not offered">
          MP Academy offers Mathematics, Physics and Life Sciences. Choose one of the subjects below to see its route.
        </Notice>
        <div className="mt-5 flex flex-wrap gap-3">
          {SUBJECTS.map((item) => (
            <Link key={item.slug} to="/subjects/$slug" params={{ slug: item.slug }} className="btn btn-secondary">
              <span>{item.name}</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
          ))}
        </div>
      </PageShell>
    )
  }

  const accent = SUBJECT_ACCENT[subject.slug]
  const pairs = SUBJECT_SLUGS.filter((item) => item !== subject.slug).map((other) => ({
    other: SUBJECT_BY_SLUG[other],
    price: PAIR_PRICES[pairKey(subject.slug, other)] ?? 0,
  }))
  const startHref = user ? (user.role === 'admin' ? '/admin/applications' : '/assessments') : '/account/register'
  const startLabel = user ? (user.role === 'admin' ? 'Open admin workspace' : 'Open assessments') : 'Create account & start'

  return (
    <>
      <section className="bg-paper pb-4">
        <div className="mx-auto max-w-[1180px] px-5 pt-10 sm:px-8 sm:pt-14 lg:px-10">
          <div className="panel-dark relative overflow-hidden">
            <div className="absolute right-0 top-0 h-1.5 w-full" style={{ background: subject.slug === 'mathematics' ? '#1583b0' : subject.slug === 'physics' ? '#e0b04f' : '#1f8a8a' }} aria-hidden="true" />
            <div className="grid gap-10 p-6 pt-9 sm:p-10 sm:pt-12 lg:grid-cols-[1.2fr_0.8fr] lg:items-center">
              <div>
                <p className="eyebrow eyebrow-gold flex items-center gap-2">
                  <FourPointStar size={13} aria-hidden="true" />
                  Subject · Grades 10–12 · CAPS aligned
                </p>
                <div className="mt-5 flex items-center gap-4">
                  <span className="flex h-14 w-14 flex-none items-center justify-center border border-white/20 bg-white/5 text-gold">
                    <SubjectGlyph subject={subject.slug} size={28} />
                  </span>
                  <h1 className="text-balance text-4xl font-semibold text-white sm:text-5xl">{subject.name}</h1>
                </div>
                <p className="mt-5 max-w-2xl text-pretty text-[1.05rem] leading-relaxed text-white/72">{subject.description}</p>
                <div className="mt-8 flex flex-col gap-3 sm:flex-row">
                  <Link to={startHref as never} className="btn btn-primary btn-lg">
                    <span>{startLabel}</span>
                    <span className="btn-chevron" aria-hidden="true">→</span>
                  </Link>
                  <Link to="/lessons" className="btn btn-on-dark btn-lg">
                    <span>Browse lesson library</span>
                    <span className="btn-chevron" aria-hidden="true">→</span>
                  </Link>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-px border border-white/15 bg-white/15">
                {[
                  { label: 'Grade levels', value: '10 · 11 · 12' },
                  { label: 'Topics', value: `${subject.topics.length} core strands` },
                  { label: 'Entrance paper', value: '10 Qs · 20 min' },
                  { label: 'Single subject', value: formatZar(subject.priceZar) },
                ].map((item) => (
                  <div key={item.label} className="bg-navy-deep/80 p-4 sm:p-5">
                    <p className="text-[0.62rem] font-semibold uppercase tracking-[0.14em] text-white/45">{item.label}</p>
                    <p className="mt-2 font-display text-[1.02rem] font-semibold text-white">{item.value}</p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-paper py-10 sm:py-14">
        <div className="mx-auto max-w-[1180px] px-5 sm:px-8 lg:px-10">
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-14">
            <div>
              <p className={`eyebrow ${accent.text}`}>What you will learn</p>
              <h2 className="mt-3 text-balance text-3xl font-semibold">Four strands. One connected subject.</h2>
              <p className="mt-4 text-pretty leading-relaxed text-[#52697c]">
                Each strand is broken into lessons and quizzes at your exact grade level. You will always know which topic you are practising and why it matters.
              </p>
              <div className="mt-6 border border-line border-l-4 border-l-gold bg-white p-5">
                <p className="flex items-center gap-2 font-display text-sm font-semibold text-navy">
                  <MessageCircle size={16} className="flex-none text-teal-deep" aria-hidden="true" />
                  Stuck between lessons?
                </p>
                <p className="mt-2 text-sm leading-relaxed text-[#52697c]">
                  Ask Sona, the study coach, to explain a concept step by step. Sona pauses automatically while any assessment is open.
                </p>
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {subject.topics.map((topic) => (
                <article key={topic} className="panel border-t-4 border-t-line p-5" style={{ borderTopColor: subject.slug === 'mathematics' ? '#1583b0' : subject.slug === 'physics' ? '#e0b04f' : '#1f8a8a' }}>
                  <SubjectCodeTile subject={subject.slug} size="sm" />
                  <h3 className="mt-4 text-[1.15rem] font-semibold leading-snug">{topic}</h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#52697c]">{TOPIC_BLURBS[topic]}</p>
                </article>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="border-y border-line bg-white">
        <div className="mx-auto max-w-[1180px] px-5 py-14 sm:px-8 lg:px-10">
          <div className="grid gap-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-14">
            <div>
              <p className="eyebrow">How the three grades build</p>
              <h2 className="mt-3 text-balance text-3xl font-semibold">A grade-specific climb, not a repeat.</h2>
              <ol className="mt-7 space-y-5">
                {GRADE_FOCUS[subject.slug].map((text, index) => (
                  <li key={text} className="flex gap-4">
                    <span className="flex h-9 w-9 flex-none items-center justify-center bg-navy font-display text-xs font-semibold text-gold">
                      {10 + index}
                    </span>
                    <div className="border-b border-mist pb-5">
                      <p className="font-display text-sm font-semibold text-navy">Grade {10 + index}</p>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#52697c]">{text}</p>
                    </div>
                  </li>
                ))}
              </ol>
              <p className="mt-6 text-sm leading-relaxed text-[#52697c]">
                {subject.focus.join(' · ')}
              </p>
            </div>

            <div>
              <p className="eyebrow">How the route works in {subject.shortName}</p>
              <h2 className="mt-3 text-balance text-3xl font-semibold">Learn. Practise. Prove it.</h2>
              <div className="mt-7 space-y-4">
                {[
                  { icon: BookOpen, title: 'Learn the idea', text: `Read a short Grade ${user?.grade ?? '10–12'} lesson, check your understanding and mark it complete. Download the notes to revise offline.` },
                  { icon: FileCheck2, title: 'Practise with feedback', text: 'Take a 10-question topic quiz. After you submit, see the correct answer and a worked explanation for every question.' },
                  { icon: CheckCircle2, title: 'Prove your readiness', text: `Sit the 20-minute ${subject.name} entrance paper when you choose this subject. Score 13/20 to pass. Entrance answers are never revealed.` },
                ].map(({ icon: Icon, title, text }) => (
                  <div key={title} className="flex gap-4 border border-line p-4">
                    <span className="flex h-10 w-10 flex-none items-center justify-center border border-line bg-paper text-teal-deep">
                      <Icon size={19} aria-hidden="true" />
                    </span>
                    <div>
                      <p className="font-display text-[0.95rem] font-semibold text-navy">{title}</p>
                      <p className="mt-1.5 text-sm leading-relaxed text-[#52697c]">{text}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-paper py-14 sm:py-16">
        <div className="mx-auto max-w-[1180px] px-5 sm:px-8 lg:px-10">
          <div className="grid gap-6 lg:grid-cols-[1fr_0.85fr] lg:items-stretch">
            <div className="panel p-6 sm:p-8">
              <p className="eyebrow">Fees for this subject</p>
              <h2 className="mt-2 text-3xl font-semibold">{formatZar(subject.priceZar)} as a single subject.</h2>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-[#52697c]">
                You only pay after passing two entrance papers and submitting your registration. If you passed {subject.name} and one other subject, you can enrol for {subject.shortName} alone or take the pair for less.
              </p>
              <ul className="mt-5 divide-y divide-mist border-y border-line">
                {pairs.map(({ other, price }) => (
                  <li key={other.slug} className="flex items-center justify-between gap-4 py-3.5">
                    <span className="flex items-center gap-3 text-sm font-medium text-navy">
                      <SubjectGlyph subject={other.slug} size={17} className="text-teal-deep" />
                      {subject.name} + {other.name}
                    </span>
                    <span className="font-display text-base font-semibold text-teal-deep">{formatZar(price)}</span>
                  </li>
                ))}
              </ul>
              <Link to="/account/register" className="btn btn-primary mt-6">
                <span>Create your free account</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            </div>

            <div className="panel-dark p-6 sm:p-8">
              <p className="eyebrow eyebrow-gold">Explore another subject</p>
              <div className="mt-4 space-y-3">
                {SUBJECTS.filter((item) => item.slug !== subject.slug).map((other) => (
                  <Link
                    key={other.slug}
                    to="/subjects/$slug"
                    params={{ slug: other.slug }}
                    className="group flex items-center justify-between gap-4 border border-white/14 p-4 transition-colors hover:border-gold hover:bg-white/5"
                  >
                    <span className="flex items-center gap-3.5">
                      <SubjectCodeTile subject={other.slug} size="sm" />
                      <span>
                        <span className="block font-display text-[0.95rem] font-semibold text-white">{other.name}</span>
                        <span className="mt-0.5 block text-xs text-white/50">Grades 10–12 · from {formatZar(other.priceZar)}</span>
                      </span>
                    </span>
                    <ArrowUpRight size={17} className="flex-none text-gold transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" aria-hidden="true" />
                  </Link>
                ))}
              </div>
              <div className="mt-7 flex flex-col gap-3 border-t border-white/12 pt-5 sm:flex-row">
                <Link to="/account/login" className="btn btn-on-dark btn-sm flex-1">
                  <span className="flex items-center gap-2"><Clock size={14} aria-hidden="true" /> Sign in</span>
                  <span className="btn-chevron" aria-hidden="true">→</span>
                </Link>
                <Link to="/account/register" className="btn btn-on-dark btn-sm flex-1">
                  <span className="flex items-center gap-2"><Download size={14} aria-hidden="true" /> Start learning</span>
                  <span className="btn-chevron" aria-hidden="true">→</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  )
}
