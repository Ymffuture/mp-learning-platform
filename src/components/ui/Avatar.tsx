import { useEffect, useState } from 'react'
import { initialsFor, type AvatarUser } from '@/lib/avatar'
import { cn } from '@/lib/utils'

const SIZES = {
  sm: 'h-8 w-8 text-[0.68rem]',
  md: 'h-10 w-10 text-xs',
  lg: 'h-16 w-16 text-lg',
  xl: 'h-24 w-24 text-2xl',
} as const

export function Avatar({
  user,
  size = 'md',
  className,
}: {
  user: AvatarUser
  size?: keyof typeof SIZES
  className?: string
}) {
  const src = user.avatarUrl ?? null
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    setFailed(false)
  }, [src])

  const showImage = Boolean(src) && !failed

  return (
    <span
      className={cn(
        'relative inline-flex flex-none select-none items-center justify-center overflow-hidden rounded-full bg-teal font-display font-semibold uppercase tracking-[0.02em] text-white ring-1 ring-navy/10',
        SIZES[size],
        className,
      )}
    >
      {showImage ? (
        <img
          src={src ?? undefined}
          alt=""
          referrerPolicy="no-referrer"
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
          onError={() => setFailed(true)}
        />
      ) : (
        <span aria-hidden="true">{initialsFor(user)}</span>
      )}
    </span>
  )
}
