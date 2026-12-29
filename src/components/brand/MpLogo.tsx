import { cn } from '@/lib/utils'

export function MpMark({ size = 44, className }: { size?: number; className?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 56 56"
      role="img"
      aria-label="MP Academy monogram"
      className={cn('flex-none', className)}
    >
      <rect x="1" y="1" width="54" height="54" fill="#132c4d" stroke="#e0b04f" strokeWidth="1.5" />
      <path d="M8 42V17l8.5 12L25 17v25" fill="none" stroke="#f3f6f8" strokeWidth="4.6" strokeLinejoin="miter" />
      <path d="M31.5 42V16.5h6.8c6.9 0 9.8 4.6 9.8 9.5 0 5.7-3.6 9.6-10.1 9.6h-6.5" fill="none" stroke="#e0b04f" strokeWidth="4.6" strokeLinejoin="miter" />
    </svg>
  )
}

export function Wordmark({
  dark = false,
  compact = false,
  className,
}: {
  dark?: boolean
  compact?: boolean
  className?: string
}) {
  return (
    <div className={cn('flex items-center gap-3', className)}>
      <MpMark size={compact ? 38 : 46} />
      <div className="min-w-0">
        <p
          className={cn(
            'font-display font-semibold uppercase leading-none tracking-[0.12em]',
            compact ? 'text-[0.95rem]' : 'text-[1.08rem]',
            dark ? 'text-white' : 'text-navy',
          )}
        >
          MP <span className={dark ? 'text-gold' : 'text-teal-deep'}>Academy</span>
        </p>
        {!compact && (
          <p
            className={cn(
              'mt-1.5 whitespace-nowrap text-[0.55rem] font-semibold uppercase leading-none tracking-[0.08em]',
              dark ? 'text-white/55' : 'text-[#64798b]',
            )}
          >
            Maths · Physics · Life Sciences
          </p>
        )}
      </div>
    </div>
  )
}

export function FourPointStar({ className, size = 16 }: { className?: string; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" className={cn('flex-none', className)}>
      <path d="M12 0c.6 6.7 4.7 10.8 12 12-7.3 1.2-11.4 5.3-12 12-.6-6.7-4.7-10.8-12-12C7.3 10.8 11.4 6.7 12 0Z" fill="currentColor" />
    </svg>
  )
}
