const OPENROUTER_ENDPOINT = 'https://openrouter.ai/api/v1/chat/completions'
const OPENROUTER_MODEL = 'recursive/flint-v1.1:free'
const APP_TITLE = 'MP Academy Sona'
// The configured model reasons before it answers, and typically needs 20–70 seconds.
// Past this limit Sona answers with the built-in coach instead of leaving the learner waiting.
const REQUEST_TIMEOUT_MS = 90_000
const MAX_OUTPUT_TOKENS = 4096
const TEMPERATURE = 0.35

type OpenRouterPayload = {
  choices?: { message?: { content?: string | null } }[]
  error?: { message?: string }
}

export function parseOpenRouterReply(payload: unknown): string | null {
  if (!payload || typeof payload !== 'object') return null
  const { choices, error } = payload as OpenRouterPayload
  if (error) return null
  const content = choices?.[0]?.message?.content
  if (typeof content !== 'string') return null
  const reply = content.trim()
  return reply.length > 0 ? reply : null
}

export async function requestSonaReply(system: string, question: string): Promise<string | null> {
  const apiKey = process.env.OPENROUTER_API_KEY
  if (!apiKey) {
    console.error('[sona] OPENROUTER_API_KEY is not set; using built-in coach.')
    return null
  }

  try {
    const response = await fetch(OPENROUTER_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'X-Title': APP_TITLE,
      },
      body: JSON.stringify({
        model: OPENROUTER_MODEL,
        messages: [
          { role: 'system', content: system },
          { role: 'user', content: question },
        ],
        max_tokens: MAX_OUTPUT_TOKENS,
        temperature: TEMPERATURE,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })

    if (!response.ok) {
      const detail = await response.text().catch(() => '')
      console.error(
        `[sona] OpenRouter responded ${response.status}; using built-in coach:`,
        detail.slice(0, 300),
      )
      return null
    }

    const reply = parseOpenRouterReply(await response.json())
    if (!reply) {
      console.error(
        '[sona] OpenRouter reply had no final message (the model may have used its token budget on reasoning); using built-in coach.',
      )
    }
    return reply
  } catch (error) {
    console.error(
      '[sona] OpenRouter request failed; using built-in coach:',
      error instanceof Error ? error.message : error,
    )
    return null
  }
}
