import { useCallback, useEffect, useRef, useState } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { Check, CheckCheck, ChevronDown, Clock3, MessageSquareText, Send } from 'lucide-react'
import { CHAT_NOTIFICATIONS_KEY } from '@/components/chat/ChatNotifications'
import { Avatar } from '@/components/ui/Avatar'
import {
  chatDayKey,
  chatDayLabel,
  chatGroupWithPrevious,
  chatPresenceLabel,
  chatTickState,
  chatTimeLabel,
  mergeChatMessages,
  type ChatMessageLike,
  type ChatRole,
  type ChatTickState,
} from '@/lib/chat'
import { cn } from '@/lib/utils'
import {
  adminMarkTutorThreadReadFn,
  adminSendTutorMessageFn,
  markStudentChatReadFn,
  sendTutorMessageFn,
  setChatTypingFn,
  studentHeartbeatFn,
  syncChatStateFn,
  tutorHeartbeatFn,
} from '@/server/tutor.functions'
import type { ChatLiveState, ChatStreamSnapshot, ChatStreamUpdate, TutorChatMessage } from '@/server/tutor.server'

export type LiveChatPeer = {
  name: string
  subtitle?: string | null
  avatarUrl?: string | null
  userId?: string | null
  username?: string | null
  email?: string | null
}

type UiMessage = ChatMessageLike & { senderName: string }

type LiveChatProps = {
  role: ChatRole
  threadId: string
  peer: LiveChatPeer
  initialMessages: TutorChatMessage[]
  initialLive: ChatLiveState
  onNewIncoming?: () => void
  className?: string
}

const HEARTBEAT_INTERVAL_MS = 15000
const POLL_FALLBACK_INTERVAL_MS = 2500

export function LiveChat({ role, threadId, peer, initialMessages, initialLive, onNewIncoming, className }: LiveChatProps) {
  const myRole: ChatRole = role
  const peerRole: ChatRole = role === 'student' ? 'tutor' : 'student'

  const sendStudentMessage = useServerFn(sendTutorMessageFn)
  const sendTutorMessage = useServerFn(adminSendTutorMessageFn)
  const markStudentRead = useServerFn(markStudentChatReadFn)
  const markTutorRead = useServerFn(adminMarkTutorThreadReadFn)
  const studentBeat = useServerFn(studentHeartbeatFn)
  const tutorBeat = useServerFn(tutorHeartbeatFn)
  const setTyping = useServerFn(setChatTypingFn)
  const syncChat = useServerFn(syncChatStateFn)
  const queryClient = useQueryClient()

  const [messages, setMessages] = useState<UiMessage[]>(() =>
    mergeChatMessages<UiMessage>([], initialMessages.map((message) => ({ ...message }))),
  )
  const [live, setLive] = useState<ChatLiveState>(initialLive)
  const [draft, setDraft] = useState('')
  const [sending, setSending] = useState(false)
  const [sendError, setSendError] = useState<string | null>(null)
  const [nearBottom, setNearBottom] = useState(true)
  const [unseen, setUnseen] = useState(0)
  const [connected, setConnected] = useState(false)

  const scrollerRef = useRef<HTMLDivElement | null>(null)
  const textareaRef = useRef<HTMLTextAreaElement | null>(null)
  const messagesRef = useRef(messages)
  const nearBottomRef = useRef(true)
  const sendingRef = useRef(false)
  const firstScrollRef = useRef(true)
  const typingTimerRef = useRef<number | null>(null)
  const lastTypingPingRef = useRef(0)
  const onNewIncomingRef = useRef(onNewIncoming)

  messagesRef.current = messages
  onNewIncomingRef.current = onNewIncoming

  const markPeerRead = useCallback(() => {
    if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return
    if (role === 'student') void markStudentRead()
    else void markTutorRead({ data: { threadId } })
  }, [markStudentRead, markTutorRead, role, threadId])

  const mergeIncoming = useCallback((incoming: TutorChatMessage[]) => {
    if (incoming.length === 0) return
    setMessages((previous) => mergeChatMessages(previous, incoming.map((message) => ({ ...message }))))
  }, [])

  const applySnapshot = useCallback(
    (snapshot: ChatStreamSnapshot) => {
      setConnected(true)
      setLive(snapshot.live)
      mergeIncoming(snapshot.messages)
    },
    [mergeIncoming],
  )

  const applyUpdate = useCallback(
    (update: ChatStreamUpdate) => {
      setLive(update.live)
      if (update.messages.length === 0) return
      mergeIncoming(update.messages)
      if (update.messages.some((message) => message.role !== role)) {
        markPeerRead()
        onNewIncomingRef.current?.()
        void queryClient.invalidateQueries({ queryKey: CHAT_NOTIFICATIONS_KEY })
      }
    },
    [markPeerRead, mergeIncoming, queryClient, role],
  )

  // Live delivery: server-sent events push messages, typing and presence the moment they change.
  useEffect(() => {
    let source: EventSource | null = null
    let retryTimer: number | null = null
    let pollTimer: number | null = null
    let closed = false
    let failures = 0

    const params = new URLSearchParams()
    if (role === 'tutor') params.set('threadId', threadId)
    const query = params.toString()
    const url = `/api/chat/stream${query ? `?${query}` : ''}`

    const stopPolling = () => {
      if (pollTimer !== null) {
        window.clearInterval(pollTimer)
        pollTimer = null
      }
    }

    const startPolling = () => {
      if (closed || pollTimer !== null) return
      const run = async () => {
        try {
          const result = await syncChat({ data: role === 'tutor' ? { threadId } : {} })
          if (result.ok) applySnapshot(result.data)
        } catch {
          // Keep the last good state; the next tick retries.
        }
      }
      void run()
      pollTimer = window.setInterval(run, POLL_FALLBACK_INTERVAL_MS)
    }

    const connect = () => {
      if (closed) return
      if (typeof EventSource === 'undefined') {
        startPolling()
        return
      }
      source = new EventSource(url)
      source.onopen = () => {
        failures = 0
        stopPolling()
      }
      source.addEventListener('state', (event) => {
        try {
          applySnapshot(JSON.parse((event as MessageEvent<string>).data) as ChatStreamSnapshot)
        } catch {
          // Ignore a malformed frame; the next one carries the full picture.
        }
      })
      source.addEventListener('update', (event) => {
        try {
          applyUpdate(JSON.parse((event as MessageEvent<string>).data) as ChatStreamUpdate)
        } catch {
          // Ignore a malformed frame and let the reconnect resync.
        }
      })
      source.onerror = () => {
        source?.close()
        source = null
        if (closed) return
        failures += 1
        if (failures >= 3) startPolling()
        retryTimer = window.setTimeout(connect, Math.min(1000 * 2 ** failures, 8000))
      }
    }

    connect()

    return () => {
      closed = true
      if (retryTimer !== null) window.clearTimeout(retryTimer)
      source?.close()
      stopPolling()
    }
  }, [applySnapshot, applyUpdate, role, syncChat, threadId])

  // Presence heartbeats keep both sides' online dot accurate while the chat is on screen.
  useEffect(() => {
    const beat = () => {
      if (document.visibilityState !== 'visible') return
      if (role === 'student') void studentBeat()
      else void tutorBeat()
    }
    beat()
    markPeerRead()
    const timer = window.setInterval(beat, HEARTBEAT_INTERVAL_MS)
    const onVisibility = () => {
      if (document.visibilityState !== 'visible') return
      beat()
      markPeerRead()
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [markPeerRead, role, studentBeat, tutorBeat])

  useEffect(() => {
    return () => {
      if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current)
    }
  }, [])

  useEffect(() => {
    const node = textareaRef.current
    if (!node) return
    node.style.height = 'auto'
    node.style.height = `${Math.min(node.scrollHeight, 132)}px`
  }, [draft])

  const scrollToBottom = useCallback((behavior: ScrollBehavior = 'smooth') => {
    const node = scrollerRef.current
    if (!node) return
    node.scrollTo({ top: node.scrollHeight, behavior })
    nearBottomRef.current = true
    setNearBottom(true)
    setUnseen(0)
  }, [])

  const handleScroll = () => {
    const node = scrollerRef.current
    if (!node) return
    const atBottom = node.scrollHeight - node.scrollTop - node.clientHeight < 72
    nearBottomRef.current = atBottom
    setNearBottom(atBottom)
    if (atBottom) setUnseen(0)
  }

  const messageCount = messages.length
  useEffect(() => {
    if (messageCount === 0) return
    if (firstScrollRef.current) {
      firstScrollRef.current = false
      const node = scrollerRef.current
      if (node) node.scrollTop = node.scrollHeight
      return
    }
    const newest = messagesRef.current[messagesRef.current.length - 1]
    if (!newest) return
    if (newest.role === myRole || nearBottomRef.current) {
      scrollToBottom(newest.pending ? 'auto' : 'smooth')
    } else {
      setUnseen((count) => count + 1)
    }
  }, [messageCount, myRole, scrollToBottom])

  const sendTypingSignal = useCallback(
    (typing: boolean) => {
      void setTyping({ data: role === 'tutor' ? { typing, threadId } : { typing } })
    },
    [role, setTyping, threadId],
  )

  const handleDraftChange = (value: string) => {
    setDraft(value)
    if (sendError) setSendError(null)
    if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current)
    if (!value.trim()) {
      if (lastTypingPingRef.current !== 0) {
        lastTypingPingRef.current = 0
        sendTypingSignal(false)
      }
      return
    }
    const now = Date.now()
    if (now - lastTypingPingRef.current > 2000) {
      lastTypingPingRef.current = now
      sendTypingSignal(true)
    }
    typingTimerRef.current = window.setTimeout(() => {
      lastTypingPingRef.current = 0
      sendTypingSignal(false)
    }, 2800)
  }

  async function submitMessage() {
    if (sendingRef.current) return
    const body = draft.trim()
    if (!body) return
    if (body.length > 2000) {
      setSendError('Keep messages under 2000 characters.')
      return
    }
    setSendError(null)
    if (typingTimerRef.current !== null) window.clearTimeout(typingTimerRef.current)
    lastTypingPingRef.current = 0
    sendTypingSignal(false)

    sendingRef.current = true
    setSending(true)
    const tempId = `pending-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
    const optimistic: UiMessage = {
      id: tempId,
      role: myRole,
      body,
      createdAt: new Date().toISOString(),
      senderName: 'You',
      pending: true,
    }
    setMessages((previous) => [...previous, optimistic])
    setDraft('')

    try {
      const result =
        role === 'student'
          ? await sendStudentMessage({ data: { body } })
          : await sendTutorMessage({ data: { threadId, body } })
      if (!result.ok) {
        setMessages((previous) => previous.filter((message) => message.id !== tempId))
        setDraft(body)
        setSendError(result.error)
        return
      }
      const saved = result.data
      setMessages((previous) => mergeChatMessages(previous.filter((message) => message.id !== tempId), [{ ...saved }]))
      void queryClient.invalidateQueries({ queryKey: CHAT_NOTIFICATIONS_KEY })
    } catch {
      setMessages((previous) => previous.filter((message) => message.id !== tempId))
      setDraft(body)
      setSendError('Your message did not send. Check your connection and try again.')
    } finally {
      sendingRef.current = false
      setSending(false)
    }
  }

  const handleComposerKeyDown = (event: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== 'Enter' || event.shiftKey) return
    // Enter confirms an IME composition (e.g. Chinese/Japanese/Korean) instead of sending.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return
    event.preventDefault()
    void submitMessage()
  }

  const peerTyping = live.typing[peerRole]
  const peerPresence = live.presence[peerRole]
  const presenceText = chatPresenceLabel(peerPresence, peerTyping)

  return (
    <section
      className={cn(
        'flex flex-col overflow-hidden rounded-3xl border border-line bg-white shadow-panel',
        className,
      )}
    >
      <header className="flex items-center gap-3 bg-navy px-4 py-2.5 text-white sm:px-5">
        <span className="relative flex-none">
          <Avatar
            user={{
              id: peer.userId ?? 'peer',
              email: peer.email ?? 'tutor@mpacademy.co.za',
              username: peer.username ?? null,
              avatarUrl: peer.avatarUrl ?? null,
            }}
            size="md"
          />
          <span
            aria-hidden="true"
            className={cn(
              'absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-navy',
              peerPresence.online ? 'bg-online' : 'bg-white/30',
            )}
          />
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate font-display text-sm font-semibold text-white">
            {peer.name}
            {peer.subtitle ? (
              <span className="ml-2 font-sans text-xs font-normal text-white/55">{peer.subtitle}</span>
            ) : null}
          </p>
          <p
            className={cn(
              'truncate text-xs',
              peerTyping ? 'text-gold' : peerPresence.online ? 'text-online' : 'text-white/65',
            )}
          >
            {presenceText}
          </p>
        </div>
        <span className="hidden flex-none items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[0.68rem] font-medium text-white/80 sm:inline-flex">
          <span
            aria-hidden="true"
            className={cn('h-1.5 w-1.5 rounded-full', connected ? 'bg-online' : 'bg-gold')}
          />
          {connected ? 'Live' : 'Connecting'}
        </span>
      </header>

      <div className="relative flex-1">
        <div
          ref={scrollerRef}
          onScroll={handleScroll}
          role="log"
          aria-live="polite"
          aria-relevant="additions"
          aria-label={`Chat with ${peer.name}`}
          className="chat-wallpaper h-[min(62vh,540px)] min-h-[340px] overflow-y-auto px-3 py-4 sm:px-5"
        >
          {messages.length === 0 && !peerTyping ? (
            <div className="flex h-full flex-col items-center justify-center gap-2 px-6 text-center">
              <span className="inline-flex h-12 w-12 items-center justify-center rounded-full bg-white text-teal shadow-bubble">
                <MessageSquareText size={22} aria-hidden="true" />
              </span>
              <p className="font-display text-sm font-semibold text-navy">Say hello to {peer.name}</p>
              <p className="max-w-xs text-xs leading-relaxed text-chat-meta">
                {role === 'student'
                  ? 'Your assigned tutor sees messages here the moment you send them. Ask about a lesson, a past paper, or your study plan.'
                  : 'Start the conversation so this learner knows you are ready to help with their programme.'}
              </p>
            </div>
          ) : (
            <ol className="flex flex-col">
              {messages.map((message, index) => {
                const mine = message.role === myRole
                const previous = messages[index - 1]
                const showDay = !previous || chatDayKey(previous.createdAt) !== chatDayKey(message.createdAt)
                const grouped = !showDay && chatGroupWithPrevious(previous, message)
                const tick =
                  mine
                    ? chatTickState({
                        message,
                        myRole,
                        readState: live.readState,
                        presence: live.presence,
                      })
                    : null
                return (
                  <li key={message.id} className="list-none">
                    {showDay ? (
                      <div className="my-3 flex justify-center">
                        <span className="rounded-lg bg-white/85 px-3 py-1 text-[0.66rem] font-semibold uppercase tracking-[0.08em] text-chat-meta shadow-bubble">
                          {chatDayLabel(message.createdAt)}
                        </span>
                      </div>
                    ) : null}
                    <div
                      className={cn(
                        'flex',
                        mine ? 'justify-end' : 'justify-start',
                        grouped ? 'mt-1' : showDay ? '' : 'mt-2.5',
                      )}
                    >
                      <div
                        className={cn(
                          'max-w-[86%] rounded-2xl px-3 py-2 text-sm leading-relaxed text-ink shadow-bubble sm:max-w-[78%]',
                          mine ? 'rounded-tr-[5px] bg-chat-out' : 'rounded-tl-[5px] bg-chat-in',
                          message.pending ? 'opacity-70' : '',
                        )}
                      >
                        <div className="flex flex-wrap items-end gap-x-2 gap-y-0.5">
                          <span className="whitespace-pre-wrap break-words">{message.body}</span>
                          <span className="ml-auto inline-flex items-center gap-1 whitespace-nowrap text-[0.65rem] leading-none text-chat-meta">
                            <time dateTime={message.createdAt}>{chatTimeLabel(message.createdAt)}</time>
                            {tick ? <MessageTicks state={tick} /> : null}
                          </span>
                        </div>
                      </div>
                    </div>
                  </li>
                )
              })}
              {peerTyping ? (
                <li className="mt-2 flex list-none justify-start">
                  <div className="flex items-center gap-1.5 rounded-2xl rounded-tl-[5px] bg-chat-in px-4 py-3 shadow-bubble">
                    <span aria-hidden="true" className="chat-typing-dot h-1.5 w-1.5 rounded-full bg-chat-meta" />
                    <span aria-hidden="true" className="chat-typing-dot h-1.5 w-1.5 rounded-full bg-chat-meta" />
                    <span aria-hidden="true" className="chat-typing-dot h-1.5 w-1.5 rounded-full bg-chat-meta" />
                    <span className="sr-only">{peer.name} is typing…</span>
                  </div>
                </li>
              ) : null}
            </ol>
          )}
        </div>

        {!nearBottom || unseen > 0 ? (
          <button
            type="button"
            onClick={() => scrollToBottom()}
            className="absolute bottom-4 right-4 inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-3 py-2 text-xs font-semibold text-navy shadow-panel"
            aria-label="Jump to latest messages"
          >
            {unseen > 0 ? (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-teal px-1.5 text-[0.68rem] text-white">
                {unseen}
              </span>
            ) : null}
            <ChevronDown size={16} aria-hidden="true" />
            Latest
          </button>
        ) : null}
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault()
          void submitMessage()
        }}
        className="border-t border-line bg-mist px-3 py-3 sm:px-4"
      >
        {sendError ? (
          <p role="alert" className="mb-2 text-xs font-medium text-red">
            {sendError}
          </p>
        ) : null}
        <div className="flex items-end gap-2">
          <label htmlFor={`chat-composer-${threadId}`} className="sr-only">
            Message {peer.name}
          </label>
          <textarea
            id={`chat-composer-${threadId}`}
            ref={textareaRef}
            rows={1}
            value={draft}
            onChange={(event) => handleDraftChange(event.target.value)}
            onKeyDown={handleComposerKeyDown}
            placeholder="Type a message"
            maxLength={2000}
            className="max-h-[132px] min-h-11 flex-1 resize-none rounded-2xl border border-line bg-white px-4 py-2.5 text-sm leading-relaxed text-ink outline-none placeholder:text-chat-meta/80 focus:border-teal focus:ring-2 focus:ring-teal/20"
          />
          <button
            type="submit"
            disabled={!draft.trim() || sending}
            aria-label="Send message"
            className="inline-flex h-11 w-11 flex-none items-center justify-center rounded-full bg-teal text-white shadow-sm transition-colors hover:bg-teal-deep disabled:cursor-not-allowed disabled:bg-line disabled:text-chat-meta"
          >
            <Send size={18} aria-hidden="true" />
          </button>
        </div>
        <p className="mt-1.5 hidden text-[0.68rem] text-chat-meta sm:block">
          Enter to send · Shift + Enter for a new line
        </p>
      </form>
    </section>
  )
}

function MessageTicks({ state }: { state: ChatTickState }) {
  if (state === 'sending') {
    return (
      <>
        <Clock3 size={12} aria-hidden="true" />
        <span className="sr-only">Sending</span>
      </>
    )
  }
  if (state === 'sent') {
    return (
      <>
        <Check size={14} aria-hidden="true" />
        <span className="sr-only">Sent</span>
      </>
    )
  }
  return (
    <>
      <CheckCheck size={15} aria-hidden="true" className={state === 'read' ? 'text-chat-tick' : undefined} />
      <span className="sr-only">{state === 'read' ? 'Read' : 'Delivered'}</span>
    </>
  )
}
