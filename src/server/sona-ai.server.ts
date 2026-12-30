const OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions'
// OpenRouter tries each model in order and falls through when a free provider is busy or rate-limited.
const OPENROUTER_MODELS = [
  'particle-ai/particle-1:free',
  'nvidia/nemotron-3.5-lightning:free',
  'recursive/flint-v1.1:free',
]
const APP_TITLE = 'MP Academy Sona'
// A busy free provider can think for a long time before it sends visible text. Once this deadline
// passes without reply text, the stream is dropped and Sona answers with the built-in coach
// instead of leaving the learner watching the orbit loader.
const FIRST_CONTENT_TIMEOUT_MS = 60_000
const IDLE_TIMEOUT_MS = 45_000
const MAX_OUTPUT_TOKENS = 8192
const TEMPERATURE = 0.35

export type SonaAiChunk = { type: 'reasoning'; text: string } | { type: 'text'; text: string }

export type OpenRouterStreamEvent = SonaAiChunk | { type: 'done' } | { type: 'error'; message: string }

type OpenRouterStreamPayload = {
  choices?: { delta?: { content?: string | null; reasoning?: string | null } }[]
  error?: { message?: string }
}

export function parseOpenRouterStreamData(data: string): OpenRouterStreamEvent | null {
  const trimmed = data.trim()
  if (!trimmed) return null
  if (trimmed === '[DONE]') return { type: 'done' }

  let payload: unknown
  try {
    payload = JSON.parse(trimmed)
  } catch {
    return null
  }
  if (!payload || typeof payload !== 'object') return null

  const { choices, error } = payload as OpenRouterStreamPayload
  if (error) return { type: 'error', message: error.message ?? 'OpenRouter stream error' }

  const delta = choices?.[0]?.delta
  if (!delta) return null
  // Reasoning arrives first while the model thinks; only `content` is the learner-facing reply.
  if (typeof delta.content === 'string' && delta.content.length > 0) {
    return { type: 'text', text: delta.content }
  }
  if (typeof delta.reasoning === 'string' && delta.reasoning.length > 0) {
    return { type: 'reasoning', text: delta.reasoning }
  }
  return null
}

function readSseLine(line: string): OpenRouterStreamEvent | null {
  // OpenRouter also sends `: OPENROUTER PROCESSING` keep-alive comments and blank separators.
  if (!line.startsWith('data:')) return null
  return parseOpenRouterStreamData(line.slice(5))
}

export async function* streamSonaReply(
  system: string,
  question: string,
  signal?: AbortSignal,
): AsyncGenerator<SonaAiChunk> {
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) {
    console.error('[sona] OPENROUTER_API_KEY is not set; using built-in coach.')
    return
  }

  const upstream = new AbortController()
  let idleTimer: ReturnType<typeof setTimeout> | undefined
  let firstContentTimer: ReturnType<typeof setTimeout> | undefined
  let timedOut = false
  let sawReplyText = false
  const abortForTimeout = () => {
    timedOut = true
    upstream.abort()
  }
  const armIdleTimeout = () => {
    clearTimeout(idleTimer)
    idleTimer = setTimeout(abortForTimeout, IDLE_TIMEOUT_MS)
  }
  const abortFromCaller = () => upstream.abort()
  if (signal?.aborted) upstream.abort()
  else signal?.addEventListener('abort', abortFromCaller, { once: true })

  let reader: ReadableStreamDefaultReader<Uint8Array> | undefined
  firstContentTimer = setTimeout(abortForTimeout, FIRST_CONTENT_TIMEOUT_MS)
  try {
    const response = await fetch(OPENROUTER_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        Accept: 'text/event-stream',
        'X-Title': APP_TITLE,
      },
      body: JSON.stringify({
        models: OPENROUTER_MODELS,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: question },
        ],
        max_tokens: MAX_OUTPUT_TOKENS,
        temperature: TEMPERATURE,
        stream: true,
      }),
      signal: upstream.signal,
    })

    if (!response.ok || !response.body) {
      const detail = await response.text().catch(() => '')
      console.error(
        `[sona] OpenRouter responded ${response.status}; using built-in coach:`,
        detail.slice(0, 300),
      )
      return
    }

    reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''

    const markProgress = (event: OpenRouterStreamEvent) => {
      if (event.type === 'text' && !sawReplyText) {
        sawReplyText = true
        clearTimeout(firstContentTimer)
      }
      if (sawReplyText) armIdleTimeout()
    }

    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      buffer += decoder.decode(value, { stream: true })

      let lineEnd = buffer.indexOf('\n')
      while (lineEnd !== -1) {
        const line = buffer.slice(0, lineEnd).replace(/\r$/, '')
        buffer = buffer.slice(lineEnd + 1)
        const event = readSseLine(line)
        if (event?.type === 'done') return
        if (event?.type === 'error') {
          console.error(`[sona] OpenRouter stream error; finishing reply: ${event.message}`)
          return
        }
        if (event) {
          markProgress(event)
          yield event
        }
        lineEnd = buffer.indexOf('\n')
      }
    }

    const tail = readSseLine(buffer.trim())
    if (tail && (tail.type === 'text' || tail.type === 'reasoning')) {
      markProgress(tail)
      yield tail
    }
  } catch (error) {
    if (!signal?.aborted && !timedOut) {
      console.error(
        '[sona] OpenRouter stream failed; using built-in coach:',
        error instanceof Error ? error.message : error,
      )
    }
  } finally {
    clearTimeout(idleTimer)
    clearTimeout(firstContentTimer)
    signal?.removeEventListener('abort', abortFromCaller)
    // Release the upstream connection when the caller stops reading early.
    if (reader) await reader.cancel().catch(() => {})
  }
}
