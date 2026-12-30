import { Link, createFileRoute } from '@tanstack/react-router'
import { ChevronDown, Mail, MessageCircle } from 'lucide-react'
import { PageHeader, PageShell } from '@/components/ui/PageHeader'
import { BRAND } from '@/lib/constants'

export const Route = createFileRoute('/help/faq')({
  head: () => ({
    meta: [
      { title: 'Help & Support | MP Academy' },
      { name: 'description', content: 'Answers about entrance papers, retakes, topic quizzes, registration, documents, fees and payments at MP Academy.' },
    ],
  }),
  component: FaqPage,
})

const FAQS: Array<{ q: string; a: string[] }> = [
  {
    q: 'How does the entrance assessment work?',
    a: [
      'Choose one subject to study on its own, or a pair, from Mathematics, Physics and Life Sciences. Each subject has one entrance paper with 10 multiple-choice questions, worth 2 marks each (20 marks in total). You have 20 minutes per paper, and the timer starts as soon as you open it.',
      'A score of 13/20 (65%) passes that paper. You need to pass the entrance paper for the subject you want to study to unlock registration — if you chose a pair, you need to pass both. Your subject choice locks when you open your first paper and stays locked for all entrance attempts.',
      'Every paper is drawn only from your own grade’s question bank. Questions are selected at random and answer options are shuffled for each attempt. Entrance papers never reveal correct answers, selected answers or explanations — only your score and pass status.',
    ],
  },
  {
    q: 'What happens if I do not pass an entrance paper?',
    a: [
      'You can rewrite the paper after a waiting period. If you scored 50–64% (10–12 out of 20), your rewrite opens 24 hours after you submitted. If you scored below 50%, or your paper expired without being submitted, your rewrite opens 31 days after the submission or expiry time.',
      'You get a maximum of three attempts per paper. A passed paper is locked in and does not need to be rewritten. If only one of your two chosen papers is passed, you only need to rewrite the other one.',
      'An unsubmitted paper that runs out of time counts as 0 out of 20. The countdown continues even if you close the page, so submit before the timer reaches zero.',
    ],
  },
  {
    q: 'How do topic quizzes differ from entrance papers?',
    a: [
      'Topic quizzes are for learning. Each quiz has 10 questions, is worth 20 marks and takes 20 minutes, drawn only from your grade and the topic you choose.',
      'After you submit a quiz, you see your score and a worked review of every question: the option you chose, the correct option and the explanation. Entrance papers deliberately do not offer this review.',
      'The same retake rules apply to each topic quiz: 24 hours after 50–64%, 31 days below 50% (or after expiry), and a maximum of three attempts. Passing a quiz at 65% or more marks the topic as mastered.',
    ],
  },
  {
    q: 'When can I register, and what does registration involve?',
    a: [
      'Registration unlocks once you pass an entrance paper for a subject you chose. It is a six-step application: personal details, contact details, parent or guardian details, school and academic record, programme choice, and supporting documents plus your declaration.',
      'In the programme step you choose the subject you want to study on its own, or both subjects you passed. Your fee depends on that choice and is always recalculated on the server before payment.',
      'You can save a draft and continue later. Once you submit, your application becomes read-only. Contact admissions if you notice a mistake after submitting.',
    ],
  },
  {
    q: 'Which documents must I upload?',
    a: [
      'You need one document of each kind: proof of identity (SA ID card/smart ID or passport photo page), your latest school results, and a signed parent or guardian consent form. A signed letter is acceptable for the consent form.',
      'Files must be PDF, JPG or PNG and no larger than 5 MB each. The file content is checked against its type when uploaded.',
      'Uploads are encrypted at rest and stored privately. Only you and authorised admissions staff can open them. Documents attached to a submitted application cannot be removed by the applicant.',
    ],
  },
  {
    q: 'How is my programme fee calculated?',
    a: [
      'Single subjects cost R370 for Mathematics, R360 for Physics and R340 for Life Sciences. Pairs cost R680 for Mathematics + Physics, R680 for Mathematics + Life Sciences and R640 for Physics + Life Sciences.',
      'Your exact fee is calculated again on the server from the subjects on your submitted application before a payment is created. The browser never supplies the amount.',
      'The fee is a once-off programme fee in South African rand (ZAR). There are no hidden charges added at checkout.',
    ],
  },
  {
    q: 'When is a payment marked as paid?',
    a: [
      'Only after a signed notification from the payment provider has been verified. Our server checks the webhook signature and timestamp, confirms the provider and checkout session match the payment record, and checks that the amount in cents and the currency (ZAR) exactly match the server-stored payment.',
      'Returning from a checkout page does not mark a payment as paid. Pending payments wait for the verified notification, and duplicate notifications are handled idempotently. Staff cannot mark a payment as paid by hand.',
      'In this local preview, real payment keys are not connected. A clearly labelled development simulator signs a local test notification with the development webhook secret so the verified fulfilment path can still be tested. The simulator is disabled in production and no real money moves.',
    ],
  },
  {
    q: 'How will I know when my application status changes?',
    a: [
      'Every status appears on your Application Status page with a dated history. An administrator can move a paid application from Submitted to Under review, then to Accepted or Declined. Newly submitted applications must be reviewed before they can be accepted.',
      'When email delivery is configured, each status change is also emailed to the address on your account. Email delivery is not connected in this local preview, so check the tracker for the latest status.',
      'Accepted and Declined are final decisions and cannot be changed.',
    ],
  },
  {
    q: 'What is Sona, and can I use it during an assessment?',
    a: [
      'Sona is your study coach for Mathematics, Physics and Life Sciences. You can ask it to explain a concept, suggest a method or walk through a tricky step. It is available as a floating panel from your dashboard and lesson pages.',
      'Sona is paused automatically while you have an assessment in progress, both in the interface and on the server. It will not help you answer a live paper.',
      'Sona gives study guidance, not official marking. When AI tutoring is configured, questions are sent to an AI model through OpenRouter to generate a reply. If the AI service is unavailable or slow, Sona falls back to built-in study routines and says so in the panel. Requests are rate limited to 10 per five minutes per account.',
    ],
  },
  {
    q: 'How is my personal information protected?',
    a: [
      'Passwords are hashed with Argon2id and never stored in readable form. Sessions use an opaque, HttpOnly cookie, and only a hash of the session token is stored in the database.',
      'Your ID or passport number and your uploaded documents are encrypted at rest with AES-256-GCM. Documents are never served from a public folder; every download is authorised on the server for the owner or an admin.',
      'Read the Privacy Notice for the full detail on what we collect, why, how long we keep it and how to exercise your rights.',
    ],
  },
]

function FaqPage() {
  return (
    <PageShell>
      <PageHeader
        eyebrow="Help & Support"
        title="Questions, answered clearly."
        description="Everything you need to know about entrance papers, retakes, quizzes, registration, fees and your data. If something is still unclear, our admissions team is one message away."
      />

      <div className="mt-9 grid gap-8 lg:grid-cols-[minmax(0,1fr)_290px]">
        <div className="space-y-3">
          {FAQS.map((item, index) => (
            <details key={item.q} className="group panel overflow-hidden" open={index === 0}>
              <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 font-display text-[0.98rem] font-semibold text-navy transition-colors hover:bg-[#f4f9f9] sm:px-6 [&::-webkit-details-marker]:hidden">
                <span className="flex items-start gap-3.5">
                  <span className="mt-0.5 flex h-6 w-6 flex-none items-center justify-center bg-navy font-display text-[0.65rem] font-semibold text-gold">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  {item.q}
                </span>
                <ChevronDown size={17} className="flex-none text-teal-deep transition-transform group-open:rotate-180" aria-hidden="true" />
              </summary>
              <div className="border-t border-mist px-5 py-5 text-[0.94rem] leading-relaxed text-[#4b6275] sm:px-6">
                <div className="space-y-3 pl-0 sm:pl-9">
                  {item.a.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                </div>
              </div>
            </details>
          ))}
        </div>

        <aside className="space-y-5 lg:sticky lg:top-8 lg:self-start">
          <div className="panel-dark p-5">
            <p className="eyebrow eyebrow-gold flex items-center gap-2"><MessageCircle size={13} aria-hidden="true" /> Still need a hand?</p>
            <h2 className="mt-2 text-xl font-semibold text-white">Talk to admissions.</h2>
            <p className="mt-2.5 text-sm leading-relaxed text-white/65">
              Include your full name, the email address on your account and, if you have one, your application reference.
            </p>
            <Link to="/help/contact" className="btn btn-on-dark btn-block mt-4">
              <span>Contact us</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
            <a href={`mailto:${BRAND.email}`} className="mt-3 flex items-center gap-2 text-xs text-white/50 hover:text-gold">
              <Mail size={13} aria-hidden="true" />
              {BRAND.email}
            </a>
          </div>

          <div className="panel p-5">
            <p className="eyebrow">Useful links</p>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li><Link to="/assessments" className="font-medium text-teal-deep hover:text-navy">Assessment hub →</Link></li>
              <li><Link to="/account/registration" className="font-medium text-teal-deep hover:text-navy">Registration →</Link></li>
              <li><Link to="/account/application" className="font-medium text-teal-deep hover:text-navy">Application status →</Link></li>
              <li><Link to="/account/payments" className="font-medium text-teal-deep hover:text-navy">Payments →</Link></li>
              <li><Link to="/help/privacy" className="font-medium text-teal-deep hover:text-navy">Privacy Notice →</Link></li>
              <li><Link to="/help/terms" className="font-medium text-teal-deep hover:text-navy">Terms of Use →</Link></li>
            </ul>
          </div>
        </aside>
      </div>
    </PageShell>
  )
}
