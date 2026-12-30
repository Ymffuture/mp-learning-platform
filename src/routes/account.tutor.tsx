import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { CalendarClock, ReceiptText, Zap } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { LiveChat } from '@/components/chat/LiveChat'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { TextAreaField, TextField } from '@/components/ui/Field'
import { Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { useToast } from '@/components/ui/Toast'
import { formatZar } from '@/lib/constants'
import { formatDateTime } from '@/lib/format'
import { requireStudentRoute } from '@/lib/guards'
import { useHydrated } from '@/lib/useHydrated'
import { getMyTutorChatFn, requestLastMinuteHelpFn } from '@/server/tutor.functions'
import type { TutorHelpRequest } from '@/server/tutor.server'

export const Route = createFileRoute('/account/tutor')({
  head: () => ({
    meta: [
      { title: 'Tutor chat | MP Academy' },
      { name: 'description', content: 'Chat with your MP Academy tutor and request last-minute assignment help.' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  beforeLoad: requireStudentRoute,
  loader: ({ context }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['tutor-chat'],
      queryFn: () => getMyTutorChatFn(),
    }),
  component: TutorChatPage,
})

function toLocalInputValue(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function defaultDueValue(): string {
  return toLocalInputValue(new Date(Date.now() + 6 * 60 * 60 * 1000))
}

function helpPaymentCopy(request: TutorHelpRequest): { label: string; className: string } {
  const amount = formatZar(request.feeCents / 100)
  if (request.paymentStatus === 'paid') return { label: `${amount} paid`, className: 'tag tag-teal' }
  if (request.paymentStatus === 'pending' && request.paymentProvider === 'manual' && request.paymentReference) {
    return { label: 'Awaiting approval', className: 'tag tag-gold' }
  }
  if (request.paymentStatus === 'pending') return { label: `${amount} to pay`, className: 'tag tag-gold' }
  if (request.paymentStatus === 'cancelled' || request.paymentStatus === 'failed') return { label: 'Not paid', className: 'tag tag-red' }
  return { label: 'Payment needed', className: 'tag tag-gold' }
}

function TutorChatPage() {
  const loaderResult = Route.useLoaderData()
  const hydrated = useHydrated()
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const fetchChat = useServerFn(getMyTutorChatFn)
  const requestHelp = useServerFn(requestLastMinuteHelpFn)

  const { data: result } = useQuery({
    queryKey: ['tutor-chat'],
    queryFn: () => fetchChat(),
    initialData: loaderResult,
    refetchInterval: 15000,
  })

  const [helpTitle, setHelpTitle] = useState('')
  const [helpDue, setHelpDue] = useState('')
  const [helpNote, setHelpNote] = useState('')
  const [helpError, setHelpError] = useState<string | null>(null)
  const [helpSuccess, setHelpSuccess] = useState<string | null>(null)

  useEffect(() => {
    if (!helpDue) setHelpDue(defaultDueValue())
  }, [helpDue])

  const chat = result.ok ? result.data : null

  const helpMutation = useMutation({
    mutationFn: (input: { assignmentTitle: string; dueAt: string; note: string }) => requestHelp({ data: input }),
    onSuccess: async (response) => {
      if (!response.ok) {
        setHelpError(response.error)
        setHelpSuccess(null)
        return
      }
      setHelpError(null)
      setHelpTitle('')
      setHelpNote('')
      setHelpDue(defaultDueValue())
      setHelpSuccess(`${formatZar(response.data.amountCents / 100)} charge added — pay it on the Payments page to confirm your request.`)
      toast({ title: 'Last-minute help requested', description: `${formatZar(response.data.amountCents / 100)} added to your payments.`, tone: 'success' })
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['tutor-chat'] }),
        queryClient.invalidateQueries({ queryKey: ['my-payments'] }),
        queryClient.invalidateQueries({ queryKey: ['renewal-overview'] }),
      ])
    },
    onError: () => setHelpError('Could not request last-minute help. Check your connection and try again.'),
  })

  if (!hydrated) {
    return (
      <PageShell>
        <PageHeader eyebrow="Tutor chat · A real person" title="Talk to your tutor." />
        <div className="panel mt-8 p-6">
          <p className="text-sm text-[#52697c]">Opening your tutor chat…</p>
        </div>
      </PageShell>
    )
  }

  if (!result || !chat) {
    return (
      <PageShell>
        <PageHeader eyebrow="Tutor chat · A real person" title="Talk to your tutor." />
        <div className="mt-8">
          <Notice tone="danger" title="Tutor chat could not be loaded">
            {result && !result.ok ? result.error : 'Please refresh the page and try again.'}
          </Notice>
        </div>
      </PageShell>
    )
  }

  const windowHours = chat.rules.windowHours
  const feeLabel = formatZar(chat.rules.feeCents / 100)

  function handleHelpSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (helpMutation.isPending) return
    setHelpError(null)
    const title = helpTitle.trim()
    if (title.length < 2) {
      setHelpError('Name the assignment or lesson you need help with.')
      return
    }
    if (!helpDue) {
      setHelpError('Choose when the work is due.')
      return
    }
    const due = new Date(helpDue)
    if (Number.isNaN(due.getTime())) {
      setHelpError('Choose a valid due date and time.')
      return
    }
    const hoursUntilDue = (due.getTime() - Date.now()) / (60 * 60 * 1000)
    if (hoursUntilDue > windowHours) {
      setHelpError(`That work is due more than ${windowHours} hours away. Message your tutor in the chat — that is included in your programme. The ${feeLabel} fee only applies to work due within ${windowHours} hours.`)
      return
    }
    if (hoursUntilDue < -24 * 7) {
      setHelpError('That due date is more than a week ago. Message your tutor in the chat instead.')
      return
    }
    setHelpSuccess(null)
    helpMutation.mutate({ assignmentTitle: title, dueAt: due.toISOString(), note: helpNote.trim() })
  }

  return (
    <PageShell>
      <PageHeader
        eyebrow="Tutor chat · A real person"
        title="Talk to your tutor."
        description={`This is a live conversation with ${chat.tutor.name}, your assigned MP Academy tutor — not an automated reply. Messages arrive instantly, and the dot next to your tutor shows when they are online.`}
        actions={
          <Link to="/account/payments" className="btn btn-secondary">
            <span>Payments</span>
            <span className="btn-chevron" aria-hidden="true">→</span>
          </Link>
        }
      />

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-3">
          <LiveChat
            role="student"
            threadId={chat.threadId}
            peer={{
              name: chat.tutor.name,
              subtitle: 'Your assigned tutor',
              avatarUrl: chat.tutor.avatarUrl,
              userId: chat.tutor.id,
              username: chat.tutor.username,
            }}
            initialMessages={chat.messages}
            initialLive={chat.live}
            onNewIncoming={() => {
              void queryClient.invalidateQueries({ queryKey: ['tutor-chat'] })
            }}
          />
          <p className="px-1 text-xs leading-relaxed text-[#63798b]">
            One tick means sent, two grey ticks mean delivered, and blue ticks mean your tutor has read it. You can
            leave the page — anything your tutor sends is waiting here when you come back.
          </p>
        </div>

        <div className="space-y-6">
          <section className="panel-dark p-5 sm:p-6" aria-labelledby="assigned-tutor-heading">
            <p className="eyebrow eyebrow-gold">Your tutor</p>
            <div className="mt-3 flex items-center gap-3">
              <Avatar
                user={{
                  id: chat.tutor.id ?? 'tutor',
                  email: 'tutor@mpacademy.co.za',
                  username: chat.tutor.username ?? null,
                  avatarUrl: chat.tutor.avatarUrl,
                }}
                size="lg"
              />
              <div className="min-w-0">
                <h2 id="assigned-tutor-heading" className="truncate font-display text-xl font-semibold text-white">
                  {chat.tutor.name}
                </h2>
                <p className="mt-0.5 text-xs text-white/60">Assigned to your programme</p>
              </div>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-white/70">
              Every learner is paired with one tutor, so you are not passed around. Ask about a lesson, a past paper, or
              your study plan — tutor chat is included in your programme.
            </p>
          </section>

          <section className="panel border-t-4 border-t-gold p-5 sm:p-6" aria-labelledby="last-minute-heading">
            <p className="eyebrow flex items-center gap-2">
              <Zap size={14} aria-hidden="true" /> Last-minute school help
            </p>
            <h2 id="last-minute-heading" className="mt-1 text-xl font-semibold">Stuck on work due tomorrow?</h2>
            <p className="mt-2 text-sm leading-relaxed text-[#4f6679]">
              Each lesson assignment or school homework due within {windowHours} hours can be sent as a last-minute
              request for <strong className="font-display text-navy">{feeLabel}</strong>. It alerts your tutor in the chat
              and is charged once per request.
            </p>

            {helpSuccess && (
              <div className="mt-4">
                <Notice
                  tone="info"
                  title="Request sent — payment needed"
                  action={
                    <Link to="/account/payments" className="btn btn-secondary btn-sm">
                      <span className="flex items-center gap-1.5">
                        <ReceiptText size={14} aria-hidden="true" /> Pay
                      </span>
                    </Link>
                  }
                >
                  {helpSuccess}
                </Notice>
              </div>
            )}
            {helpError && (
              <div className="mt-4">
                <Notice tone="danger" title="Request not sent to the last-minute queue">{helpError}</Notice>
              </div>
            )}

            <form className="mt-5 space-y-4" onSubmit={handleHelpSubmit} noValidate>
              <TextField
                id="last-minute-title"
                label="Assignment or lesson"
                required
                maxLength={140}
                value={helpTitle}
                placeholder="e.g. Trigonometry homework, question 4"
                onChange={(event) => setHelpTitle(event.target.value)}
              />
              <TextField
                id="last-minute-due"
                label="Due at"
                type="datetime-local"
                required
                value={helpDue}
                hint={`Only for work due within ${windowHours} hours.`}
                onChange={(event) => setHelpDue(event.target.value)}
              />
              <TextAreaField
                id="last-minute-note"
                label="What do you need help with? (optional)"
                rows={2}
                maxLength={600}
                value={helpNote}
                placeholder="Tell your tutor which step you are stuck on."
                onChange={(event) => setHelpNote(event.target.value)}
              />
              <Button type="submit" block loading={helpMutation.isPending} disabled={helpMutation.isPending}>
                <span className="flex items-center justify-center gap-2">
                  <CalendarClock size={16} aria-hidden="true" />
                  Request last-minute help — {feeLabel}
                </span>
              </Button>
              <p className="text-xs leading-relaxed text-[#63798b]">
                Work due more than {windowHours} hours away is not last minute — message your tutor in the chat at no
                extra charge. Each last-minute request adds a {feeLabel} charge to your payments.
              </p>
            </form>

            {chat.helpRequests.length > 0 && (
              <div className="mt-5 border-t border-line pt-4">
                <p className="eyebrow">Your last-minute requests</p>
                <ul className="mt-2 divide-y divide-mist">
                  {chat.helpRequests.slice(0, 5).map((request) => {
                    const copy = helpPaymentCopy(request)
                    return (
                      <li key={request.id} className="flex items-start justify-between gap-3 py-2.5 text-sm">
                        <span className="min-w-0">
                          <span className="block break-words font-medium text-navy">{request.assignmentTitle}</span>
                          <span className="mt-0.5 block text-xs text-[#63798b]">
                            Due {formatDateTime(request.dueAt)} · {formatZar(request.feeCents / 100)}
                          </span>
                        </span>
                        <span className={`${copy.className} flex-none`}>{copy.label}</span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </section>
        </div>
      </div>
    </PageShell>
  )
}
