import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { CalendarClock, MessageSquareText, ReceiptText, Send, Zap } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { TextAreaField, TextField } from '@/components/ui/Field'
import { Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { useToast } from '@/components/ui/Toast'
import { formatZar } from '@/lib/constants'
import { formatDateTime } from '@/lib/format'
import { requireStudentRoute } from '@/lib/guards'
import { useHydrated } from '@/lib/useHydrated'
import { getMyTutorChatFn, requestLastMinuteHelpFn, sendTutorMessageFn } from '@/server/tutor.functions'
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
  const sendMessage = useServerFn(sendTutorMessageFn)
  const requestHelp = useServerFn(requestLastMinuteHelpFn)

  const { data: result } = useQuery({
    queryKey: ['tutor-chat'],
    queryFn: () => fetchChat(),
    initialData: loaderResult,
    refetchInterval: 4000,
  })

  const [draft, setDraft] = useState('')
  const [sendError, setSendError] = useState<string | null>(null)
  const [helpTitle, setHelpTitle] = useState('')
  const [helpDue, setHelpDue] = useState('')
  const [helpNote, setHelpNote] = useState('')
  const [helpError, setHelpError] = useState<string | null>(null)
  const [helpSuccess, setHelpSuccess] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!helpDue) setHelpDue(defaultDueValue())
  }, [helpDue])

  const chat = result.ok ? result.data : null
  const messages = chat?.messages ?? []
  const messageCount = messages.length
  const lastMessageId = messages[messages.length - 1]?.id ?? ''

  useEffect(() => {
    const node = scrollRef.current
    if (!node) return
    node.scrollTop = node.scrollHeight
  }, [messageCount, lastMessageId])

  const sendMutation = useMutation({
    mutationFn: (body: string) => sendMessage({ data: { body } }),
    onSuccess: async (response) => {
      if (!response.ok) {
        setSendError(response.error)
        return
      }
      setSendError(null)
      setDraft('')
      await queryClient.invalidateQueries({ queryKey: ['tutor-chat'] })
    },
    onError: () => setSendError('Could not send your message. Check your connection and try again.'),
  })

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

  function submitMessage() {
    if (sendMutation.isPending) return
    const body = draft.trim()
    if (!body) {
      setSendError('Write a message first.')
      return
    }
    if (body.length > 2000) {
      setSendError('Keep messages under 2000 characters.')
      return
    }
    setSendError(null)
    sendMutation.mutate(body)
  }

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey) return
    // Enter confirms a CJK IME composition instead of sending the message.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    event.preventDefault()
    submitMessage()
  }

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
      setHelpError(`That work is due more than ${windowHours} hours away. Message your tutor in the chat above — that is included in your programme. The ${feeLabel} fee only applies to work due within ${windowHours} hours.`)
      return
    }
    if (hoursUntilDue < -24 * 7) {
      setHelpError('That due date is more than a week ago. Message your tutor in the chat above instead.')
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
        description="This is a real conversation with your MP Academy tutor — not an automated reply. Green means a tutor is online right now; grey means they are offline and will answer when they are back online."
        actions={
          <Link to="/account/payments" className="btn btn-secondary">
            <span>Payments</span>
            <span className="btn-chevron" aria-hidden="true">→</span>
          </Link>
        }
      />

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,1fr)_340px]">
        <section className="panel overflow-hidden" aria-labelledby="tutor-chat-heading">
          <div className="flex items-center gap-3 border-b border-line px-5 py-4 sm:px-6">
            <span
              className={`relative flex h-10 w-10 flex-none items-center justify-center border ${
                chat.tutor.online ? 'border-teal/40 bg-[#e9f5f3] text-teal-deep' : 'border-line bg-paper text-[#63798b]'
              }`}
            >
              <MessageSquareText size={18} aria-hidden="true" />
              <span
                className={`absolute -bottom-1 -right-1 h-3 w-3 border-2 border-white ${chat.tutor.online ? 'bg-green' : 'bg-[#9db0bf]'}`}
                aria-hidden="true"
              />
            </span>
            <div className="min-w-0 flex-1">
              <h2 id="tutor-chat-heading" className="font-display text-base font-semibold text-navy">Your MP Academy tutor</h2>
              <p className={`text-xs font-medium ${chat.tutor.online ? 'text-green' : 'text-[#63798b]'}`} role="status">
                {chat.tutor.online
                  ? 'Online now — you will usually get a reply within minutes'
                  : 'Offline — leave a message and your tutor will reply when back online'}
              </p>
            </div>
            <span className={`tag flex-none ${chat.tutor.online ? 'tag-teal' : ''}`}>
              {chat.tutor.online ? 'Online' : 'Offline'}
            </span>
          </div>

          <div
            ref={scrollRef}
            className="flex h-[420px] flex-col gap-3 overflow-y-auto bg-mist/40 p-4 sm:p-5"
            role="log"
            aria-live="polite"
            aria-label="Messages with your tutor"
          >
            {messages.length === 0 ? (
              <div className="my-auto text-center">
                <p className="font-display text-sm font-semibold text-navy">No messages yet.</p>
                <p className="mx-auto mt-1 max-w-sm text-sm leading-relaxed text-[#52697c]">
                  Say hello and tell your tutor which lesson, homework or exam question you want to work through.
                </p>
              </div>
            ) : (
              messages.map((message) => {
                const mine = message.role === 'student'
                return (
                  <div key={message.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                    <p className="mb-1 px-1 text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-[#6b8092]">
                      {mine ? 'You' : message.senderName} · {formatDateTime(message.createdAt)}
                    </p>
                    <div
                      className={`max-w-[88%] whitespace-pre-wrap break-words border px-4 py-2.5 text-sm leading-relaxed ${
                        mine ? 'border-navy bg-navy text-white' : 'border-line bg-white text-ink'
                      }`}
                    >
                      {message.body}
                    </div>
                  </div>
                )
              })
            )}
          </div>

          <form
            className="border-t border-line bg-white p-4 sm:p-5"
            onSubmit={(event) => {
              event.preventDefault()
              submitMessage()
            }}
            noValidate
          >
            <label htmlFor="tutor-message" className="field-label">Message your tutor</label>
            <textarea
              id="tutor-message"
              className="field-textarea mt-1"
              rows={3}
              maxLength={2000}
              value={draft}
              placeholder="Ask about a lesson, homework or exam prep…"
              onChange={(event) => {
                setDraft(event.target.value)
                if (sendError) setSendError(null)
              }}
              onKeyDown={handleComposerKeyDown}
            />
            <div className="mt-2 flex items-center justify-between gap-3">
              <p className="text-xs text-[#63798b]">Enter sends · Shift + Enter adds a new line</p>
              <Button type="submit" size="sm" chevron={false} loading={sendMutation.isPending} disabled={!draft.trim()}>
                <span className="flex items-center justify-center gap-1.5">
                  <Send size={14} aria-hidden="true" /> Send
                </span>
              </Button>
            </div>
            {sendError && <p className="field-error mt-2" role="alert">{sendError}</p>}
          </form>
        </section>

        <div className="space-y-6">
          <section className="panel-dark p-5 sm:p-6" aria-labelledby="tutor-presence-heading">
            <p className="eyebrow eyebrow-gold">Tutor availability</p>
            <h2 id="tutor-presence-heading" className="mt-2 flex items-center gap-2.5 font-display text-xl font-semibold text-white">
              <span className={`h-2.5 w-2.5 flex-none ${chat.tutor.online ? 'bg-green' : 'bg-white/40'}`} aria-hidden="true" />
              {chat.tutor.online ? 'Tutor online' : 'Tutor offline'}
            </h2>
            {chat.tutor.online ? (
              <p className="mt-2 text-sm leading-relaxed text-white/70">
                A tutor has the inbox open right now. Send your question and watch this chat for a reply.
              </p>
            ) : (
              <p className="mt-2 text-sm leading-relaxed text-white/70">
                No tutor is at the inbox at the moment. Your message is saved — you will get a reply here when a tutor is
                next online.
              </p>
            )}
            {chat.tutor.lastSeenAt && (
              <p className="mt-3 border-t border-white/12 pt-3 text-xs text-white/55">
                Last active {formatDateTime(chat.tutor.lastSeenAt)}
              </p>
            )}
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
                Work due more than {windowHours} hours away is not last minute — message your tutor in the chat above at
                no extra charge. Each last-minute request adds a {feeLabel} charge to your payments.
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
