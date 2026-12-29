import { Atom, Dna, Sigma } from 'lucide-react'
import type { SubjectSlug } from '@/lib/constants'
import { cn } from '@/lib/utils'

export const SUBJECT_ACCENT: Record<SubjectSlug, { text: string; bg: string; border: string; bar: string }> = {
  mathematics: {
    text: 'text-blue',
    bg: 'bg-[#e4f1f7]',
    border: 'border-blue/30',
    bar: 'bg-blue',
  },
  physics: {
    text: 'text-[#8a641c]',
    bg: 'bg-[#fbf2df]',
    border: 'border-gold/50',
    bar: 'bg-gold',
  },
  'life-sciences': {
    text: 'text-teal-deep',
    bg: 'bg-[#e4f2f0]',
    border: 'border-teal/30',
    bar: 'bg-teal',
  },
}

export function SubjectGlyph({ subject, size = 20, className }: { subject: SubjectSlug; size?: number; className?: string }) {
  const Icon = subject === 'mathematics' ? Sigma : subject === 'physics' ? Atom : Dna
  return <Icon size={size} strokeWidth={1.8} className={cn('flex-none', className)} aria-hidden="true" />
}

export function SubjectCodeTile({ subject, size = 'md' }: { subject: SubjectSlug; size?: 'sm' | 'md' | 'lg' }) {
  const accent = SUBJECT_ACCENT[subject]
  const sizes = {
    sm: 'h-9 w-9',
    md: 'h-12 w-12',
    lg: 'h-14 w-14',
  }
  return (
    <span className={cn('inline-flex flex-none items-center justify-center border', sizes[size], accent.bg, accent.border, accent.text)}>
      <SubjectGlyph subject={subject} size={size === 'sm' ? 17 : size === 'md' ? 22 : 26} />
    </span>
  )
}
