import type { SubjectSlug } from '@/lib/constants'
import { dateOnlyInSouthAfrica, nextUnpaidPeriodIndex, renewalEntryForPeriod } from '@/lib/billing'
import { AppError } from '@/lib/errors'
import type { Db } from './db.server'

/**
 * Subjects a student may open right now. Access needs a paid (card-verified or admin-approved)
 * programme payment, and no monthly renewal that is past its due date.
 */
export async function paidSubjects(db: Db, userId: string): Promise<SubjectSlug[]> {
  const rows = await db.query<{ kind: string; subjects: unknown; period_index: number | null; paid_at: string | Date }>(
    `SELECT kind, subjects, period_index, paid_at FROM payments WHERE user_id = $1 AND status = 'paid' AND paid_at IS NOT NULL ORDER BY paid_at`,
    [userId],
  )
  const programme = rows.find((row) => row.kind === 'programme')
  if (!programme) return []
  const periods = new Set(rows.filter((row) => row.kind === 'renewal' && row.period_index !== null).map((row) => row.period_index as number))
  const next = renewalEntryForPeriod(dateOnlyInSouthAfrica(programme.paid_at), 0, nextUnpaidPeriodIndex(periods))
  if (dateOnlyInSouthAfrica(new Date()) > next.dueDate) return []
  const value = typeof programme.subjects === 'string' ? JSON.parse(programme.subjects) : programme.subjects
  return Array.isArray(value) ? (value as SubjectSlug[]) : []
}

export async function requireAccess(db: Db, userId: string, subject: string): Promise<void> {
  if (!(await paidSubjects(db, userId)).includes(subject as SubjectSlug)) {
    throw new AppError('PAYMENT_REQUIRED', 'This is locked. It opens once your payment for this subject is approved and your monthly fee is up to date. See My payments.')
  }
}
