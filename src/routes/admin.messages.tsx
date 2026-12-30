import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { CircleDot, MessageSquareText, Send, Zap } from 'lucide-react'
import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { EmptyState, Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { formatZar } from '@/lib/constants'
import { formatDateTime } from '@/lib/format'
import { requireAdminRoute } from '@/lib/guards'
import { useHydrated } from '@/lib/useHydrated'
import {
  adminGetTutorThreadFn,
  adminListTutorThreadsFn,
  adminSendTutorMessageFn,
  tutorHeartbeatFn,
} from '@/server/tutor.functions'
import type { TutorHelpRequest } from '@/server/tutor.server'

export const Route = createFileRoute('/admin/messages')({
  head: () => ({
    meta: [
      { title: 'Tutor inbox | MP Academy Admin' },
      { name: 'description', content: 'Reply to learners in the MP Academy tutor chat.' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  beforeLoad: requireAdminRoute,
  loader: ({ context }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['admin-tutor-threads'],
      queryFn: () => adminListTutorThreadsFn(),
    }),
  component: AdminMessagesPage,
})

function helpCopy(request: TutorHelpRequest): { label: string; className: string } {
  const amount = formatZar(request.feeCents / 100)
  if (request.paymentStatus === 'paid') return { label: `${amount} paid`, className: 'tag tag-teal' }
  if (request.paymentStatus === 'pending' && request.paymentProvider === 'manual' && request.paymentReference) {
    return { label: 'Awaiting approval', className: 'tag tag-gold' }
  }
  if (request.paymentStatus === 'pending') return { label: `${amount} unpaid`, className: 'tag tag-gold' }
  return { label: `${amount} not paid`, className: 'tag tag-red' }
}

function AdminMessagesPage() {
  const loaderResult = Route.useLoaderData()
  const hydrated = useHydrated()
  const queryClient = useQueryClient()
  const fetchThreads = useServerFn(adminListTutorThreadsFn)
  const fetchThread = useServerFn(adminGetTutorThreadFn)
  const sendReply = useServerFn(adminSendTutorMessageFn)
  const heartbeat = useServerFn(tutorHeartbeatFn)

  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const [replyError, setReplyError] = useState<string | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    void heartbeat()
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void heartbeat()
    }, 30_000)
    return () => window.clearInterval(interval)
  }, [heartbeat])

  const { data: threadsResult } = useQuery({
    queryKey: ['admin-tutor-threads'],
    queryFn: () => fetchThreads(),
    initialData: loaderResult,
    refetchInterval: 6000,
  })
  const payload = threadsResult.ok ? threadsResult.data : null
  const threads = payload?.threads ?? []

  useEffect(() => {
    if (!selectedId && threads.length > 0) setSelectedId(threads[0]!.id)
  }, [selectedId, threads])

  const { data: threadResult } = useQuery({
    queryKey: ['admin-tutor-thread', selectedId],
    queryFn: () => fetchThread({ data: { threadId: selectedId as string } }),
    enabled: Boolean(selectedId),
    refetchInterval: 4000,
  })
  const threadData = threadResult?.ok ? threadResult.data : null
  const messages = threadData?.messages ?? []
  const messageCount = messages.length
  const lastMessageId = messages[messages.length - 1]?.id ?? ''

  useEffect(() => {
    const node = scrollRef.current
    if (!node) return
    node.scrollTop = node.scrollHeight
  }, [messageCount, lastMessageId])

  const replyMutation = useMutation({
    mutationFn: (input: { threadId: string; body: string }) => sendReply({ data: input }),
    onSuccess: async (response) => {
      if (!response.ok) {
        setReplyError(response.error)
        return
      }
      setReplyError(null)
      setDraft('')
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['admin-tutor-thread', selectedId] }),
        queryClient.invalidateQueries({ queryKey: ['admin-tutor-threads'] }),
      ])
    },
    onError: () => setReplyError('Could not send the reply. Check your connection and try again.'),
  })

  function submitReply() {
    if (replyMutation.isPending || !selectedId) return
    const body = draft.trim()
    if (!body) {
      setReplyError('Write a reply first.')
      return
    }
    if (body.length > 2000) {
      setReplyError('Keep replies under 2000 characters.')
      return
    }
    setReplyError(null)
    replyMutation.mutate({ threadId: selectedId, body })
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey) return
    // Enter confirms a CJK IME composition instead of sending the reply.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    event.preventDefault()
    submitReply()
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    submitReply()
  }

  if (!hydrated) {
    return (
      <PageShell>
        <PageHeader eyebrow="Admin workspace · Tutor desk" title="Tutor inbox." />
        <div className="panel mt-8 p-6">
          <p className="text-sm text-[#52697c]">Loading conversations…</p>
        </div>
      </PageShell>
    )
  }

  return (
    <PageShell>
      <PageHeader
        eyebrow="Admin workspace · Tutor desk"
        title="Tutor inbox."
        description="Reply to learners in real time. While this page is open you count as online, so learners see “Tutor online” in their chat. Last-minute assignment requests are charged R23.00 per request and appear below the conversation."
        actions={
          payload ? (
            <span className={`tag ${payload.tutorOnline ? 'tag-teal' : ''}`}>
              <CircleDot size={12} aria-hidden="true" />
              {payload.tutorOnline ? 'Online for learners' : 'Offline'}
            </span>
          ) : undefined
        }
      />

      {!threadsResult.ok && (
        <div className="mt-6">
          <Notice tone="danger" title="Could not load conversations">{threadsResult.error}</Notice>
        </div>
      )}

      {threads.length === 0 ? (
        <div className="mt-8">
          <EmptyState
            title="No learner conversations yet."
            description="Conversations appear here as soon as a learner opens Tutor chat and sends a message or a last-minute request."
          />
        </div>
      ) : (
        <div className="mt-8 grid gap-6 md:grid-cols-[300px_minmax(0,1fr)]">
          <section className="panel overflow-hidden" aria-label="Conversations">
            <div className="border-b border-line px-4 py-3">
              <p className="eyebrow">Conversations</p>
              <p className="mt-1 text-xs text-[#63798b]">{threads.length} learner{threads.length === 1 ? '' : 's'}</p>
            </div>
            <ul className="max-h-[620px] divide-y divide-mist overflow-y-auto">
              {threads.map((thread) => {
                const active = thread.id === selectedId
                return (
                  <li key={thread.id}>
                    <button
                      type="button"
                      onClick={() => setSelectedId(thread.id)}
                      aria-current={active ? 'true' : undefined}
                      className={`w-full px-4 py-3 text-left transition-colors ${active ? 'bg-[#eef7f6]' : 'bg-white hover:bg-paper'}`}
                    >
                      <span className="flex items-center justify-between gap-2">
                        <span className="truncate font-display text-sm font-semibold text-navy">{thread.studentName}</span>
                        {thread.unreadCount > 0 && <span className="tag tag-gold flex-none">{thread.unreadCount} new</span>}
                      </span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#63798b]">
                        <span>Grade {thread.grade}</span>
                        {thread.recentHelpRequests > 0 && (
                          <span className="inline-flex items-center gap-1 text-[#765417]">
                            <Zap size={11} aria-hidden="true" /> last-minute
                          </span>
                        )}
                      </span>
                      <span className="mt-1 block truncate text-xs text-[#52697c]">
                        {thread.lastMessage ?? 'No messages yet'}
                      </span>
                      {thread.lastMessageAt && (
                        <span className="mt-0.5 block text-[0.68rem] text-[#7a8ea0]">{formatDateTime(thread.lastMessageAt)}</span>
                      )}
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>

          <section className="panel overflow-hidden" aria-labelledby="admin-thread-heading">
            {!selectedId ? (
              <div className="p-6">
                <p className="text-sm text-[#52697c]">Select a conversation to read and reply.</p>
              </div>
            ) : threadResult && !threadResult.ok ? (
              <div className="p-6">
                <Notice tone="danger" title="Could not open this conversation">{threadResult.error}</Notice>
              </div>
            ) : !threadData ? (
              <div className="p-6">
                <p className="text-sm text-[#52697c]">Loading conversation…</p>
              </div>
            ) : (
              <>
                <div className="border-b border-line px-5 py-4 sm:px-6">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="eyebrow">Conversation</p>
                      <h2 id="admin-thread-heading" className="mt-1 font-display text-lg font-semibold text-navy">
                        {threadData.thread.studentName}
                      </h2>
                      <p className="mt-0.5 break-all text-xs text-[#63798b]">
                        Grade {threadData.thread.grade} · {threadData.thread.studentEmail}
                      </p>
                    </div>
                    <span className="tag flex-none">
                      <MessageSquareText size={12} aria-hidden="true" /> {messages.length} message{messages.length === 1 ? '' : 's'}
                    </span>
                  </div>

                  {threadData.helpRequests.length > 0 && (
                    <div className="mt-4 border-t border-line pt-3">
                      <p className="eyebrow flex items-center gap-1.5">
                        <Zap size={12} aria-hidden="true" /> Last-minute requests
                      </p>
                      <ul className="mt-2 space-y-1.5">
                        {threadData.helpRequests.map((request) => {
                          const copy = helpCopy(request)
                          return (
                            <li key={request.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
                              <span className="min-w-0">
                                <span className="font-medium text-navy">{request.assignmentTitle}</span>
                                <span className="ml-2 text-xs text-[#63798b]">Due {formatDateTime(request.dueAt)}</span>
                              </span>
                              <span className={`${copy.className} flex-none`}>{copy.label}</span>
                            </li>
                          )
                        })}
                      </ul>
                    </div>
                  )}
                </div>

                <div
                  ref={scrollRef}
                  className="flex h-[420px] flex-col gap-3 overflow-y-auto bg-mist/40 p-4 sm:p-5"
                  role="log"
                  aria-live="polite"
                  aria-label={`Messages with ${threadData.thread.studentName}`}
                >
                  {messages.length === 0 ? (
                    <p className="my-auto text-center text-sm text-[#52697c]">No messages in this conversation yet.</p>
                  ) : (
                    messages.map((message) => {
                      const mine = message.role === 'tutor'
                      return (
                        <div key={message.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                          <p className="mb-1 px-1 text-[0.68rem] font-semibold uppercase tracking-[0.1em] text-[#6b8092]">
                            {mine ? 'You (tutor)' : threadData.thread.studentName} · {formatDateTime(message.createdAt)}
                          </p>
                          <div
                            className={`max-w-[88%] whitespace-pre-wrap break-words border px-4 py-2.5 text-sm leading-relaxed ${
                              mine ? 'border-teal-deep bg-teal-deep text-white' : 'border-line bg-white text-ink'
                            }`}
                          >
                            {message.body}
                          </div>
                        </div>
                      )
                    })
                  )}
                </div>

                <form className="border-t border-line bg-white p-4 sm:p-5" onSubmit={handleSubmit} noValidate>
                  <label htmlFor="admin-tutor-reply" className="field-label">Reply as a tutor</label>
                  <textarea
                    id="admin-tutor-reply"
                    className="field-textarea mt-1"
                    rows={3}
                    maxLength={2000}
                    value={draft}
                    placeholder={`Reply to ${threadData.thread.studentName}…`}
                    onChange={(event) => {
                      setDraft(event.target.value)
                      if (replyError) setReplyError(null)
                    }}
                    onKeyDown={handleKeyDown}
                  />
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <p className="text-xs text-[#63798b]">Enter sends · Shift + Enter adds a new line</p>
                    <Button type="submit" size="sm" chevron={false} loading={replyMutation.isPending} disabled={!draft.trim()}>
                      <span className="flex items-center justify-center gap-1.5">
                        <Send size={14} aria-hidden="true" /> Send reply
                      </span>
                    </Button>
                  </div>
                  {replyError && <p className="field-error mt-2" role="alert">{replyError}</p>}
                </form>
              </>
            )}
          </section>
        </div>
      )}
    </PageShell>
  )
}
