import { Link } from '@tanstack/react-router'
import { Gamepad2, Mail, MapPin, MessageCircle, Music2, Phone } from 'lucide-react'
import { Wordmark } from '@/components/brand/MpLogo'
import { BRAND } from '@/lib/constants'

const SOCIAL_ICONS = {
  tiktok: Music2,
  whatsapp: MessageCircle,
  discord: Gamepad2,
} as const

export function SiteFooter() {
  return (
    <footer className="border-t border-line bg-white">
      <div className="mx-auto flex max-w-6xl flex-col gap-8 px-5 py-10 sm:px-8 lg:px-10">
        <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div className="max-w-sm">
            <Wordmark compact />
            <p className="mt-4 text-sm leading-relaxed text-[#52697c]">
              A guided pathway for Grade 10–12 learners in Mathematics, Physics and Life Sciences. Learn with purpose, prove your readiness, and take the next step.
            </p>
            <div className="mt-5 space-y-2 text-sm">
              <a href={`mailto:${BRAND.email}`} className="flex items-center gap-2 text-[#3f566a] hover:text-teal-deep">
                <Mail size={15} className="flex-none text-teal-deep" aria-hidden="true" />
                {BRAND.email}
              </a>
              <a href={BRAND.phoneHref} className="flex items-center gap-2 text-[#3f566a] hover:text-teal-deep">
                <Phone size={15} className="flex-none text-teal-deep" aria-hidden="true" />
                {BRAND.phone}
              </a>
              <p className="flex items-center gap-2 text-[#3f566a]">
                <MapPin size={15} className="flex-none text-teal-deep" aria-hidden="true" />
                {BRAND.address}
              </p>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {(['tiktok', 'whatsapp', 'discord'] as const).map((key) => {
                const Icon = SOCIAL_ICONS[key]
                return (
                  <a
                    key={key}
                    href={BRAND.socials[key]}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`MP Academy on ${key === 'tiktok' ? 'TikTok' : key === 'whatsapp' ? 'WhatsApp' : 'Discord'}`}
                    className="inline-flex items-center gap-1.5 border border-line bg-white px-2.5 py-1.5 text-xs font-semibold capitalize text-navy transition-colors hover:border-teal hover:bg-teal hover:text-white"
                  >
                    <Icon size={14} aria-hidden="true" />
                    {key === 'tiktok' ? 'TikTok' : key === 'whatsapp' ? 'WhatsApp' : 'Discord'}
                  </a>
                )
              })}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-x-10 gap-y-2 text-sm sm:grid-cols-4">
            <div className="flex flex-col gap-2">
              <p className="eyebrow">Learn</p>
              <Link to="/subjects/$slug" params={{ slug: 'mathematics' }} className="text-[#3f566a] hover:text-teal-deep">Mathematics</Link>
              <Link to="/subjects/$slug" params={{ slug: 'physics' }} className="text-[#3f566a] hover:text-teal-deep">Physics</Link>
              <Link to="/subjects/$slug" params={{ slug: 'life-sciences' }} className="text-[#3f566a] hover:text-teal-deep">Life Sciences</Link>
            </div>
            <div className="flex flex-col gap-2">
              <p className="eyebrow">Apply</p>
              <Link to="/assessments" className="text-[#3f566a] hover:text-teal-deep">Assessments</Link>
              <Link to="/account/registration" className="text-[#3f566a] hover:text-teal-deep">Registration</Link>
              <Link to="/account/payments" className="text-[#3f566a] hover:text-teal-deep">Payments</Link>
            </div>
            <div className="flex flex-col gap-2">
              <p className="eyebrow">Support</p>
              <Link to="/help/faq" className="text-[#3f566a] hover:text-teal-deep">Help centre</Link>
              <Link to="/help/contact" className="text-[#3f566a] hover:text-teal-deep">Contact us</Link>
              <Link to="/help/privacy" className="text-[#3f566a] hover:text-teal-deep">Privacy</Link>
              <Link to="/help/terms" className="text-[#3f566a] hover:text-teal-deep">Terms</Link>
            </div>
            <div className="flex flex-col gap-2">
              <p className="eyebrow">Follow</p>
              <a href={BRAND.socials.tiktok} target="_blank" rel="noopener noreferrer" className="text-[#3f566a] hover:text-teal-deep">TikTok</a>
              <a href={BRAND.socials.whatsapp} target="_blank" rel="noopener noreferrer" className="text-[#3f566a] hover:text-teal-deep">WhatsApp</a>
              <a href={BRAND.socials.discord} target="_blank" rel="noopener noreferrer" className="text-[#3f566a] hover:text-teal-deep">Discord</a>
            </div>
          </div>
        </div>
        <div className="flex flex-col gap-2 border-t border-mist pt-6 text-xs leading-relaxed text-[#62788a] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} MP Academy. Independent learning pathway; not affiliated with the Department of Basic Education.</p>
          <p>{BRAND.email} · {BRAND.phone} · {BRAND.address}</p>
        </div>
      </div>
    </footer>
  )
}
