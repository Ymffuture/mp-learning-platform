import { useEffect, useState } from 'react'
import { MpMark } from '@/components/brand/MpLogo'
import { cn } from '@/lib/utils'

export function LogoLoader() {
  const [hidden, setHidden] = useState(false)
  const [leaving, setLeaving] = useState(false)

  useEffect(() => {
    let seen = false
    try {
      seen = sessionStorage.getItem('mp_route_intro') === '1'
    } catch {
      seen = false
    }
    if (seen) {
      setHidden(true)
      return
    }
    const leaveTimer = window.setTimeout(() => setLeaving(true), 200)
    const hideTimer = window.setTimeout(() => {
      setHidden(true)
      try {
        sessionStorage.setItem('mp_route_intro', '1')
      } catch {
        // Session storage can be unavailable in privacy modes; the intro simply plays again.
      }
    }, 520)
    return () => {
      window.clearTimeout(leaveTimer)
      window.clearTimeout(hideTimer)
    }
  }, [])

  if (hidden) return null

  return (
    <div className={cn('logo-loader', leaving && 'logo-loader--leaving')} role="status" aria-live="polite" aria-label="Loading MP Academy">
      <div className="flex items-center gap-4">
        <MpMark height={58} onDark />
        <div>
          <p className="font-display text-xl font-semibold uppercase tracking-[0.14em] text-white">Meritpath Academy</p>
          <p className="mt-1 text-[0.62rem] font-semibold uppercase tracking-[0.2em] text-white/50">Find your route</p>
        </div>
      </div>
      <svg width="220" height="34" viewBox="0 0 220 34" fill="none" aria-hidden="true">
        <path d="M4 26C34 26 38 6 68 6s34 20 64 20 38-20 68-20c8 0 12 2 16 6" stroke="rgba(255,255,255,0.16)" strokeWidth="2" strokeDasharray="3 7" />
        <path
          d="M4 26C34 26 38 6 68 6s34 20 64 20 38-20 68-20c8 0 12 2 16 6"
          stroke="#e0b04f"
          strokeWidth="2.4"
          strokeLinecap="square"
          className="trail-path"
          style={{ ['--path-length' as string]: '260px' }}
        />
        <rect x="64" y="2" width="8" height="8" fill="#1f8a8a" />
        <rect x="129" y="22" width="7" height="7" fill="#e0b04f" />
        <rect x="212" y="8" width="7" height="7" fill="#f3f6f8" />
      </svg>
      <span className="sr-only animate-pulse">Loading your learning path…</span>
    </div>
  )
}
