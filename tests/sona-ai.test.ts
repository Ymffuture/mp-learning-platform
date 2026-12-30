import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseOpenRouterStreamData, streamSonaReply, type SonaAiChunk } from '@/server/sona-ai.server'

const originalKey = process.env.OPENROUTER_API_KEY

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  if (originalKey === undefined) delete process.env.OPENROUTER_API_KEY
  else process.env.OPENROUTER_API_KEY = originalKey
})

function sseResponse(frames: string[]): Response {
  return new Response(frames.join('\n\n') + '\n\n', {
    status: 200,
    headers: { 'Content-Type': 'text/event-stream' },
  })
}

function sseFrame(payload: unknown): string {
  return `data: ${JSON.stringify(payload)}`
}

async function collect(generator: AsyncGenerator<SonaAiChunk>): Promise<SonaAiChunk[]> {
  const chunks: SonaAiChunk[] = []
  for await (const chunk of generator) chunks.push(chunk)
  return chunks
}

describe('parseOpenRouterStreamData', () => {
  it('returns content deltas as reply text', () => {
    expect(parseOpenRouterStreamData('{"choices":[{"delta":{"content":"Factorise "}}]}')).toEqual({
      type: 'text',
      text: 'Factorise ',
    })
  })

  it('returns reasoning deltas separately from the reply', () => {
    expect(parseOpenRouterStreamData('{"choices":[{"delta":{"reasoning":"Checking the steps"}}]}')).toEqual({
      type: 'reasoning',
      text: 'Checking the steps',
    })
  })

  it('signals the end of the stream on [DONE]', () => {
    expect(parseOpenRouterStreamData('[DONE]')).toEqual({ type: 'done' })
  })

  it('surfaces error payloads', () => {
    expect(parseOpenRouterStreamData('{"error":{"message":"Rate limit exceeded"}}')).toEqual({
      type: 'error',
      message: 'Rate limit exceeded',
    })
  })

  it('returns null for malformed, empty or non-content deltas', () => {
    expect(parseOpenRouterStreamData('')).toBeNull()
    expect(parseOpenRouterStreamData('not json')).toBeNull()
    expect(parseOpenRouterStreamData('null')).toBeNull()
    expect(parseOpenRouterStreamData('{"choices":[]}')).toBeNull()
    expect(parseOpenRouterStreamData('{"choices":[{"delta":{"role":"assistant","content":""}}]}')).toBeNull()
  })
})

describe('streamSonaReply', () => {
  it('requests streamed completions and yields reasoning then reply chunks until [DONE]', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    const fetchMock = vi.fn().mockResolvedValue(
      sseResponse([
        ': OPENROUTER PROCESSING',
        sseFrame({ choices: [{ delta: { reasoning: 'Thinking about the power rule' } }] }),
        sseFrame({ choices: [{ delta: { content: 'The derivative ' } }] }),
        sseFrame({ choices: [{ delta: { content: 'is 6x − 4.' } }] }),
        'data: [DONE]',
        sseFrame({ choices: [{ delta: { content: 'after done' } }] }),
      ]),
    )
    vi.stubGlobal('fetch', fetchMock)

    const chunks = await collect(streamSonaReply('You are Sona.', "Learner's question: How do I differentiate?"))

    expect(chunks).toEqual([
      { type: 'reasoning', text: 'Thinking about the power rule' },
      { type: 'text', text: 'The derivative ' },
      { type: 'text', text: 'is 6x − 4.' },
    ])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions')
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-key')
    const body = JSON.parse(init.body as string)
    expect(Array.isArray(body.models)).toBe(true)
    expect(body.models).toContain('recursive/flint-v1.1:free')
    expect(body.stream).toBe(true)
    expect(body.max_tokens).toBe(8192)
    expect(body.messages).toEqual([
      { role: 'system', content: 'You are Sona.' },
      { role: 'user', content: "Learner's question: How do I differentiate?" },
    ])
  })

  it('reassembles SSE frames split across network chunks', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    const parts = [
      'data: {"choices":[{"delta":{"content":"Hello"}}]}\n',
      '\ndata: {"choices":[{"delta":{"content":" there"}}]}\n\ndata: [DONE]\n\n',
    ]
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        const encoder = new TextEncoder()
        for (const part of parts) controller.enqueue(encoder.encode(part))
        controller.close()
      },
    })
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status: 200 })))

    const chunks = await collect(streamSonaReply('You are Sona.', 'Question'))

    expect(chunks).toEqual([
      { type: 'text', text: 'Hello' },
      { type: 'text', text: ' there' },
    ])
  })

  it('yields no reply text when the model only streams reasoning', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        sseResponse([
          sseFrame({ choices: [{ delta: { reasoning: 'thinking' } }] }),
          sseFrame({ choices: [{ delta: {}, finish_reason: 'length' }] }),
          'data: [DONE]',
        ]),
      ),
    )

    const chunks = await collect(streamSonaReply('You are Sona.', 'Question'))

    expect(chunks.filter((chunk) => chunk.type === 'text')).toEqual([])
  })

  it('yields nothing without calling OpenRouter when the API key is missing', async () => {
    delete process.env.OPENROUTER_API_KEY
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(await collect(streamSonaReply('You are Sona.', 'Question'))).toEqual([])
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('yields nothing when OpenRouter answers with an error status', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"error":{"message":"rate limited"}}', { status: 429 })))

    expect(await collect(streamSonaReply('You are Sona.', 'Question'))).toEqual([])
    expect(console.error).toHaveBeenCalled()
  })

  it('yields nothing when the network request fails', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')))

    expect(await collect(streamSonaReply('You are Sona.', 'Question'))).toEqual([])
  })
})
