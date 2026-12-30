import { FourPointStar } from '@/components/brand/MpLogo'
import { Check } from 'lucide-react'

const steps = [
  {
    number: '01',
    label: 'Choose your subject',
    detail: 'Study one subject on its own, or add a second for the pair. Your choice locks when the first paper starts.',
  },
  {
    number: '02',
    label: 'Pass your paper',
    detail: '10 questions · 20 minutes each · 13/20 (65%) to pass. Results are immediate.',
  },
  {
    number: '03',
    label: 'Unlock registration',
    detail: 'Complete your application, upload documents and pay from R340 for one subject.',
  },
]

export function AscentMap() {
  return (
    <div className="relative">
      <div className="panel-dark relative hidden h-[528px] overflow-hidden sm:block">
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.17]"
          style={{
            backgroundImage:
              'linear-gradient(rgba(255,255,255,.35) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,.35) 1px, transparent 1px)',
            backgroundSize: '48px 48px',
          }}
          aria-hidden="true"
        />
        <div className="relative z-10 flex items-center justify-between border-b border-white/12 px-6 py-5">
          <div>
            <p className="eyebrow eyebrow-gold">The route · at a glance</p>
            <p className="mt-1 font-display text-sm font-medium text-white/85">From first step to registration</p>
          </div>
          <FourPointStar className="star-pulse text-gold" size={24} />
        </div>

        <svg
          viewBox="0 0 480 460"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[460px] w-full"
          fill="none"
          aria-hidden="true"
          preserveAspectRatio="xMidYMid slice"
        >
          <defs>
            <pattern id="trail-dots" width="14" height="14" patternUnits="userSpaceOnUse">
              <rect x="0" y="0" width="2" height="2" fill="rgba(255,255,255,0.12)" />
            </pattern>
          </defs>
          <rect width="480" height="460" fill="url(#trail-dots)" />
          <path
            d="M40 448 C 76 398 92 356 140 336 C 190 315 164 256 224 238 C 288 219 288 150 350 104 C 386 78 408 64 432 50"
            stroke="rgba(255,255,255,0.16)"
            strokeWidth="2"
            strokeDasharray="4 8"
          />
          <path
            d="M40 448 C 76 398 92 356 140 336 C 190 315 164 256 224 238 C 288 219 288 150 350 104 C 386 78 408 64 432 50"
            stroke="#e0b04f"
            strokeWidth="2.6"
            strokeLinecap="square"
            className="trail-path"
            style={{ ['--path-length' as string]: '640px' }}
          />
          <rect x="34" y="442" width="12" height="12" fill="#1f8a8a" stroke="#fff" strokeWidth="1.5" />
          <rect x="141" y="330" width="11" height="11" fill="#0d2340" stroke="#e0b04f" strokeWidth="2" />
          <rect x="219" y="232" width="11" height="11" fill="#0d2340" stroke="#e0b04f" strokeWidth="2" />
          <rect x="345" y="99" width="11" height="11" fill="#0d2340" stroke="#e0b04f" strokeWidth="2" />
          <circle cx="432" cy="50" r="5" fill="#e0b04f" />
          <circle cx="432" cy="50" r="5" fill="none" stroke="#e0b04f" strokeWidth="1.5" className="trail-pulse" />
        </svg>

        <Waypoint className="bottom-[6%] left-[5%] w-[228px]" step={steps[0]!} tone="teal" />
        <Waypoint className="left-[28%] top-[42%] w-[230px]" step={steps[1]!} tone="gold" />
        <Waypoint className="right-[4%] top-[17%] w-[236px]" step={steps[2]!} tone="white" />

      </div>

      <div className="sm:hidden">
        <div className="panel border-t-4 border-t-gold">
          <div className="flex items-center justify-between border-b border-line px-5 py-4">
            <p className="eyebrow">The route · at a glance</p>
            <FourPointStar size={20} className="text-gold" />
          </div>
          <ol className="divide-y divide-mist">
            {steps.map((step) => (
              <li key={step.number} className="flex gap-4 px-5 py-5">
                <span className="flex h-8 w-8 flex-none items-center justify-center bg-navy font-display text-xs font-semibold text-gold">
                  {step.number}
                </span>
                <div>
                  <p className="font-display text-[0.95rem] font-semibold text-navy">{step.label}</p>
                  <p className="mt-1 text-sm leading-relaxed text-[#52697c]">{step.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </div>
  )
}

function Waypoint({
  step,
  className,
  tone,
}: {
  step: (typeof steps)[number]
  className?: string
  tone: 'teal' | 'gold' | 'white'
}) {
  const marker =
    tone === 'teal' ? 'bg-teal text-white' : tone === 'gold' ? 'bg-gold text-navy' : 'bg-white text-navy'
  return (
    <div className={`absolute z-10 border border-white/18 bg-navy-deep/92 p-4 shadow-[0_18px_36px_-22px_rgba(0,0,0,0.9)] backdrop-blur-sm ${className ?? ''}`}>
      <div className="flex items-start gap-3">
        <span className={`flex h-7 w-7 flex-none items-center justify-center font-display text-[11px] font-bold ${marker}`}>
          {tone === 'white' ? <Check size={14} strokeWidth={2.8} aria-hidden="true" /> : step.number}
        </span>
        <div className="min-w-0">
          <p className="font-display text-[0.82rem] font-semibold leading-snug text-white">{step.label}</p>
          <p className="mt-1.5 text-[0.74rem] leading-relaxed text-white/62">{step.detail}</p>
        </div>
      </div>
    </div>
  )
}
