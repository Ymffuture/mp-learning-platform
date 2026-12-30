import { Link, createFileRoute } from '@tanstack/react-router'
import { motion } from 'framer-motion'
import { ArrowUpRight, Check, Clock, FileText, Sparkles } from 'lucide-react'
import { FourPointStar } from '@/components/brand/MpLogo'
import { AscentMap } from '@/components/home/AscentMap'
import { SUBJECT_ACCENT, SubjectCodeTile } from '@/components/SubjectGlyph'
import { SUBJECTS, formatZar } from '@/lib/constants'
import { EASE_ROUTE, fadeIn, inViewOnce, riseIn, staggerChildren } from '@/lib/motion'

export const Route = createFileRoute('/')({
  head: () => ({
    meta: [
      { title: 'MP Academy | Your route to Grade 10–12 Maths, Physics & Life Sciences' },
      {
        name: 'description',
        content:
          'A guided CAPS learning path for Mathematics, Physics and Life Sciences. Grade-specific lessons, topic quizzes and a single-subject or pair entrance assessment that unlocks registration.',
      },
    ],
  }),
  component: HomePage,
})

const journeySteps = [
  {
    label: 'Step 01',
    title: 'Choose your subject',
    body: 'Pick one subject to study on its own, or add a second to take the pair. Your choice locks when you open your first entrance paper, so your route stays clear.',
    accent: 'border-t-blue',
    note: 'Mathematics, Physics or Life Sciences',
  },
  {
    label: 'Step 02',
    title: 'Prove your readiness',
    body: 'Each subject has a 20-minute entrance paper with 10 questions. Score 13 out of 20 to pass. You will see your result straight away.',
    accent: 'border-t-gold',
    note: '10 questions · 20 minutes · 13/20 to pass',
  },
  {
    label: 'Step 03',
    title: 'Unlock registration',
    body: 'Pass your entrance paper, complete the six-step application, upload your supporting documents and pay the programme fee. Track every step from your dashboard.',
    accent: 'border-t-teal',
    note: 'From R340 for one subject, or R640 for a pair',
  },
]

const heroFacts = [
  'Grade-specific question bank',
  'Immediate quiz feedback',
  'Downloadable lesson notes',
]

function HomePage() {
  return (
    <>
      <section className="relative overflow-hidden">
        <div className="mx-auto max-w-[1180px] px-5 pb-14 pt-10 sm:px-8 sm:pb-20 sm:pt-14 lg:px-10 lg:pb-24 lg:pt-20">
          <div className="grid items-center gap-12 xl:grid-cols-[1.02fr_0.98fr] xl:gap-14">
            <motion.div variants={staggerChildren(0.09, 0.05)} initial="hidden" animate="visible">
              <motion.p variants={riseIn} className="eyebrow flex items-center gap-2.5">
                <FourPointStar size={13} className="text-gold" />
                CAPS · Grades 10–12 · South Africa
              </motion.p>
              <motion.h1 variants={riseIn} className="mt-5 text-balance text-[2.65rem] font-semibold leading-[1.04] sm:text-6xl xl:text-[4.15rem]">
                Your next summit starts with{' '}
                <span className="relative inline-block text-teal-deep">
                  one clear step.
                  <svg
                    className="absolute -bottom-2 left-0 h-3 w-full text-gold"
                    viewBox="0 0 320 12"
                    preserveAspectRatio="none"
                    aria-hidden="true"
                  >
                    <path d="M2 8.5C66 2.5 130 11 198 5.5c44-3.6 82-2 120 1.5" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="square" />
                  </svg>
                </span>
              </motion.h1>
              <motion.p variants={riseIn} className="mt-7 max-w-xl text-pretty text-lg leading-relaxed text-[#42596c] sm:text-[1.12rem]">
                A guided learning pathway in Mathematics, Physics and Life Sciences. Build the habits that earn marks, prove your readiness with an entrance paper in the subject you choose, and unlock your application — one waypoint at a time.
              </motion.p>

              <motion.div variants={riseIn} className="mt-8 flex flex-col gap-3 sm:flex-row sm:flex-wrap">
                <Link to="/assessments" className="btn btn-primary btn-lg">
                  <span>Start the entrance assessment</span>
                  <span className="btn-chevron" aria-hidden="true">→</span>
                </Link>
                <Link to="/subjects/$slug" params={{ slug: 'mathematics' }} className="btn btn-secondary btn-lg">
                  <span>Explore the subjects</span>
                  <span className="btn-chevron" aria-hidden="true">→</span>
                </Link>
              </motion.div>

              <motion.ul variants={riseIn} className="mt-8 flex flex-col gap-2.5 text-sm text-[#4f6578] sm:flex-row sm:flex-wrap sm:gap-x-6">
                {heroFacts.map((fact) => (
                  <li key={fact} className="flex items-center gap-2">
                    <span className="flex h-4 w-4 flex-none items-center justify-center bg-teal text-white">
                      <Check size={11} strokeWidth={3} aria-hidden="true" />
                    </span>
                    {fact}
                  </li>
                ))}
              </motion.ul>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, x: 24 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ duration: 0.7, ease: EASE_ROUTE, delay: 0.12 }}
            >
              <AscentMap />
            </motion.div>
          </div>
        </div>
      </section>

      <section aria-labelledby="subjects-heading" className="border-y border-line bg-white">
        <div className="mx-auto max-w-[1180px] px-5 py-16 sm:px-8 sm:py-20 lg:px-10">
          <motion.div
            className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between"
            variants={fadeIn}
            initial="hidden"
            whileInView="visible"
            viewport={inViewOnce}
          >
            <div className="max-w-2xl">
              <p className="eyebrow">Three subjects · One clear route</p>
              <h2 id="subjects-heading" className="mt-3 text-balance text-3xl font-semibold sm:text-[2.55rem]">
                Choose the two that open your next chapter.
              </h2>
            </div>
            <p className="max-w-sm text-pretty text-[0.95rem] leading-relaxed text-[#52697c]">
              Every subject follows the same promise: explain the idea, practise it at your grade level, then show what you know.
            </p>
          </motion.div>

          <motion.div
            className="mt-10 grid gap-6 md:grid-cols-3"
            variants={staggerChildren(0.1)}
            initial="hidden"
            whileInView="visible"
            viewport={inViewOnce}
          >
            {SUBJECTS.map((subject) => {
              const accent = SUBJECT_ACCENT[subject.slug]
              return (
                <motion.article
                  key={subject.slug}
                  variants={riseIn}
                  whileHover={{ y: -4 }}
                  transition={{ duration: 0.2, ease: 'easeOut' }}
                  className="group flex flex-col border border-line bg-white"
                >
                  <div className={`h-1.5 w-full ${accent.bar}`} aria-hidden="true" />
                  <div className="flex flex-1 flex-col p-6">
                    <div className="flex items-start justify-between gap-4">
                      <SubjectCodeTile subject={subject.slug} size="lg" />
                      <span className="tag">{subject.code}</span>
                    </div>
                    <h3 className="mt-5 text-2xl font-semibold">{subject.name}</h3>
                    <p className="mt-3 text-[0.95rem] leading-relaxed text-[#52697c]">{subject.blurb}</p>

                    <ul className="mt-5 border-t border-mist pt-4 text-sm text-[#435a6d]">
                      {subject.topics.map((topic) => (
                        <li key={topic} className="flex items-start gap-2.5 py-1.5">
                          <span className={`mt-2 h-1.5 w-1.5 flex-none ${accent.bar}`} aria-hidden="true" />
                          <span>{topic}</span>
                        </li>
                      ))}
                    </ul>

                    <div className="mt-auto flex items-end justify-between gap-4 border-t border-line pt-5">
                      <div>
                        <p className="text-[0.68rem] font-semibold uppercase tracking-[0.14em] text-[#6c8091]">From</p>
                        <p className="font-display text-xl font-semibold text-navy">
                          {formatZar(subject.priceZar)}
                          <span className="ml-1 font-sans text-xs font-normal text-[#6c8091]">per subject</span>
                        </p>
                      </div>
                      <Link
                        to="/subjects/$slug"
                        params={{ slug: subject.slug }}
                        className="group/link inline-flex items-center gap-1.5 border-b-2 border-gold pb-0.5 font-display text-[0.82rem] font-semibold text-navy transition-colors hover:border-teal hover:text-teal-deep"
                        aria-label={`Explore ${subject.name}`}
                      >
                        Explore
                        <ArrowUpRight size={15} className="transition-transform group-hover/link:-translate-y-0.5 group-hover/link:translate-x-0.5" aria-hidden="true" />
                      </Link>
                    </div>
                  </div>
                </motion.article>
              )
            })}
          </motion.div>
        </div>
      </section>

      <section aria-labelledby="journey-heading" className="bg-paper">
        <div className="mx-auto max-w-[1180px] px-5 py-16 sm:px-8 sm:py-20 lg:px-10 lg:py-24">
          <div className="grid gap-10 lg:grid-cols-[0.78fr_1.22fr] lg:gap-14">
            <div>
              <p className="eyebrow">How the climb works</p>
              <h2 id="journey-heading" className="mt-3 text-balance text-3xl font-semibold sm:text-[2.55rem]">
                A route with no guesswork.
              </h2>
              <p className="mt-5 max-w-md text-pretty leading-relaxed text-[#52697c]">
                You always know where you are, what comes next, and what it takes to move forward. No hidden steps, no vague timelines.
              </p>

              <div className="panel mt-8 border-l-4 border-l-gold p-5">
                <div className="flex items-center gap-2.5">
                  <Clock size={18} className="text-teal-deep" aria-hidden="true" />
                  <p className="font-display text-sm font-semibold text-navy">If you need another attempt</p>
                </div>
                <ul className="mt-3 space-y-2 text-sm leading-relaxed text-[#4b6275]">
                  <li><strong className="font-semibold text-navy">50–64%</strong> — rewrite opens 24 hours after your submission.</li>
                  <li><strong className="font-semibold text-navy">Below 50%</strong> — rewrite opens 31 days after your submission.</li>
                  <li><strong className="font-semibold text-navy">Maximum three attempts</strong> per paper. Unsubmitted expired papers count as 0.</li>
                </ul>
              </div>
            </div>

            <motion.ol
              className="grid gap-5 md:grid-cols-3"
              variants={staggerChildren(0.1)}
              initial="hidden"
              whileInView="visible"
              viewport={inViewOnce}
            >
              {journeySteps.map((step, index) => (
                <motion.li
                  key={step.label}
                  variants={riseIn}
                  className={`flex flex-col border border-line border-t-4 bg-white p-6 ${step.accent} ${
                    index === 1 ? 'md:mt-10' : index === 2 ? 'md:mt-20' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-3">
                    <span className="eyebrow">{step.label}</span>
                    <span className="font-display text-4xl font-semibold leading-none text-mist" aria-hidden="true">
                      0{index + 1}
                    </span>
                  </div>
                  <h3 className="mt-6 text-xl font-semibold">{step.title}</h3>
                  <p className="mt-3 flex-1 text-[0.93rem] leading-relaxed text-[#52697c]">{step.body}</p>
                  <p className="mt-5 border-t border-mist pt-4 text-[0.78rem] font-medium leading-relaxed text-navy">{step.note}</p>
                </motion.li>
              ))}
            </motion.ol>
          </div>
        </div>
      </section>

      <section aria-labelledby="pricing-heading" className="bg-paper pb-16 sm:pb-20 lg:pb-24">
        <div className="mx-auto max-w-[1180px] px-5 sm:px-8 lg:px-10">
          <motion.div
            className="panel-dark relative overflow-hidden"
            variants={fadeIn}
            initial="hidden"
            whileInView="visible"
            viewport={inViewOnce}
          >
            <div className="grid gap-10 p-7 sm:p-10 lg:grid-cols-[0.95fr_1.05fr] lg:items-center lg:gap-14 lg:p-12">
              <div>
                <p className="eyebrow eyebrow-gold">Programme fees</p>
                <h2 id="pricing-heading" className="mt-3 text-balance text-3xl font-semibold text-white sm:text-[2.4rem]">
                  Simple fees. Clear value.
                </h2>
                <p className="mt-5 max-w-md text-pretty leading-relaxed text-white/68">
                  Pay per subject, or choose a pair and save. Your exact amount is recalculated securely when you reach payment — no surprises at the last step.
                </p>
                <ul className="mt-7 space-y-3 text-sm text-white/78">
                  <li className="flex items-start gap-3">
                    <span className="mt-2 h-1.5 w-1.5 flex-none bg-gold" aria-hidden="true" />
                    Full access to grade-specific lessons, notes and topic quizzes
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-2 h-1.5 w-1.5 flex-none bg-gold" aria-hidden="true" />
                    Two entrance papers and instant results
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="mt-2 h-1.5 w-1.5 flex-none bg-gold" aria-hidden="true" />
                    A guided registration and application tracker
                  </li>
                </ul>
                <div className="mt-8 flex items-center gap-2.5 text-xs font-medium uppercase tracking-[0.14em] text-white/42">
                  <FourPointStar size={16} className="text-gold" />
                  Sona, your study coach, is included
                </div>
              </div>

              <div className="bg-white p-6 text-navy sm:p-7">
                <div className="flex items-center justify-between border-b-2 border-dashed border-line pb-4">
                  <p className="font-display text-sm font-semibold uppercase tracking-[0.12em]">Fee summary</p>
                  <Sparkles size={18} className="text-teal-deep" aria-hidden="true" />
                </div>
                <dl className="divide-y divide-mist">
                  <div className="flex items-baseline justify-between gap-4 py-4">
                    <dt>
                      <span className="block font-display text-[0.95rem] font-semibold">Single subject</span>
                      <span className="text-xs text-[#63798b]">Mathematics R370 · Physics R360 · Life Sciences R340</span>
                    </dt>
                    <dd className="whitespace-nowrap font-display text-xl font-semibold">from R340</dd>
                  </div>
                  <div className="flex items-baseline justify-between gap-4 py-4">
                    <dt>
                      <span className="block font-display text-[0.95rem] font-semibold">Pair of subjects</span>
                      <span className="text-xs text-[#63798b]">Maths + Physics R680 · Maths + Life Sciences R680 · Physics + Life Sciences R640</span>
                    </dt>
                    <dd className="whitespace-nowrap font-display text-xl font-semibold text-teal-deep">from R640</dd>
                  </div>
                </dl>
                <div className="mt-2 flex items-start gap-3 bg-[#eef4f7] p-4 text-[0.82rem] leading-relaxed text-[#40586c]">
                  <FileText size={17} className="mt-0.5 flex-none text-teal-deep" aria-hidden="true" />
                  <p>An application is only reviewed once its payment has been verified. Status updates are recorded and emailed.</p>
                </div>
                <Link to="/account/register" className="btn btn-primary btn-block mt-5">
                  <span>Create your account</span>
                  <span className="btn-chevron" aria-hidden="true">→</span>
                </Link>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      <section className="bg-white">
        <div className="mx-auto max-w-[1180px] px-5 py-16 sm:px-8 sm:py-20 lg:px-10">
          <motion.div
            className="grid items-center gap-8 lg:grid-cols-[1fr_auto]"
            variants={fadeIn}
            initial="hidden"
            whileInView="visible"
            viewport={inViewOnce}
          >
            <div className="max-w-2xl">
              <p className="eyebrow flex items-center gap-2">
                <FourPointStar size={13} className="text-gold" />
                Your next waypoint
              </p>
              <h2 className="mt-3 text-balance text-3xl font-semibold sm:text-[2.6rem]">
                Ready to plot your route?
              </h2>
              <p className="mt-4 text-pretty text-[1.05rem] leading-relaxed text-[#52697c]">
                Create your account, choose one subject or a pair, and sit your first entrance paper when you are ready. The route starts wherever you are.
              </p>
            </div>
            <div className="flex flex-col gap-3 sm:flex-row lg:flex-col xl:flex-row">
              <Link to="/account/register" className="btn btn-primary btn-lg">
                <span>Begin your application</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
              <Link to="/help/faq" className="btn btn-secondary btn-lg">
                <span>Read the FAQs</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            </div>
          </motion.div>
        </div>
      </section>
    </>
  )
}
