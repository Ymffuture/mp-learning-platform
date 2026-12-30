import { CalendarDays, Clock3 } from 'lucide-react'
import { useId } from 'react'
import { formatSessionDuration, type WeeklyTimetable } from '@/lib/timetable'
import { cn } from '@/lib/utils'

export function TimetablePanel({
  timetable,
  compact = false,
  className,
}: {
  timetable: WeeklyTimetable
  compact?: boolean
  className?: string
}) {
  const headingId = useId()
  if (!timetable.sessions.length) return null

  return (
    <section
      className={cn('panel border-t-4 border-t-gold', compact ? 'p-5' : 'p-5 sm:p-6', className)}
      aria-labelledby={headingId}
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="eyebrow">{compact ? 'Your timetable' : 'After registration'}</p>
          <h2 id={headingId} className={cn('mt-1 font-semibold', compact ? 'text-lg' : 'text-xl')}>
            Your weekly timetable
          </h2>
        </div>
        <span className="tag tag-teal flex-none">
          <CalendarDays size={12} aria-hidden="true" />
          {timetable.sessionsPerWeek}x a week
        </span>
      </div>
      <p className="mt-2 text-sm leading-relaxed text-[#52697c]">
        {compact
          ? 'Three sessions a week, 1 to 1.5 hours each (SAST).'
          : 'You get three sessions every week, each between 1 and 1.5 hours in South African time. We have emailed a copy to the address on your application, so you can start straight away.'}
      </p>

      <ul className={cn('mt-4 grid gap-3', compact ? 'grid-cols-1' : 'sm:grid-cols-3')}>
        {timetable.sessions.map((session) => (
          <li key={session.day} className="flex flex-col gap-1.5 border border-line bg-white p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="font-display text-[0.72rem] font-semibold uppercase tracking-[0.14em] text-teal-deep">
                {session.day}
              </span>
              <span className="flex flex-none items-center gap-1 text-[0.7rem] font-semibold text-navy">
                <Clock3 size={12} aria-hidden="true" />
                {formatSessionDuration(session.durationMinutes)}
              </span>
            </div>
            <p className="font-display text-[1.08rem] font-semibold leading-none tabular-nums text-navy">
              {session.startTime}–{session.endTime}
            </p>
            <p className="text-sm font-medium text-navy">{session.subjectLabel}</p>
            <p className="text-xs leading-relaxed text-[#5f7587]">{session.focus}</p>
          </li>
        ))}
      </ul>
    </section>
  )
}
