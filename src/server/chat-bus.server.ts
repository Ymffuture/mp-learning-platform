type ChatRole = 'student' | 'tutor'

type Waiter = { threadId: string; resolve: () => void }

type TypingEntry = Record<ChatRole, number>

type BusState = {
  waiters: Set<Waiter>
  typing: Map<string, TypingEntry>
}

const globalStore = globalThis as unknown as { __mpChatBus?: BusState }

const bus: BusState = (globalStore.__mpChatBus ??= { waiters: new Set(), typing: new Map() })

// A typing flag expires on its own so a dropped connection cannot leave "typing" stuck on.
const TYPING_TTL_MS = 5000

/** Wakes every open stream for a thread so new messages reach the other side immediately. */
export function notifyThread(threadId: string): void {
  for (const waiter of [...bus.waiters]) {
    if (waiter.threadId === threadId) waiter.resolve()
  }
}

/** Resolves when the thread is notified, when the timeout elapses, or when the request aborts. */
export function waitForThreadActivity(threadId: string, timeoutMs: number, signal?: AbortSignal): Promise<void> {
  if (signal?.aborted) return Promise.resolve()
  return new Promise((resolve) => {
    let settled = false
    let timer: ReturnType<typeof setTimeout>
    const finish = () => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', finish)
      bus.waiters.delete(waiter)
      resolve()
    }
    const waiter: Waiter = { threadId, resolve: finish }
    timer = setTimeout(finish, timeoutMs)
    bus.waiters.add(waiter)
    signal?.addEventListener('abort', finish, { once: true })
  })
}

export function setTypingState(threadId: string, role: ChatRole, typing: boolean): void {
  const entry = bus.typing.get(threadId) ?? { student: 0, tutor: 0 }
  entry[role] = typing ? Date.now() : 0
  bus.typing.set(threadId, entry)
  notifyThread(threadId)
}

export function getTypingState(threadId: string): Record<ChatRole, boolean> {
  const entry = bus.typing.get(threadId)
  const now = Date.now()
  return {
    student: Boolean(entry && entry.student > 0 && now - entry.student < TYPING_TTL_MS),
    tutor: Boolean(entry && entry.tutor > 0 && now - entry.tutor < TYPING_TTL_MS),
  }
}
