import { createHash, createPublicKey, randomBytes, randomUUID, timingSafeEqual, verify as verifySignature } from 'node:crypto'
import { deleteCookie, getCookie } from '@tanstack/react-start/server'
import type { z } from 'zod'
import { AppError } from '@/lib/errors'
import {
  signOAuthPayload,
  validateGoogleClaims,
  verifyOAuthPayload,
  type GoogleIdentity,
  type GoogleIdClaims,
} from '@/lib/google-oauth'
import type { completeGoogleSignUpSchema } from '@/lib/schemas'
import { normaliseUsername, usernameSuggestion } from '@/lib/username'
import {
  createSession,
  issueSessionToken,
  sessionSetCookieHeader,
  toSessionUser,
  type SessionUser,
  type SessionUserRow,
} from './auth.server'
import { getDb } from './db.server'
import { getBaseUrl } from './email.server'

export const GOOGLE_STATE_COOKIE = 'mp_google_oauth'
export const GOOGLE_PENDING_COOKIE = 'mp_google_pending'

const GOOGLE_AUTH_ENDPOINT = 'https://accounts.google.com/o/oauth2/v2/auth'
const GOOGLE_TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token'
const GOOGLE_JWKS_ENDPOINT = 'https://www.googleapis.com/oauth2/v3/certs'
const STATE_TTL_MS = 10 * 60 * 1000
const PENDING_TTL_MS = 20 * 60 * 1000
const JWKS_TTL_MS = 60 * 60 * 1000

type GoogleConfig = { clientId: string; clientSecret: string; signingSecret: string }

function googleConfig(): GoogleConfig | null {
  const clientId = process.env.GOOGLE_CLIENT_ID?.trim()
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET?.trim()
  if (!clientId || !clientSecret) return null
  return { clientId, clientSecret, signingSecret: process.env.OAUTH_STATE_SECRET?.trim() || clientSecret }
}

// The one public address registered in Google Cloud Console.
const PRODUCTION_URL = 'https://meritpathacademy.vercel.app'

function googleBaseUrl(): string {
  // Vercel sets VERCEL=1. Local development keeps using APP_URL or localhost.
  return process.env.VERCEL ? PRODUCTION_URL : getBaseUrl()
}

export function callbackUrl(): string {
  return `${googleBaseUrl()}/api/auth/google/callback`
}

/**
 * The state cookie only exists on the host that set it, so sign-in must start
 * on the same host Google returns to. Returns where to send the visitor, or null.
 */
export function canonicalStartUrl(request: Request): string | null {
  if (!process.env.VERCEL) return null
  const url = new URL(request.url)
  const host = request.headers.get('x-forwarded-host') ?? request.headers.get('host') ?? url.host
  if (host === new URL(PRODUCTION_URL).host) return null
  return `${PRODUCTION_URL}${url.pathname}${url.search}`
}

export function buildCookie(name: string, value: string, maxAgeMs: number): string {
  return `${name}=${value}; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=${Math.floor(maxAgeMs / 1000)}`
}

export function clearCookieHeader(name: string): string {
  return `${name}=; Path=/; HttpOnly; Secure; SameSite=None; Max-Age=0`
}

export function readCookieValue(cookieHeader: string | null, name: string): string | undefined {
  if (!cookieHeader) return undefined
  for (const part of cookieHeader.split(';')) {
    const index = part.indexOf('=')
    if (index === -1) continue
    if (part.slice(0, index).trim() !== name) continue
    const raw = part.slice(index + 1).trim()
    try {
      return decodeURIComponent(raw)
    } catch {
      return raw
    }
  }
  return undefined
}

type StatePayload = { state: string; verifier: string; nonce: string; next: string; exp: number }
type PendingPayload = { sub: string; email: string; name: string; picture: string; exp: number }

export type GoogleAuthStart = { url: string; setCookies: string[] } | { error: 'not_configured' }

export function startGoogleAuth(redirectTarget: string | null): GoogleAuthStart {
  const config = googleConfig()
  if (!config) return { error: 'not_configured' }

  const state = randomBytes(24).toString('base64url')
  const verifier = randomBytes(48).toString('base64url')
  const nonce = randomBytes(16).toString('base64url')
  const challenge = createHash('sha256').update(verifier).digest('base64url')

  const stateCookie = signOAuthPayload(
    { state, verifier, nonce, next: redirectTarget ?? '', exp: Date.now() + STATE_TTL_MS } satisfies StatePayload,
    config.signingSecret,
  )

  const params = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: callbackUrl(),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    nonce,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  })

  return {
    url: `${GOOGLE_AUTH_ENDPOINT}?${params.toString()}`,
    setCookies: [buildCookie(GOOGLE_STATE_COOKIE, stateCookie, STATE_TTL_MS)],
  }
}

export type GoogleCallbackErrorCode =
  | 'not_configured'
  | 'cancelled'
  | 'state_invalid'
  | 'token_exchange_failed'
  | 'token_verification_failed'
  | 'email_unverified'

export type GoogleCallbackResult =
  | { kind: 'signed_in'; redirectTarget: string; setCookies: string[] }
  | { kind: 'needs_profile'; setCookies: string[] }
  | { kind: 'error'; code: GoogleCallbackErrorCode; setCookies: string[] }

type GoogleJwk = { kid?: string; kty: string; n: string; e: string }

let jwksCache: { keys: GoogleJwk[]; fetchedAt: number } | null = null

async function googleJwks(): Promise<GoogleJwk[]> {
  if (jwksCache && Date.now() - jwksCache.fetchedAt < JWKS_TTL_MS) return jwksCache.keys
  const response = await fetch(GOOGLE_JWKS_ENDPOINT)
  if (!response.ok) throw new Error(`Google certificate request failed with status ${response.status}`)
  const body = (await response.json()) as { keys?: GoogleJwk[] }
  if (!Array.isArray(body.keys)) throw new Error('Google certificate response is missing keys')
  jwksCache = { keys: body.keys, fetchedAt: Date.now() }
  return body.keys
}

async function verifyGoogleIdToken(
  idToken: string,
  options: { clientId: string; nonce: string },
): Promise<{ ok: true; identity: GoogleIdentity } | { ok: false; code: 'token_verification_failed' }> {
  try {
    const parts = idToken.split('.')
    if (parts.length !== 3) return { ok: false, code: 'token_verification_failed' }
    const [headerPart, payloadPart, signaturePart] = parts as [string, string, string]
    const header = JSON.parse(Buffer.from(headerPart, 'base64url').toString('utf8')) as { alg?: string; kid?: string }
    if (header.alg !== 'RS256' || !header.kid) return { ok: false, code: 'token_verification_failed' }

    const jwk = (await googleJwks()).find((key) => key.kid === header.kid)
    if (!jwk) return { ok: false, code: 'token_verification_failed' }

    const publicKey = createPublicKey({ key: { kty: jwk.kty, n: jwk.n, e: jwk.e }, format: 'jwk' })
    const signatureValid = verifySignature(
      'RSA-SHA256',
      Buffer.from(`${headerPart}.${payloadPart}`),
      publicKey,
      Buffer.from(signaturePart, 'base64url'),
    )
    if (!signatureValid) return { ok: false, code: 'token_verification_failed' }

    const claims = JSON.parse(Buffer.from(payloadPart, 'base64url').toString('utf8')) as GoogleIdClaims
    const identity = validateGoogleClaims(claims, options)
    if (!identity) return { ok: false, code: 'token_verification_failed' }
    return { ok: true, identity }
  } catch (error) {
    console.error('[google] ID token verification failed:', error)
    return { ok: false, code: 'token_verification_failed' }
  }
}

function constantTimeEquals(a: string, b: string): boolean {
  const left = Buffer.from(a, 'utf8')
  const right = Buffer.from(b, 'utf8')
  return left.length === right.length && timingSafeEqual(left, right)
}

async function exchangeCodeForIdToken(
  config: GoogleConfig,
  input: { code: string; verifier: string },
): Promise<string | null> {
  try {
    const response = await fetch(GOOGLE_TOKEN_ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: new URLSearchParams({
        client_id: config.clientId,
        client_secret: config.clientSecret,
        code: input.code,
        code_verifier: input.verifier,
        grant_type: 'authorization_code',
        redirect_uri: callbackUrl(),
      }),
    })
    if (!response.ok) {
      console.error('[google] Token exchange failed with status', response.status, await response.text().catch(() => ''))
      return null
    }
    const body = (await response.json()) as { id_token?: string }
    return typeof body.id_token === 'string' ? body.id_token : null
  } catch (error) {
    console.error('[google] Token exchange request failed:', error)
    return null
  }
}

export async function handleGoogleCallback(input: {
  stateCookie: string | undefined
  code: string | null
  state: string | null
  error: string | null
}): Promise<GoogleCallbackResult> {
  const clearState = clearCookieHeader(GOOGLE_STATE_COOKIE)
  const config = googleConfig()
  if (!config) return { kind: 'error', code: 'not_configured', setCookies: [clearState] }
  if (input.error) return { kind: 'error', code: 'cancelled', setCookies: [clearState] }

  const statePayload = verifyOAuthPayload<StatePayload>(input.stateCookie, config.signingSecret)
  if (
    !statePayload ||
    typeof statePayload.exp !== 'number' ||
    statePayload.exp <= Date.now() ||
    !input.state ||
    !input.code ||
    !constantTimeEquals(statePayload.state, input.state)
  ) {
    return { kind: 'error', code: 'state_invalid', setCookies: [clearState] }
  }

  const idToken = await exchangeCodeForIdToken(config, { code: input.code, verifier: statePayload.verifier })
  if (!idToken) return { kind: 'error', code: 'token_exchange_failed', setCookies: [clearState] }

  const verification = await verifyGoogleIdToken(idToken, { clientId: config.clientId, nonce: statePayload.nonce })
  if (!verification.ok) return { kind: 'error', code: verification.code, setCookies: [clearState] }
  if (!verification.identity.emailVerified) {
    return { kind: 'error', code: 'email_unverified', setCookies: [clearState] }
  }

  const { sub, email: rawEmail } = verification.identity
  const email = rawEmail.toLowerCase()
  const db = await getDb()

  let userId: string | null = null
  const linked = await db.one<{ user_id: string }>(
    `SELECT user_id FROM oauth_accounts WHERE provider = 'google' AND provider_account_id = $1`,
    [sub],
  )
  if (linked) {
    const linkedUser = await db.one<{ id: string }>(`SELECT id FROM users WHERE id = $1`, [linked.user_id])
    if (linkedUser) userId = linkedUser.id
  }

  if (!userId) {
    const existing = await db.one<{ id: string }>(`SELECT id FROM users WHERE email = $1`, [email])
    if (existing) {
      userId = existing.id
      await db.query(
        `INSERT INTO oauth_accounts (provider, provider_account_id, user_id, email)
         VALUES ('google', $1, $2, $3)
         ON CONFLICT (provider, provider_account_id) DO NOTHING`,
        [sub, userId, email],
      )
    }
  }

  if (userId) {
    await db.query(
      `UPDATE users
       SET email_verified_at = COALESCE(email_verified_at, now()),
           avatar_url = CASE WHEN avatar_path IS NULL AND $2 <> '' THEN $2 ELSE avatar_url END,
           updated_at = now()
       WHERE id = $1`,
      [userId, verification.identity.picture],
    )
    const user = await db.one<SessionUserRow>(
      `SELECT id, email, username, role, grade, avatar_path, avatar_url FROM users WHERE id = $1`,
      [userId],
    )
    if (!user) return { kind: 'error', code: 'token_verification_failed', setCookies: [clearState] }
    const token = await issueSessionToken(db, user.id)
    const next = statePayload.next && statePayload.next.startsWith('/') && !statePayload.next.startsWith('//')
      ? statePayload.next
      : null
    const redirectTarget = next ?? (user.role === 'admin' ? '/admin/applications' : '/account/dashboard')
    return { kind: 'signed_in', redirectTarget, setCookies: [clearState, sessionSetCookieHeader(token)] }
  }

  const pendingCookie = signOAuthPayload(
    {
      sub,
      email,
      name: verification.identity.name,
      picture: verification.identity.picture,
      exp: Date.now() + PENDING_TTL_MS,
    } satisfies PendingPayload,
    config.signingSecret,
  )
  return {
    kind: 'needs_profile',
    setCookies: [clearState, buildCookie(GOOGLE_PENDING_COOKIE, pendingCookie, PENDING_TTL_MS)],
  }
}

export type PendingGoogleSignUp = { email: string; name: string; usernameSuggestion: string }

function readPendingSignUp(): PendingPayload | null {
  const config = googleConfig()
  if (!config) return null
  const pending = verifyOAuthPayload<PendingPayload>(getCookie(GOOGLE_PENDING_COOKIE), config.signingSecret)
  if (!pending || typeof pending.exp !== 'number' || pending.exp <= Date.now()) return null
  if (typeof pending.sub !== 'string' || typeof pending.email !== 'string' || !pending.email.includes('@')) return null
  return pending
}

export function getPendingGoogleSignUp(): PendingGoogleSignUp | null {
  const pending = readPendingSignUp()
  if (!pending) return null
  const name = typeof pending.name === 'string' ? pending.name : ''
  return { email: pending.email, name, usernameSuggestion: usernameSuggestion(name, pending.email) }
}

type CompleteGoogleInput = z.infer<typeof completeGoogleSignUpSchema>

export async function completeGoogleSignUp(input: CompleteGoogleInput): Promise<SessionUser> {
  const config = googleConfig()
  if (!config) {
    throw new AppError('GOOGLE_NOT_CONFIGURED', 'Google sign-in is not set up on this site yet.')
  }
  const pending = readPendingSignUp()
  if (!pending) {
    throw new AppError('GOOGLE_SIGNUP_EXPIRED', 'Your Google sign-up session expired. Choose “Continue with Google” again.')
  }

  const db = await getDb()
  const email = pending.email.toLowerCase()
  const username = normaliseUsername(input.username)
  const picture = typeof pending.picture === 'string' ? pending.picture : ''
  const existing = await db.one<{ id: string }>(`SELECT id FROM users WHERE email = $1`, [email])
  let userId: string
  if (existing) {
    userId = existing.id
    await db.query(
      `UPDATE users
       SET email_verified_at = COALESCE(email_verified_at, now()),
           avatar_url = CASE WHEN avatar_path IS NULL AND $2 <> '' THEN $2 ELSE avatar_url END,
           updated_at = now()
       WHERE id = $1`,
      [userId, picture],
    )
  } else {
    const taken = await db.one<{ id: string }>(`SELECT id FROM users WHERE lower(username) = $1`, [username])
    if (taken) {
      throw new AppError('USERNAME_TAKEN', 'That username is already taken. Try another one.')
    }
    userId = randomUUID()
    try {
      await db.query(
        `INSERT INTO users (id, email, username, password_hash, role, grade, date_of_birth, email_verified_at, avatar_url)
         VALUES ($1, $2, $3, NULL, 'student', $4, $5, now(), $6)`,
        [userId, email, username, input.grade, input.dateOfBirth, picture || null],
      )
    } catch (error) {
      const pgError = error as { code?: string; constraint?: string }
      if (pgError.code === '23505' && (pgError.constraint ?? '').includes('username')) {
        throw new AppError('USERNAME_TAKEN', 'That username is already taken. Try another one.')
      }
      throw error
    }
  }

  await db.query(
    `INSERT INTO oauth_accounts (provider, provider_account_id, user_id, email)
     VALUES ('google', $1, $2, $3)
     ON CONFLICT (provider, provider_account_id) DO NOTHING`,
    [pending.sub, userId, email],
  )

  const user = await db.one<SessionUserRow>(
    `SELECT id, email, username, role, grade, avatar_path, avatar_url FROM users WHERE id = $1`,
    [userId],
  )
  if (!user) {
    throw new AppError('GOOGLE_SIGNUP_FAILED', 'We could not finish creating your account. Please try again.')
  }

  await createSession(db, user.id)
  deleteCookie(GOOGLE_PENDING_COOKIE, { path: '/', httpOnly: true, secure: true, sameSite: 'none' })
  return toSessionUser(user)
}
