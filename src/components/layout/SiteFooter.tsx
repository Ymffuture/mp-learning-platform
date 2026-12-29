import { Link } from '@tanstack/react-router'
import { Wordmark } from '@/components/brand/MpLogo'
import { BRAND } from '@/lib/constants'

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
          </div>
          <div className="grid grid-cols-2 gap-x-10 gap-y-2 text-sm sm:grid-cols-3">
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
          </div>
        </div>
        <div className="flex flex-col gap-2 border-t border-mist pt-6 text-xs leading-relaxed text-[#62788a] sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} MP Academy. Independent learning pathway; not affiliated with the Department of Basic Education.</p>
          <p>{BRAND.email} · {BRAND.address}</p>
        </div>
      </div>
    </footer>
  )
}
