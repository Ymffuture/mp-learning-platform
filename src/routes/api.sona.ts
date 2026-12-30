import { createFileRoute } from '@tanstack/react-router'
import { AppError } from '@/lib/errors'
import { sonaMessageSchema } from '@/lib/schemas'
import { streamSonaReply } from '@/server/sona-ai.server'
import { prepareSona, type SonaPreparation } from '@/server/sona.server'

type SonaStreamEvent =
  | { type: 'delta'; text: string }
  | { type: 'reply'; mode: 'ai' | 'coach'; text: string }
  | { type: 'done'; mode: 'ai' | 'coach' }

const encoder = new TextEncoder()

// Mirrors the CSRF check TanStack Start applies to server functions, which does not cover route handlers.
function isSameOriginRequest(request: Request): boolean {
  const fetchSite = request.headers.get('sec-fetch-site')
  if (fetchSite !== null) return fetchSite === 'same-origin'
  const origin = request.headers.get('origin')
  if (origin !== null) return origin === new URL(request.url).origin
  const referer = request.headers.get('referer')
  if (!referer) return false
  try {
    return new URL(referer).origin === new URL(request.url).origin
  } catch {
    return false
  }
}

function prepareErrorResponse(error: unknown): Response {
  if (error instanceof AppError) {
    const status =
      error.code === 'UNAUTHENTICATED'
        ? 401
        : error.code === 'RATE_LIMITED'
          ? 429
          : error.code === 'STUDENT_ONLY' || error.code === 'FORBIDDEN'
            ? 403
            : 500
    if (status !== 500) return Response.json({ ok: false, error: error.message, code: error.code }, { status })
  }
  console.error('[sona] Request failed:', error)
  return Response.json({ ok: false, error: 'Sona could not reply just now. Please try again.' }, { status: 500 })
}

export const Route = createFileRoute('/api/sona')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!isSameOriginRequest(request)) {
          return Response.json({ ok: false, error: 'This request was blocked for your security.' }, { status: 403 })
        }

        let body: unknown
        try {
          body = await request.json()
        } catch {
          return Response.json({ ok: false, error: 'Send your question as JSON.' }, { status: 400 })
        }
        const parsed = sonaMessageSchema.safeParse(body)
        if (!parsed.success) {
          return Response.json(
            { ok: false, error: parsed.error.issues[0]?.message ?? 'Ask a question first.' },
            { status: 400 },
          )
        }

        let prepared: SonaPreparation
        try {
          prepared = await prepareSona(parsed.data)
        } catch (error) {
          return prepareErrorResponse(error)
        }

        const abort = new AbortController()
        if (request.signal.aborted) abort.abort()
        else request.signal.addEventListener('abort', () => abort.abort(), { once: true })

        let closed = false
        const stream = new ReadableStream<Uint8Array>({
          async start(controller) {
            const send = (event: SonaStreamEvent) => {
              if (closed) return
              controller.enqueue(encoder.encode(`data: ${JSON.stringify(event)}\n\n`))
            }
            const finish = () => {
              if (closed) return
              closed = true
              controller.close()
            }

            if (prepared.locked) {
              send({ type: 'reply', mode: 'coach', text: prepared.reply })
              send({ type: 'done', mode: 'coach' })
              finish()
              return
            }

            let streamed = false
            try {
              for await (const chunk of streamSonaReply(prepared.systemPrompt, prepared.question, abort.signal)) {
                if (chunk.type !== 'text') continue
                streamed = true
                send({ type: 'delta', text: chunk.text })
              }
            } catch (error) {
              console.error('[sona] Stream interrupted:', error)
            }

            if (!abort.signal.aborted) {
              if (streamed) {
                send({ type: 'done', mode: 'ai' })
              } else {
                send({ type: 'reply', mode: 'coach', text: prepared.fallback })
                send({ type: 'done', mode: 'coach' })
              }
            }
            finish()
          },
          cancel() {
            closed = true
            abort.abort()
          },
        })

        return new Response(stream, {
          status: 200,
          headers: {
            'Content-Type': 'text/event-stream; charset=utf-8',
            'Cache-Control': 'no-cache, no-transform',
            'X-Accel-Buffering': 'no',
            'X-Content-Type-Options': 'nosniff',
          },
        })
      },
    },
  },
})
