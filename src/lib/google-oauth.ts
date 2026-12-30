import { createHmac, timingSafeEqual } from 'node:crypto'
import { isAllowedRemoteAvatarUrl } from './avatar'

export function signOAuthPayload(payload: object, secret: string): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url')
  const mac = createHmac('sha256', secret).update(body).digest('base64url')
  return `${body}.${mac}`
}

export function verifyOAuthPayload<T>(value: string | undefined | null, secret: string): T | null {
  if (!value) return null
  const dot = value.lastIndexOf('.')
  if (dot <= 0 || dot === value.length - 1) return null
  const body = value.slice(0, dot)
  const mac = value.slice(dot + 1)
  const expected = createHmac('sha256', secret).update(body).digest()
  let actual: Buffer
  try {
    actual = Buffer.from(mac, 'base64url')
  } catch {
    return null
  }
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null
  try {
    const parsed = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')) as unknown
    if (!parsed || typeof parsed !== 'object') return null
    return parsed as T
  } catch {
    return null
  }
}

export type GoogleIdClaims = {
  iss?: string
  aud?: string | string[]
  sub?: string
  email?: string
  email_verified?: boolean | string
  name?: string
  picture?: string
  nonce?: string
  exp?: number
}

export type GoogleIdentity = {
  sub: string
  email: string
  emailVerified: boolean
  name: string
  picture: string
}

const GOOGLE_ISSUERS = new Set(['accounts.google.com', 'https://accounts.google.com'])

export function validateGoogleClaims(
  claims: GoogleIdClaims,
  options: { clientId: string; nonce: string; now?: number },
): GoogleIdentity | null {
  const now = options.now ?? Date.now()
  if (!claims.iss || !GOOGLE_ISSUERS.has(claims.iss)) return null
  const audiences = Array.isArray(claims.aud) ? claims.aud : claims.aud ? [claims.aud] : []
  if (!audiences.includes(options.clientId)) return null
  if (typeof claims.exp !== 'number' || claims.exp * 1000 <= now) return null
  if (!claims.nonce || claims.nonce !== options.nonce) return null
  if (typeof claims.sub !== 'string' || claims.sub.length === 0) return null
  if (typeof claims.email !== 'string' || !claims.email.includes('@')) return null
  return {
    sub: claims.sub,
    email: claims.email,
    emailVerified: claims.email_verified === true || claims.email_verified === 'true',
    name: typeof claims.name === 'string' ? claims.name : '',
    picture: isAllowedRemoteAvatarUrl(claims.picture) ? claims.picture : '',
  }
}
