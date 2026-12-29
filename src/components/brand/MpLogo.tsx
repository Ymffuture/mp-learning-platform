import { cn } from '@/lib/utils'

const COLOR_MARK = '/brand/meritpath-mark.png'
const MONO_MARK = '/brand/meritpath-mono.png'
const MARK_RATIO = 568 / 376

export function MpMark({
  height = 44,
  onDark = false,
  className,
}: {
  height?: number
  onDark?: boolean
  className?: string
}) {
  return (
    <img
      src={onDark ? MONO_MARK : COLOR_MARK}
      alt=""
      aria-hidden="true"
      width={Math.round(height * MARK_RATIO)}
      height={height}
      draggable={false}
      className={cn('flex-none select-none object-contain', onDark && 'brightness-0 invert', className)}
    />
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
      <MpMark height={compact ? 32 : 40} onDark={dark} />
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
