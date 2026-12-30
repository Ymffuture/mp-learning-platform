import { afterEach, describe, expect, it, vi } from 'vitest'
import { parseOpenRouterReply, requestSonaReply } from '@/server/sona-ai.server'

const originalKey = process.env.OPENROUTER_API_KEY

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  if (originalKey === undefined) delete process.env.OPENROUTER_API_KEY
  else process.env.OPENROUTER_API_KEY = originalKey
})

describe('parseOpenRouterReply', () => {
  it('returns the trimmed final message content', () => {
    expect(parseOpenRouterReply({ choices: [{ message: { content: '  Factorise first.  ' } }] })).toBe('Factorise first.')
  })

  it('returns null when the model only produced hidden reasoning', () => {
    expect(
      parseOpenRouterReply({ choices: [{ finish_reason: 'length', message: { content: null, reasoning: 'thinking...' } }] }),
    ).toBeNull()
  })

  it('returns null for error payloads', () => {
    expect(parseOpenRouterReply({ error: { message: 'Rate limit exceeded' } })).toBeNull()
  })

  it('returns null for malformed payloads', () => {
    expect(parseOpenRouterReply(null)).toBeNull()
    expect(parseOpenRouterReply('ready')).toBeNull()
    expect(parseOpenRouterReply({ choices: [] })).toBeNull()
  })
})

describe('requestSonaReply', () => {
  it('posts the question to OpenRouter with the configured model and returns the reply', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    const fetchMock = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ choices: [{ message: { content: 'Start by writing the formula.' } }] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
    vi.stubGlobal('fetch', fetchMock)

    const reply = await requestSonaReply('You are Sona.', "Learner's question: How do I start?")

    expect(reply).toBe('Start by writing the formula.')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit]
    expect(url).toBe('https://openrouter.ai/api/v1/chat/completions')
    expect(init.method).toBe('POST')
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer test-key')
    const body = JSON.parse(init.body as string)
    expect(body.model).toBe('recursive/flint-v1.1:free')
    expect(body.messages).toEqual([
      { role: 'system', content: 'You are Sona.' },
      { role: 'user', content: "Learner's question: How do I start?" },
    ])
  })

  it('returns null without calling OpenRouter when the API key is missing', async () => {
    delete process.env.OPENROUTER_API_KEY
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'error').mockImplementation(() => {})

    expect(await requestSonaReply('You are Sona.', 'Question')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('returns null when OpenRouter answers with an error status', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('{"error":{"message":"rate limited"}}', { status: 429 })))

    expect(await requestSonaReply('You are Sona.', 'Question')).toBeNull()
    expect(console.error).toHaveBeenCalled()
  })

  it('returns null when the model returns no final content', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        new Response(JSON.stringify({ choices: [{ message: { content: null, reasoning: 'thinking' } }] }), { status: 200 }),
      ),
    )

    expect(await requestSonaReply('You are Sona.', 'Question')).toBeNull()
  })

  it('returns null when the network request fails', async () => {
    process.env.OPENROUTER_API_KEY = 'test-key'
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('network down')))

    expect(await requestSonaReply('You are Sona.', 'Question')).toBeNull()
  })
})
