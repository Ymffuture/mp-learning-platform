import { ChevronRight, LoaderCircle } from 'lucide-react'
import type { ComponentPropsWithRef } from 'react'
import { cn } from '@/lib/utils'

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'onDark'
type ButtonSize = 'sm' | 'md' | 'lg'

export function buttonClass(
  variant: ButtonVariant = 'primary',
  options?: { size?: ButtonSize; block?: boolean; className?: string },
): string {
  return cn(
    'btn group',
    variant === 'secondary' && 'btn-secondary',
    variant === 'ghost' && 'btn-ghost',
    variant === 'onDark' && 'btn-on-dark',
    options?.size === 'sm' && 'btn-sm',
    options?.size === 'lg' && 'btn-lg',
    options?.block && 'btn-block',
    options?.className,
  )
}

export type ButtonProps = ComponentPropsWithRef<'button'> & {
  variant?: ButtonVariant
  size?: ButtonSize
  block?: boolean
  loading?: boolean
  chevron?: boolean
}

export function Button({
  variant = 'primary',
  size = 'md',
  block = false,
  loading = false,
  chevron = true,
  className,
  children,
  disabled,
  type = 'button',
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClass(variant, { size, block, className })}
      disabled={disabled || loading}
      {...props}
    >
      {loading && <LoaderCircle size={16} className="flex-none animate-spin" aria-hidden="true" />}
      <span className="min-w-0 flex-1">{children}</span>
      {chevron && <ChevronRight size={16} strokeWidth={2.4} className="btn-chevron" aria-hidden="true" />}
    </button>
  )
}

export function ButtonChevron({ light = false }: { light?: boolean }) {
  return (
    <ChevronRight
      size={16}
      strokeWidth={2.4}
      className={cn('btn-chevron flex-none', light ? 'text-gold' : '')}
      aria-hidden="true"
    />
  )
}
