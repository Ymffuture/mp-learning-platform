import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export function PageHeader({
  eyebrow,
  title,
  description,
  actions,
  className,
}: {
  eyebrow?: string
  title: string
  description?: ReactNode
  actions?: ReactNode
  className?: string
}) {
  return (
    <header className={cn('flex flex-col gap-6 md:flex-row md:items-end md:justify-between', className)}>
      <div className="max-w-3xl">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="mt-3 text-balance text-[2.1rem] font-semibold leading-[1.08] sm:text-[2.65rem]">{title}</h1>
        {description && (
          <div className="mt-4 max-w-2xl text-pretty text-[1rem] leading-relaxed text-[#4d6477]">{description}</div>
        )}
      </div>
      {actions && <div className="flex flex-none flex-wrap gap-3">{actions}</div>}
    </header>
  )
}

export function PageShell({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('mx-auto max-w-[1180px] px-5 py-10 sm:px-8 sm:py-12 lg:px-10 lg:py-14', className)}>
      {children}
    </div>
  )
}

export function Notice({
  tone = 'info',
  title,
  children,
  action,
}: {
  tone?: 'info' | 'success' | 'warning' | 'danger'
  title?: string
  children: ReactNode
  action?: ReactNode
}) {
  const tones = {
    info: 'border-blue/30 bg-[#eef7fb]',
    success: 'border-teal/35 bg-[#eaf5f3]',
    warning: 'border-gold/60 bg-[#fdf5e4]',
    danger: 'border-red/30 bg-[#fbeeed]',
  }
  const titleColor = {
    info: 'text-[#0f5f82]',
    success: 'text-teal-deep',
    warning: 'text-[#765417]',
    danger: 'text-[#8c1d17]',
  }
  return (
    <div className={cn('border border-l-4 p-4 sm:p-5', tones[tone])} role={tone === 'danger' ? 'alert' : 'status'}>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0 text-sm leading-relaxed text-[#3e5568]">
          {title && <p className={cn('mb-1 font-display font-semibold', titleColor[tone])}>{title}</p>}
          {children}
        </div>
        {action && <div className="flex-none">{action}</div>}
      </div>
    </div>
  )
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string
  description: string
  action?: ReactNode
}) {
  return (
    <div className="panel flex flex-col items-start gap-3 border-dashed p-8 sm:p-10">
      <span className="h-1.5 w-10 bg-gold" aria-hidden="true" />
      <h2 className="text-xl font-semibold">{title}</h2>
      <p className="max-w-xl text-sm leading-relaxed text-[#52697c]">{description}</p>
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}
