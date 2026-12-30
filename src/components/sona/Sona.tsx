import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import { MessageCircle, RotateCcw, Send, Sparkles, Square, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { MarkdownContent } from '@/components/MarkdownContent'
import { Button } from '@/components/ui/Button'
import { SUBJECT_SLUGS, type SubjectSlug } from '@/lib/constants'
import { EASE_ROUTE } from '@/lib/motion'
import { useHydrated } from '@/lib/useHydrated'
import { cn } from '@/lib/utils'
import { getSessionFn } from '@/server/auth.functions'

type ChatMessage = {
  id: string
  role: 'user' | 'assistant'
  content: string
  mode?: 'ai' | 'coach'
  stopped?: boolean
  stoppedAfterSeconds?: number
  replyTo?: string
}

let messageCounter = 0

function nextMessageId(prefix: 'u' | 'a') {
  messageCounter += 1
  return `${prefix}-${Date.now()}-${messageCounter}`
}

type SonaStreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'reply'; mode: 'ai' | 'coach'; text: string }
  | { type: 'done'; mode: 'ai' | 'coach' }

async function readSonaStream(
  body: ReadableStream<Uint8Array>,
  onEvent: (event: SonaStreamEvent) => void,
  signal?: AbortSignal,
) {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = ''
  try {
    while (true) {
      if (signal?.aborted) break
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })
      let boundary = buffer.indexOf('\n\n')
      while (boundary !== -1) {
        const frame = buffer.slice(0, boundary)
        buffer = buffer.slice(boundary + 2)
        const data = frame
          .split('\n')
          .filter((line) => line.startsWith('data:'))
          .map((line) => line.slice(5).trimStart())
          .join('\n')
        if (data) {
          try {
            onEvent(JSON.parse(data) as SonaStreamEvent)
          } catch {
            // Ignore a frame that is not valid JSON rather than abandoning the reply.
          }
        }
        boundary = buffer.indexOf('\n\n')
      }
    }
  } finally {
    if (signal?.aborted) {
      await reader.cancel().catch(() => {})
    }
    reader.releaseLock()
  }
}

const STARTERS = [
  'Explain photosynthesis in simple steps',
  'How do I start a trigonometry identity?',
  'I keep mixing up momentum and impulse',
]

const WELCOME: ChatMessage = {
  id: 'welcome',
  role: 'assistant',
  content:
    'Hi, I’m Sona, your MP Academy study coach. I can help you understand a concept, choose a method, or work through a tricky step in Mathematics, Physics or Life Sciences. What are you working on?',
}

function formatElapsed(totalSeconds: number) {
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return minutes > 0 ? `${minutes}:${String(seconds).padStart(2, '0')}` : `${seconds}s`
}

const ORBIT_PATH = 'M3,18 A15,10.5 0 1,1 33,18 A15,10.5 0 1,1 3,18'

function SonaThinkingIndicator() {
  const [seconds, setSeconds] = useState(0)
  const reduceMotion = useReducedMotion()

  useEffect(() => {
    const startedAt = Date.now()
    const timer = window.setInterval(() => {
      setSeconds(Math.floor((Date.now() - startedAt) / 1000))
    }, 250)
    return () => window.clearInterval(timer)
  }, [])

  return (
    <motion.div
      className="flex justify-start"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.2, ease: EASE_ROUTE }}
    >
      <div
        className="flex items-center gap-3 border border-line bg-white px-3.5 py-3"
        role="status"
        aria-label="Sona is thinking"
      >
        <span className="relative flex h-10 w-10 flex-none items-center justify-center" aria-hidden="true">
          <svg viewBox="0 0 36 36" className="absolute inset-0 h-full w-full" fill="none">
            <ellipse cx="18" cy="18" rx="15" ry="10.5" className="stroke-line" strokeWidth="1" strokeDasharray="2 3" />
            <ellipse cx="18" cy="18" rx="10" ry="6.5" className="stroke-gold/40" strokeWidth="0.75" />
            <circle cx="18" cy="18" r="4.5" className="fill-teal/15" />
            {reduceMotion ? (
              <>
                <circle cx="33" cy="18" r="2.6" className="fill-teal-deep" />
                <circle cx="3" cy="18" r="2" className="fill-gold" />
              </>
            ) : (
              <>
                <circle r="2.6" className="fill-teal-deep">
                  <animateMotion dur="2.6s" repeatCount="indefinite" path={ORBIT_PATH} />
                </circle>
                <circle r="2" className="fill-gold">
                  <animateMotion
                    dur="3.8s"
                    repeatCount="indefinite"
                    path={ORBIT_PATH}
                    keyPoints="1;0"
                    keyTimes="0;1"
                    calcMode="linear"
                  />
                </circle>
              </>
            )}
          </svg>
          <Sparkles size={11} className="relative text-teal-deep" aria-hidden="true" />
        </span>
        <span className="min-w-0" aria-hidden="true">
          <span className="block text-[0.72rem] font-semibold leading-snug text-navy">
            Sona is building a full explanation…
          </span>
          <span className="mt-0.5 block text-[0.66rem] leading-snug text-[#63798b]">
            Concept, method, worked example and a check question
          </span>
        </span>
        <span
          className="ml-1 min-w-[2.2rem] flex-none text-right text-[0.7rem] font-semibold tabular-nums text-teal-deep"
          aria-hidden="true"
        >
          {formatElapsed(seconds)}
        </span>
      </div>
    </motion.div>
  )
}

function Sona() {
  const fetchSession = useServerFn(getSessionFn)
  const { data: user } = useQuery({ queryKey: ['session'], queryFn: () => fetchSession(), staleTime: 0 })

  const hydrated = useHydrated()
  const [open, setOpen] = useState(false)
  const [messages, setMessages] = useState<ChatMessage[]>([WELCOME])
  const [input, setInput] = useState('')
  const [pending, setPending] = useState(false)
  const [streamingId, setStreamingId] = useState<string | null>(null)
  const [subject, setSubject] = useState<SubjectSlug | 'general'>('general')
  const [error, setError] = useState<string | null>(null)

  const launcherRef = useRef<HTMLButtonElement>(null)
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const listRef = useRef<HTMLDivElement>(null)
  const abortRef = useRef<AbortController | null>(null)

  const isStudent = user?.role === 'student'

  const openPanel = useCallback(() => {
    setOpen(true)
    setError(null)
  }, [])

  const stopReply = useCallback(() => {
    abortRef.current?.abort()
  }, [])

  useEffect(() => () => abortRef.current?.abort(), [])

  const closePanel = useCallback(() => {
    setOpen(false)
    window.setTimeout(() => launcherRef.current?.focus(), 0)
  }, [])

  useEffect(() => {
    const handler = () => openPanel()
    window.addEventListener('mp:open-sona', handler)
    return () => window.removeEventListener('mp:open-sona', handler)
  }, [openPanel])

  useEffect(() => {
    if (!open) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closePanel()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [open, closePanel])

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages, pending, open])

  async function sendMessage(raw: string, options?: { retryOfId?: string }) {
    if (pending) return
    const retryTarget = options?.retryOfId
      ? messages.find((message) => message.id === options.retryOfId)
      : undefined
    const text = (retryTarget?.replyTo ?? raw).trim()
    if (!text) return

    setError(null)
    const assistantId = nextMessageId('a')
    const controller = new AbortController()
    abortRef.current = controller
    if (retryTarget) {
      const retryLatest = messages[messages.length - 1]?.id === retryTarget.id
      setMessages((current) => {
        if (retryLatest) return current.filter((message) => message.id !== retryTarget.id)
        return [...current, { id: nextMessageId('u'), role: 'user', content: text }]
      })
    } else {
      setInput('')
      setMessages((current) => [...current, { id: nextMessageId('u'), role: 'user', content: text }])
    }
    setPending(true)
    setStreamingId(null)
    const startedAt = Date.now()
    let settled = false
    try {
      const response = await fetch('/api/sona', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ message: text, subject }),
        signal: controller.signal,
      })
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as { error?: string } | null
        settled = true
        setMessages((current) => [
          ...current,
          {
            id: assistantId,
            role: 'assistant',
            content: payload?.error ?? 'Sona could not reply just now. Please try again.',
            replyTo: text,
          },
        ])
        return
      }
      if (!response.body) throw new Error('Sona reply stream was empty.')
      await readSonaStream(
        response.body,
        (event) => {
          if (event.type === 'delta') {
            setStreamingId((current) => current ?? assistantId)
            setMessages((current) => {
              if (current.some((message) => message.id === assistantId)) {
                return current.map((message) =>
                  message.id === assistantId ? { ...message, content: message.content + event.text } : message,
                )
              }
              return [...current, { id: assistantId, role: 'assistant', content: event.text, mode: 'ai' }]
            })
          } else if (event.type === 'reply') {
            settled = true
            setMessages((current) => [
              ...current,
              { id: assistantId, role: 'assistant', content: event.text, mode: event.mode, replyTo: text },
            ])
          } else {
            settled = true
          }
        },
        controller.signal,
      )
    } catch {
      if (controller.signal.aborted) {
        if (!settled) {
          const stoppedAfterSeconds = Math.max(0, Math.floor((Date.now() - startedAt) / 1000))
          setMessages((current) => {
            if (current.some((message) => message.id === assistantId)) {
              return current.map((message) =>
                message.id === assistantId
                  ? { ...message, stopped: true, stoppedAfterSeconds, replyTo: text }
                  : message,
              )
            }
            return [
              ...current,
              {
                id: assistantId,
                role: 'assistant',
                content: '',
                mode: 'ai',
                stopped: true,
                stoppedAfterSeconds,
                replyTo: text,
              },
            ]
          })
        }
      } else {
        setError('Sona could not reply just now. Check your connection and try again.')
      }
    } finally {
      if (abortRef.current === controller) abortRef.current = null
      setPending(false)
      setStreamingId(null)
    }
  }

  function retryReply(message: ChatMessage) {
    if (!message.replyTo) return
    void sendMessage(message.replyTo, { retryOfId: message.id })
  }

  const lastMessage = messages[messages.length - 1]
  const showingCoachFallback = lastMessage?.role === 'assistant' && lastMessage.mode === 'coach'

  if (!hydrated || !isStudent) return null

  return (
    <>
      <AnimatePresence>
        {!open && (
          <motion.button
            key="sona-launcher"
            ref={launcherRef}
            type="button"
            onClick={openPanel}
            initial={{ opacity: 0, y: 12, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.96 }}
            transition={{ duration: 0.24, ease: EASE_ROUTE }}
            className="btn btn-primary fixed bottom-5 right-5 z-40 shadow-[0_16px_40px_-16px_rgba(13,35,64,0.65)] sm:bottom-6 sm:right-6"
            aria-haspopup="dialog"
            aria-expanded={open}
          >
            <Sparkles size={16} className="flex-none text-gold" aria-hidden="true" />
            <span>Sona · Study coach</span>
            <span className="btn-chevron" aria-hidden="true">→</span>
          </motion.button>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {open && (
        <motion.div
          key="sona-panel-wrap"
          className="fixed inset-x-3 bottom-3 z-50 sm:inset-x-auto sm:bottom-6 sm:right-6 sm:w-[398px]"
          initial={{ opacity: 0, y: 24, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 18, scale: 0.98 }}
          transition={{ duration: 0.28, ease: EASE_ROUTE }}
        >
          <section
            id="sona-panel"
            role="dialog"
            aria-modal="false"
            aria-labelledby="sona-title"
            className="flex h-[min(620px,78dvh)] flex-col overflow-hidden border border-line border-t-4 border-t-gold bg-white shadow-[0_30px_70px_-24px_rgba(8,26,48,0.7)]"
          >
            <header className="flex items-center justify-between gap-3 bg-navy px-4 py-3.5 text-white">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-9 w-9 flex-none items-center justify-center border border-gold/70 bg-white/5 text-gold">
                  <MessageCircle size={18} aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <h2 id="sona-title" className="font-display text-[0.95rem] font-semibold leading-none text-white">Sona</h2>
                  <p className="mt-1 text-[0.66rem] font-semibold uppercase tracking-[0.14em] text-white/50">Study coach · Grades 10–12</p>
                </div>
              </div>
              <button type="button" className="btn-icon h-9 w-9" aria-label="Close Sona" onClick={closePanel}>
                <X size={17} aria-hidden="true" />
              </button>
            </header>

            <div className="flex items-center justify-between gap-3 border-b border-line bg-white px-4 py-2.5">
              <label htmlFor="sona-subject" className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-[#63798b]">
                Subject
              </label>
              <select
                id="sona-subject"
                value={subject}
                onChange={(event) => setSubject(event.target.value as SubjectSlug | 'general')}
                className="border border-line bg-white px-2 py-1.5 text-xs font-medium text-navy focus:border-teal focus:outline-none"
              >
                <option value="general">General study help</option>
                {SUBJECT_SLUGS.map((slug) => (
                  <option key={slug} value={slug}>
                    {slug === 'mathematics' ? 'Mathematics' : slug === 'physics' ? 'Physics' : 'Life Sciences'}
                  </option>
                ))}
              </select>
            </div>

            {showingCoachFallback && (
              <p className="border-b border-gold/40 bg-[#fdf5e4] px-4 py-2 text-[0.7rem] leading-relaxed text-[#624913]" role="status">
                Study-coach mode: the AI tutor is unavailable right now, so Sona is using her built-in coaching routines.
              </p>
            )}

            <div
              ref={listRef}
              role="log"
              aria-live="polite"
              aria-relevant="additions"
              aria-busy={pending}
              aria-label="Conversation with Sona"
              className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-paper p-4"
            >
              {messages.map((message) => {
                const streaming = pending && message.id === streamingId
                const isAiReply = message.role === 'assistant' && message.mode === 'ai'
                return (
                  <motion.div
                    key={message.id}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.22, ease: EASE_ROUTE }}
                    className={message.role === 'user' ? 'flex justify-end' : 'flex justify-start'}
                  >
                    <div
                      className={
                        message.role === 'user'
                          ? 'max-w-[86%] bg-navy px-3.5 py-2.5 text-[0.86rem] leading-relaxed text-white'
                          : 'max-w-[94%] min-w-0 border border-line bg-white px-3.5 py-3 text-[0.86rem] leading-relaxed text-ink'
                      }
                    >
                      {message.role === 'assistant' && (
                        <div className="mb-1.5 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 font-display text-[0.64rem] font-semibold uppercase tracking-[0.14em] text-teal-deep">
                              <Sparkles size={11} aria-hidden="true" />
                              {message.mode === 'ai' ? 'Sona · AI' : 'Sona'}
                            </p>
                            {message.stopped && (
                              <p className="mt-0.5 text-[0.68rem] font-medium leading-snug text-[#63798b]">
                                Stopped after {formatElapsed(message.stoppedAfterSeconds ?? 0)}
                              </p>
                            )}
                          </div>
                          {message.stopped && (
                            <button
                              type="button"
                              onClick={() => retryReply(message)}
                              disabled={pending}
                              aria-label={
                                message.replyTo
                                  ? `Retry Sona's reply to: ${message.replyTo}`
                                  : "Retry Sona's reply"
                              }
                              className="-mr-1 -mt-1 inline-flex min-h-7 flex-none items-center gap-1 border border-line bg-white px-2 py-1 text-[0.68rem] font-semibold text-teal-deep transition-colors hover:border-teal hover:bg-teal hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                            >
                              <RotateCcw size={11} aria-hidden="true" />
                              Retry
                            </button>
                          )}
                        </div>
                      )}
                      {isAiReply ? (
                        message.content ? (
                          <div className={cn('sona-markdown', streaming && 'is-streaming')}>
                            <MarkdownContent content={message.content} />
                          </div>
                        ) : message.stopped ? (
                          <p className="text-[0.8rem] leading-relaxed text-[#63798b]">
                            No reply text arrived before you stopped it.
                          </p>
                        ) : null
                      ) : (
                        <p className="whitespace-pre-wrap break-words">{message.content}</p>
                      )}
                    </div>
                  </motion.div>
                )
              })}

              {messages.length === 1 && !pending && (
                <div className="pt-1">
                  <p className="text-[0.68rem] font-semibold uppercase tracking-[0.12em] text-[#6a7f91]">Try asking</p>
                  <div className="mt-2 flex flex-col gap-2">
                    {STARTERS.map((starter) => (
                      <button
                        key={starter}
                        type="button"
                        onClick={() => void sendMessage(starter)}
                        className="border border-b-[3px] border-line border-b-gold bg-white px-3 py-2 text-left text-[0.8rem] font-medium text-navy transition-colors hover:border-teal hover:bg-teal hover:text-white"
                      >
                        {starter}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {pending && !streamingId && <SonaThinkingIndicator />}
            </div>

            {error && (
              <p className="border-t border-red/25 bg-[#fbeeed] px-4 py-2 text-xs font-medium leading-relaxed text-[#7b1c16]" role="alert">
                {error}
              </p>
            )}

            <form
              className="border-t border-line bg-white p-3"
              onSubmit={(event) => {
                event.preventDefault()
                void sendMessage(input)
              }}
            >
              <label htmlFor="sona-message" className="sr-only">Ask Sona a study question</label>
              <div className="flex items-end gap-2">
                <textarea
                  ref={inputRef}
                  id="sona-message"
                  rows={2}
                  maxLength={1200}
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== 'Enter' || event.shiftKey) return
                    if (event.nativeEvent.isComposing || event.keyCode === 229) return
                    event.preventDefault()
                    void sendMessage(input)
                  }}
                  placeholder="Ask about a concept, method or step…"
                  className="field-textarea min-h-[54px] flex-1 resize-none px-3 py-2 text-sm"
                />
                {pending ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    chevron={false}
                    className="h-[54px] flex-none"
                    aria-label="Stop Sona's reply"
                    onClick={stopReply}
                  >
                    <span className="flex items-center gap-1.5">
                      <Square size={12} fill="currentColor" aria-hidden="true" />
                      Stop
                    </span>
                  </Button>
                ) : (
                  <Button type="submit" size="sm" className="h-[54px] flex-none" disabled={!input.trim()}>
                    <span className="sr-only sm:not-sr-only">Send</span>
                    <Send size={15} aria-hidden="true" />
                  </Button>
                )}
              </div>
              <p className="mt-2 text-[0.66rem] leading-relaxed text-[#708596]">
                Sona gives study guidance, not official marking. AI replies stream in as Sona writes them and can take a minute to start. Stop keeps the partial reply so you can retry. Sona is paused while any assessment is open. Enter sends · Shift + Enter adds a line.
              </p>
            </form>
          </section>
        </motion.div>
        )}
      </AnimatePresence>
    </>
  )
}

export { Sona }
