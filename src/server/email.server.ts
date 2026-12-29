import { randomUUID } from 'node:crypto'
import { getRequestHeader, getRequestIP, getRequestUrl } from '@tanstack/react-start/server'
import type { Db } from './db.server'

export function getBaseUrl(): string {
  const configured = process.env.APP_URL?.replace(/\/+$/, '')
  if (configured) return configured
  const origin = getRequestHeader('origin')
  if (origin) return origin.replace(/\/+$/, '')
  try {
    return getRequestUrl({ xForwardedHost: true, xForwardedProto: true }).origin
  } catch {
    return 'http://localhost:3000'
  }
}

export function getClientKey(scope: string): string {
  const ip = getRequestIP({ xForwardedFor: true }) ?? 'local'
  return `${scope}:${ip}`
}

export function isProduction(): boolean {
  return process.env.NODE_ENV === 'production'
}

export function canReturnDevLinks(): boolean {
  return !isProduction()
}

type EmailInput = {
  db: Db
  to: string
  subject: string
  text: string
  html: string
  kind: string
  userId?: string | null
}

const EMAILJS_ENDPOINT = 'https://api.emailjs.com/api/v1.0/email/send'
const EMAILJS_SERVICE_ID = process.env.EMAILJS_SERVICE_ID?.trim() || 'service_kw38oux'
const EMAILJS_TEMPLATE_ID = process.env.EMAILJS_TEMPLATE_ID?.trim() || 'template_71x89oo'
// EmailJS rate-limits the REST API to one request per second, so sends are serialized with a gap between them.
const EMAILJS_MIN_INTERVAL_MS = 1100

function emailJsKeys(): { publicKey?: string; privateKey?: string } {
  return {
    publicKey: process.env.key_2?.trim() || undefined,
    privateKey: process.env.key?.trim() || undefined,
  }
}

export function isEmailConfigured(): boolean {
  const { publicKey, privateKey } = emailJsKeys()
  return Boolean(publicKey && privateKey)
}

function recipientName(email: string): string {
  const local = email.split('@')[0] ?? email
  const words = local
    .split(/[._+-]+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
  return words.join(' ') || email
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

let emailJsQueue: Promise<unknown> = Promise.resolve()
let emailJsLastSendAt = 0

function postToEmailJs(payload: string): Promise<Response> {
  const run = emailJsQueue.then(async () => {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const wait = EMAILJS_MIN_INTERVAL_MS - (Date.now() - emailJsLastSendAt)
      if (wait > 0) await sleep(wait)
      emailJsLastSendAt = Date.now()
      const response = await fetch(EMAILJS_ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      })
      if (response.status !== 429) return response
    }
    return new Response('Rate limited', { status: 429 })
  })
  emailJsQueue = run.catch(() => undefined)
  return run
}

export async function sendEmail(input: EmailInput): Promise<'sent' | 'not_configured' | 'failed'> {
  const { publicKey, privateKey } = emailJsKeys()
  let status: 'sent' | 'not_configured' | 'failed' = 'not_configured'

  if (publicKey) {
    try {
      const payload = JSON.stringify({
        service_id: EMAILJS_SERVICE_ID,
        template_id: EMAILJS_TEMPLATE_ID,
        user_id: publicKey,
        ...(privateKey ? { accessToken: privateKey } : {}),
        template_params: {
          to_email: input.to,
          to_name: recipientName(input.to),
          from_name: 'MP Academy',
          subject: input.subject,
          message: input.text,
          html: input.html,
        },
      })
      const response = await postToEmailJs(payload)
      status = response.ok ? 'sent' : 'failed'
      if (!response.ok) {
        const detail = await response.text().catch(() => '')
        console.error('[email] EmailJS delivery failed with status', response.status, detail)
      }
    } catch (error) {
      status = 'failed'
      console.error('[email] EmailJS request failed:', error)
    }
  }

  try {
    await input.db.query(
      `INSERT INTO email_log (id, user_id, kind, recipient, subject, status) VALUES ($1, $2, $3, $4, $5, $6)`,
      [randomUUID(), input.userId ?? null, input.kind, input.to, input.subject, status],
    )
  } catch (error) {
    console.error('[email] Could not write email log:', error)
  }

  return status
}

export async function consumeRateLimit(
  db: Db,
  key: string,
  limit: number,
  windowMs: number,
): Promise<{ allowed: boolean; remaining: number; retryAfterSeconds: number }> {
  const now = Date.now()
  const windowStart = Math.floor(now / windowMs) * windowMs
  const row = await db.one<{ count: number }>(
    `INSERT INTO rate_limits (key, window_start, count) VALUES ($1, $2, 1)
     ON CONFLICT (key, window_start) DO UPDATE SET count = rate_limits.count + 1
     RETURNING count`,
    [key, new Date(windowStart).toISOString()],
  )
  const count = Number(row?.count ?? 1)
  return {
    allowed: count <= limit,
    remaining: Math.max(0, limit - count),
    retryAfterSeconds: Math.max(1, Math.ceil((windowStart + windowMs - now) / 1000)),
  }
}
