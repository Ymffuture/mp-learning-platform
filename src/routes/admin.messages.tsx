import { useQuery, useQueryClient } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { CircleDot, Zap } from 'lucide-react'
import { useEffect, useState } from 'react'
import { LiveChat } from '@/components/chat/LiveChat'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState, Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { formatZar } from '@/lib/constants'
import { formatDateTime } from '@/lib/format'
import { requireAdminRoute } from '@/lib/guards'
import { useHydrated } from '@/lib/useHydrated'
import {
  adminGetTutorThreadFn,
  adminListTutorThreadsFn,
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
  const heartbeat = useServerFn(tutorHeartbeatFn)

  const [selectedId, setSelectedId] = useState<string | null>(null)

  useEffect(() => {
    void heartbeat()
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void heartbeat()
    }, 20_000)
    return () => window.clearInterval(interval)
  }, [heartbeat])

  const { data: threadsResult } = useQuery({
    queryKey: ['admin-tutor-threads'],
    queryFn: () => fetchThreads(),
    initialData: loaderResult,
    refetchInterval: 5000,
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
  })
  const threadData = threadResult?.ok ? threadResult.data : null

  function refreshAfterActivity() {
    void queryClient.invalidateQueries({ queryKey: ['admin-tutor-threads'] })
    void queryClient.invalidateQueries({ queryKey: ['chat-notifications'] })
    if (selectedId) {
      void queryClient.invalidateQueries({ queryKey: ['admin-tutor-thread', selectedId] })
    }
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
        description="Reply to the learners assigned to you in real time. While the inbox is open you count as online for your learners, and replies, typing dots and read receipts update live. Last-minute assignment requests are charged R23.00 per request and appear above the conversation."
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
                      className={`w-full px-4 py-3 text-left transition-colors ${active ? 'bg-blue-soft' : 'bg-white hover:bg-paper'}`}
                    >
                      <span className="flex items-center gap-2.5">
                        <span className="relative flex-none">
                          <Avatar
                            user={{
                              id: thread.studentId,
                              email: thread.studentEmail,
                              username: thread.studentName.startsWith('@') ? thread.studentName.slice(1) : null,
                              avatarUrl: thread.studentAvatarUrl,
                            }}
                            size="sm"
                          />
                          {thread.studentOnline && (
                            <span
                              className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-online"
                              aria-label="Online"
                            />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-center justify-between gap-2">
                            <span className="truncate font-display text-sm font-semibold text-navy">{thread.studentName}</span>
                            {thread.awaitingReplyCount > 0 && (
                              <span className="tag tag-gold flex-none">{thread.awaitingReplyCount} to reply</span>
                            )}
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#63798b]">
                            <span>Grade {thread.grade}</span>
                            {thread.unassigned && <span className="text-teal-deep">· needs a tutor</span>}
                            {thread.recentHelpRequests > 0 && (
                              <span className="inline-flex items-center gap-1 text-[#765417]">
                                <Zap size={11} aria-hidden="true" /> last-minute
                              </span>
                            )}
                          </span>
                        </span>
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

          <section className="min-w-0 space-y-4" aria-labelledby="admin-thread-heading">
            <h2 id="admin-thread-heading" className="sr-only">Conversation</h2>
            {!selectedId ? (
              <div className="panel p-6">
                <p className="text-sm text-[#52697c]">Select a conversation to read and reply.</p>
              </div>
            ) : threadResult && !threadResult.ok ? (
              <div className="panel p-6">
                <Notice tone="danger" title="Could not open this conversation">{threadResult.error}</Notice>
              </div>
            ) : !threadData ? (
              <div className="panel p-6">
                <p className="text-sm text-[#52697c]">Loading conversation…</p>
              </div>
            ) : (
              <>
                {threadData.helpRequests.length > 0 && (
                  <div className="panel px-4 py-3 sm:px-5">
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
                <LiveChat
                  key={threadData.thread.id}
                  role="tutor"
                  threadId={threadData.thread.id}
                  peer={{
                    name: threadData.thread.studentName,
                    subtitle: `Grade ${threadData.thread.grade} · ${threadData.thread.studentEmail}`,
                    avatarUrl: threadData.thread.avatarUrl,
                    userId: threadData.thread.studentId,
                    username: threadData.thread.studentName.startsWith('@') ? threadData.thread.studentName.slice(1) : null,
                    email: threadData.thread.studentEmail,
                  }}
                  initialMessages={threadData.messages}
                  initialLive={threadData.live}
                  onNewIncoming={refreshAfterActivity}
                />
              </>
            )}
          </section>
        </div>
      )}
    </PageShell>
  )
}
