import type { ReactNode } from 'react'
import { FourPointStar } from '@/components/brand/MpLogo'

export function AuthLayout({
  eyebrow,
  title,
  description,
  children,
  asideEyebrow = 'Why MP Academy',
  asideTitle,
  asideText,
  asidePoints,
}: {
  eyebrow: string
  title: string
  description?: ReactNode
  children: ReactNode
  asideEyebrow?: string
  asideTitle: string
  asideText: string
  asidePoints: string[]
}) {
  return (
    <div className="mx-auto max-w-[1180px] px-5 py-10 sm:px-8 sm:py-12 lg:px-10 lg:py-16">
      <div className="grid overflow-hidden border border-line bg-white lg:grid-cols-[1.04fr_0.96fr]">
        <section className="p-6 sm:p-9 lg:p-11">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="mt-3 text-balance text-[2rem] font-semibold leading-[1.1] sm:text-[2.4rem]">{title}</h1>
          {description && <div className="mt-4 text-pretty text-[0.98rem] leading-relaxed text-[#52697c]">{description}</div>}
          <div className="mt-8">{children}</div>
        </section>

        <aside className="panel-dark relative overflow-hidden p-6 sm:p-9 lg:p-11">
          <div
            className="pointer-events-none absolute inset-0 opacity-[0.13]"
            style={{
              backgroundImage:
                'linear-gradient(rgba(255,255,255,.4) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.4) 1px, transparent 1px)',
              backgroundSize: '42px 42px',
            }}
            aria-hidden="true"
          />
          <div className="relative z-10 flex h-full flex-col">
            <div className="flex items-center justify-between">
              <p className="eyebrow eyebrow-gold">{asideEyebrow}</p>
              <FourPointStar size={22} className="star-pulse text-gold" />
            </div>
            <h2 className="mt-4 max-w-sm text-balance text-[1.85rem] font-semibold leading-tight text-white">{asideTitle}</h2>
            <p className="mt-4 max-w-md text-pretty text-[0.95rem] leading-relaxed text-white/65">{asideText}</p>

            <ul className="mt-8 space-y-4 border-t border-white/12 pt-6">
              {asidePoints.map((point, index) => (
                <li key={point} className="flex items-start gap-3.5 text-[0.9rem] leading-relaxed text-white/82">
                  <span className="flex h-6 w-6 flex-none items-center justify-center border border-white/25 bg-white/5 font-display text-[10px] font-semibold text-gold">
                    {String(index + 1).padStart(2, '0')}
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            <div className="mt-auto pt-10">
              <svg viewBox="0 0 340 60" className="h-12 w-full" fill="none" aria-hidden="true">
                <path d="M4 44C46 44 48 12 92 12s46 30 88 30 44-26 90-26c28 0 44 10 64 22" stroke="rgba(255,255,255,0.18)" strokeWidth="2" strokeDasharray="4 7" />
                <rect x="88" y="8" width="8" height="8" fill="#e0b04f" />
                <rect x="176" y="38" width="8" height="8" fill="#1f8a8a" />
                <rect x="330" y="34" width="7" height="7" fill="#f3f6f8" />
              </svg>
              <p className="text-[0.68rem] font-semibold uppercase tracking-[0.16em] text-white/38">
                Maths · Physics · Life Sciences
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}
