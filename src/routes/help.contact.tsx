import { Link, createFileRoute } from '@tanstack/react-router'
import { Clock3, FileText, Gamepad2, Mail, MapPin, MessageCircle, Music2, Phone } from 'lucide-react'
import { PageHeader, PageShell } from '@/components/ui/PageHeader'
import { BRAND, SOCIAL_LINKS } from '@/lib/constants'

const SOCIAL_ICONS = {
  tiktok: Music2,
  whatsapp: MessageCircle,
  discord: Gamepad2,
} as const

export const Route = createFileRoute('/help/contact')({
  head: () => ({
    meta: [
      { title: 'Contact us | MP Academy' },
      { name: 'description', content: 'Contact the MP Academy admissions team about your application, payments, assessments or account.' },
    ],
  }),
  component: ContactPage,
})

function ContactPage() {
  const mailto = `mailto:${BRAND.email}?subject=${encodeURIComponent('MP Academy admissions enquiry')}`
  return (
    <PageShell>
      <PageHeader
        eyebrow="Help & Support · Contact"
        title="Talk to a person."
        description="Our admissions team can help with your account, entrance papers, registration, documents, payments or an application decision. Email is the fastest way to reach us."
      />

      <div className="mt-9 grid gap-6 lg:grid-cols-[1fr_0.75fr]">
        <div className="space-y-6">
          <section className="panel border-t-4 border-t-gold p-6 sm:p-8">
            <p className="eyebrow">Admissions</p>
            <h2 className="mt-2 text-2xl font-semibold">Send us an email.</h2>
            <p className="mt-3 max-w-xl text-[0.95rem] leading-relaxed text-[#52697c]">
              Include the email address on your MP Academy account and, if you have one, your application reference (it starts with MPA-). That helps us find your record without asking for your ID number by email.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <a href={mailto} className="btn btn-primary btn-lg">
                <span className="flex items-center gap-2"><Mail size={17} aria-hidden="true" /> {BRAND.email}</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </a>
              <a href={BRAND.phoneHref} className="btn btn-secondary btn-lg">
                <span className="flex items-center gap-2"><Phone size={17} aria-hidden="true" /> {BRAND.phone}</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </a>
              <a href={BRAND.whatsapp} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-lg">
                <span className="flex items-center gap-2"><MessageCircle size={17} aria-hidden="true" /> WhatsApp us</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </a>
              <Link to="/help/faq" className="btn btn-secondary btn-lg">
                <span className="flex items-center gap-2"><FileText size={17} aria-hidden="true" /> Read the FAQs first</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            </div>

            <div className="mt-8 grid gap-4 border-t border-line pt-6 sm:grid-cols-3">
              <div className="flex items-start gap-3">
                <Clock3 size={18} className="mt-0.5 flex-none text-teal-deep" aria-hidden="true" />
                <div>
                  <p className="font-display text-sm font-semibold text-navy">Response time</p>
                  <p className="mt-1 text-sm leading-relaxed text-[#52697c]">We aim to reply within two working days.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <MapPin size={18} className="mt-0.5 flex-none text-teal-deep" aria-hidden="true" />
                <div>
                  <p className="font-display text-sm font-semibold text-navy">Location</p>
                  <p className="mt-1 text-sm leading-relaxed text-[#52697c]">{BRAND.address}. Call or WhatsApp {BRAND.phone}; visits are by appointment only.</p>
                </div>
              </div>
              <div className="flex items-start gap-3">
                <FileText size={18} className="mt-0.5 flex-none text-teal-deep" aria-hidden="true" />
                <div>
                  <p className="font-display text-sm font-semibold text-navy">Application queries</p>
                  <p className="mt-1 text-sm leading-relaxed text-[#52697c]">Quote your MPA reference so we can trace your application quickly.</p>
                </div>
              </div>
            </div>
          </section>

          <section className="panel p-6 sm:p-8">
            <p className="eyebrow">What to include</p>
            <h2 className="mt-2 text-2xl font-semibold">Help us resolve it in one reply.</h2>
            <ul className="mt-4 space-y-3 text-[0.95rem] leading-relaxed text-[#4b6275]">
              {[
                ['Account or sign-in issue', 'The email address on the account and what you see when you try to sign in. Never email your password.'],
                ['Assessment question', 'The subject, paper type (entrance or topic quiz) and approximate date and time you wrote it.'],
                ['Registration or documents', 'Your application reference and which step or document is causing trouble. Do not attach your ID document to an email.'],
                ['Payment question', 'Your application reference, the amount and the date of payment. Do not send card numbers or banking passwords.'],
                ['Application decision', 'Your application reference and a short description of what you would like us to review.'],
              ].map(([title, text]) => (
                <li key={title} className="flex items-start gap-3">
                  <span className="mt-2 h-1.5 w-1.5 flex-none bg-gold" aria-hidden="true" />
                  <span><strong className="font-semibold text-navy">{title}:</strong> {text}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>

        <aside className="space-y-5">
          <div className="panel-dark p-6">
            <p className="eyebrow eyebrow-gold">Your privacy</p>
            <h2 className="mt-2 text-xl font-semibold text-white">Please do not email sensitive documents.</h2>
            <p className="mt-3 text-sm leading-relaxed text-white/68">
              Upload ID documents, results and consent forms only through the secure registration step. They are encrypted in transit and at rest, and only you and authorised admissions staff can open them.
            </p>
            <Link to="/help/privacy" className="btn btn-on-dark btn-block mt-5">
              <span>Read the Privacy Notice</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
          </div>

          <div className="panel p-6">
            <p className="eyebrow">Follow MP Academy</p>
            <h2 className="mt-2 text-lg font-semibold">Study tips on social media.</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#52697c]">
              Join our community for quick revision clips, timetable reminders and study support.
            </p>
            <ul className="mt-4 space-y-2">
              {SOCIAL_LINKS.map((social) => {
                const Icon = SOCIAL_ICONS[social.key]
                return (
                  <li key={social.key}>
                    <a
                      href={social.href}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-center justify-between gap-3 border border-line bg-white px-3 py-2.5 text-sm transition-colors hover:border-teal hover:bg-[#f4faf9]"
                    >
                      <span className="flex min-w-0 items-center gap-2.5">
                        <Icon size={16} className="flex-none text-teal-deep" aria-hidden="true" />
                        <span className="min-w-0">
                          <span className="block font-display font-semibold text-navy">{social.label}</span>
                          <span className="block truncate text-xs text-[#62788a]">{social.handle}</span>
                        </span>
                      </span>
                      <span className="flex-none text-xs font-semibold text-teal-deep">Open →</span>
                    </a>
                  </li>
                )
              })}
            </ul>
          </div>

          <div className="panel p-6">
            <p className="eyebrow">Before you write</p>
            <ul className="mt-3 space-y-2.5 text-sm">
              <li><Link to="/account/forgot-password" className="font-medium text-teal-deep hover:text-navy">Reset your password →</Link></li>
              <li><Link to="/account/application" className="font-medium text-teal-deep hover:text-navy">Check your application status →</Link></li>
              <li><Link to="/account/payments" className="font-medium text-teal-deep hover:text-navy">Check a payment record →</Link></li>
              <li><Link to="/assessments/results" className="font-medium text-teal-deep hover:text-navy">View your assessment results →</Link></li>
            </ul>
          </div>
        </aside>
      </div>
    </PageShell>
  )
}
