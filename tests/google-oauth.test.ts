import { describe, expect, it } from 'vitest'
import { signOAuthPayload, validateGoogleClaims, verifyOAuthPayload } from '../src/lib/google-oauth'

describe('OAuth cookie payload signing', () => {
  it('round-trips a payload', () => {
    const payload = { state: 'abc', exp: Date.now() + 1000 }
    const signed = signOAuthPayload(payload, 'secret-one')
    expect(verifyOAuthPayload<typeof payload>(signed, 'secret-one')).toEqual(payload)
  })

  it('rejects tampered or foreign payloads', () => {
    const signed = signOAuthPayload({ state: 'abc' }, 'secret-one')
    const [body, mac] = signed.split('.') as [string, string]
    expect(verifyOAuthPayload(signed, 'secret-two')).toBeNull()
    expect(verifyOAuthPayload(`${body}.${mac.slice(0, -2)}xx`, 'secret-one')).toBeNull()
    const forged = Buffer.from(JSON.stringify({ state: 'evil' }), 'utf8').toString('base64url')
    expect(verifyOAuthPayload(`${forged}.${mac}`, 'secret-one')).toBeNull()
    expect(verifyOAuthPayload(undefined, 'secret-one')).toBeNull()
    expect(verifyOAuthPayload('not-signed', 'secret-one')).toBeNull()
  })
})

describe('Google ID token claims', () => {
  const baseClaims = {
    iss: 'https://accounts.google.com',
    aud: 'client-123.apps.googleusercontent.com',
    sub: 'google-sub-1',
    email: 'Learner@Example.co.za',
    email_verified: true,
    name: 'Learner One',
    nonce: 'nonce-1',
    exp: 2_000_000_000,
  }
  const options = { clientId: 'client-123.apps.googleusercontent.com', nonce: 'nonce-1', now: 1_000_000_000_000 }

  it('accepts a valid Google identity', () => {
    expect(validateGoogleClaims(baseClaims, options)).toEqual({
      sub: 'google-sub-1',
      email: 'Learner@Example.co.za',
      emailVerified: true,
      name: 'Learner One',
      picture: '',
    })
  })

  it('keeps a genuine Google profile photo and drops any other picture URL', () => {
    const picture = 'https://lh3.googleusercontent.com/a/ACg8ocPhoto=s96-c'
    expect(validateGoogleClaims({ ...baseClaims, picture }, options)?.picture).toBe(picture)
    expect(validateGoogleClaims({ ...baseClaims, picture: 'https://evil.example/photo.png' }, options)?.picture).toBe('')
    expect(validateGoogleClaims({ ...baseClaims, picture: 'javascript:alert(1)' }, options)?.picture).toBe('')
  })

  it('accepts the accounts.google.com issuer and string email_verified', () => {
    const identity = validateGoogleClaims(
      { ...baseClaims, iss: 'accounts.google.com', email_verified: 'true' },
      options,
    )
    expect(identity?.emailVerified).toBe(true)
  })

  it('rejects wrong audience, issuer, nonce, or an expired token', () => {
    expect(validateGoogleClaims({ ...baseClaims, aud: 'someone-else' }, options)).toBeNull()
    expect(validateGoogleClaims({ ...baseClaims, iss: 'https://evil.example' }, options)).toBeNull()
    expect(validateGoogleClaims({ ...baseClaims, nonce: 'other-nonce' }, options)).toBeNull()
    expect(validateGoogleClaims({ ...baseClaims, exp: 500 }, options)).toBeNull()
    expect(validateGoogleClaims({ ...baseClaims, sub: undefined }, options)).toBeNull()
    expect(validateGoogleClaims({ ...baseClaims, email: undefined }, options)).toBeNull()
  })

  it('flags unverified Google emails', () => {
    const identity = validateGoogleClaims({ ...baseClaims, email_verified: false }, options)
    expect(identity?.emailVerified).toBe(false)
  })
})
