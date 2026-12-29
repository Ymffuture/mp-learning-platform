import { createHmac, timingSafeEqual } from 'node:crypto'

export const WEBHOOK_TOLERANCE_SECONDS = 300

export function signWebhookPayload(rawBody: string, secret: string, timestampSeconds: number): string {
  const timestamp = Math.floor(timestampSeconds)
  const digest = createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')
  return `t=${timestamp},v1=${digest}`
}

function parseHeader(header: string): { timestamp: number; signatures: string[] } | null {
  let timestamp: number | null = null
  const signatures: string[] = []
  for (const part of header.split(',')) {
    const [key, value] = part.trim().split('=', 2)
    if (!key || !value) continue
    if (key === 't') {
      if (!/^\d+$/.test(value)) return null
      timestamp = Number(value)
    } else if (key === 'v1') {
      if (!/^[0-9a-fA-F]{64}$/.test(value)) return null
      signatures.push(value.toLowerCase())
    }
  }
  if (timestamp === null || signatures.length === 0) return null
  return { timestamp, signatures }
}

export function verifyWebhookSignature(
  rawBody: string,
  header: string | null | undefined,
  secret: string,
  options?: { nowSeconds?: number; toleranceSeconds?: number },
): { valid: boolean; reason?: 'malformed' | 'expired' | 'mismatch' } {
  if (!header || !secret) return { valid: false, reason: 'malformed' }
  const parsed = parseHeader(header)
  if (!parsed) return { valid: false, reason: 'malformed' }
  const now = options?.nowSeconds ?? Math.floor(Date.now() / 1000)
  const tolerance = options?.toleranceSeconds ?? WEBHOOK_TOLERANCE_SECONDS
  if (Math.abs(now - parsed.timestamp) > tolerance) return { valid: false, reason: 'expired' }

  const expected = createHmac('sha256', secret).update(`${parsed.timestamp}.${rawBody}`).digest()
  for (const candidate of parsed.signatures) {
    const candidateBuffer = Buffer.from(candidate, 'hex')
    if (candidateBuffer.length === expected.length && timingSafeEqual(candidateBuffer, expected)) {
      return { valid: true }
    }
  }
  return { valid: false, reason: 'mismatch' }
}
