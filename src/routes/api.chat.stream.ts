import { createFileRoute } from '@tanstack/react-router'
import { AppError } from '@/lib/errors'
import { waitForThreadActivity } from '@/server/chat-bus.server'
import {
  getChatStreamAccess,
  loadChatStreamSnapshot,
  loadNewChatMessages,
  readChatLiveState,
  type ChatLiveState,
} from '@/server/tutor.server'

const encoder = new TextEncoder()
const POLL_WINDOW_MS = 500
const HEARTBEAT_MS = 15000

function frame(event: string, data: unknown): Uint8Array {
  return encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
}

function sameJson(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b)
}

export const Route = createFileRoute('/api/chat/stream')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        let access: Awaited<ReturnType<typeof getChatStreamAccess>>
        try {
          const threadId = new URL(request.url).searchParams.get('threadId')
          access = await getChatStreamAccess(request, threadId)
        } catch (error) {
          if (error instanceof AppError) {
            const status =
              error.code === 'UNAUTHENTICATED' ? 401 : error.code === 'FORBIDDEN' ? 403 : error.code === 'NOT_FOUND' ? 404 : 400
            return Response.json({ ok: false, error: error.message }, { status })
          }
          console.error('[chat-stream] Could not authenticate stream:', error)
          return Response.json({ ok: false, error: 'Could not open the chat stream.' }, { status: 500 })
        }

        let closed = false
        const abort = new AbortController()

        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            const enqueue = (chunk: Uint8Array) => {
              if (closed) return
              try {
                controller.enqueue(chunk)
              } catch {
                closed = true
              }
            }
            request.signal.addEventListener('abort', () => {
              closed = true
              abort.abort()
            }, { once: true })

            try {
              const snapshot = await loadChatStreamSnapshot(access)
              enqueue(frame('state', snapshot))
              const newest = snapshot.messages[snapshot.messages.length - 1]
              let cursor: { createdAt: string; id: string } | null = newest
                ? { createdAt: newest.createdAt, id: newest.id }
                : null
              let lastLive: ChatLiveState = snapshot.live
              let lastWrite = Date.now()

              while (!closed) {
                await waitForThreadActivity(access.threadId, POLL_WINDOW_MS, abort.signal)
                if (closed) break
                const [fresh, live] = await Promise.all([
                  loadNewChatMessages(access.threadId, cursor),
                  readChatLiveState(access),
                ])
                const messagesChanged = fresh.length > 0
                const liveChanged = !sameJson(live, lastLive)
                if (messagesChanged) {
                  const newest = fresh[fresh.length - 1]!
                  cursor = { createdAt: newest.createdAt, id: newest.id }
                }
                if (messagesChanged || liveChanged) {
                  enqueue(frame('update', { messages: fresh, live }))
                  lastLive = live
                  lastWrite = Date.now()
                } else if (Date.now() - lastWrite >= HEARTBEAT_MS) {
                  enqueue(encoder.encode(': keep-alive\n\n'))
                  lastWrite = Date.now()
                }
              }
            } catch (error) {
              if (!closed) console.error('[chat-stream] Stream stopped unexpectedly:', error)
            } finally {
              closed = true
              try {
                controller.close()
              } catch {
                // The client already closed the connection.
              }
            }
          },
          cancel() {
            closed = true
            abort.abort()
          },
        })

        return new Response(stream, {
          headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            Connection: 'keep-alive',
            'X-Accel-Buffering': 'no',
          },
        })
      },
    },
  },
})
