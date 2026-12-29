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

export async function sendEmail(input: EmailInput): Promise<'sent' | 'not_configured' | 'failed'> {
  const apiKey = process.env.RESEND_API_KEY
  const from = process.env.EMAIL_FROM || 'MP Academy <onboarding@resend.dev>'
  let status: 'sent' | 'not_configured' | 'failed' = 'not_configured'

  if (apiKey) {
    try {
      const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${apiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ from, to: [input.to], subject: input.subject, text: input.text, html: input.html }),
      })
      status = response.ok ? 'sent' : 'failed'
      if (!response.ok) {
        console.error('[email] Resend delivery failed with status', response.status)
      }
    } catch (error) {
      status = 'failed'
      console.error('[email] Resend request failed:', error)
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
