import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'
import { AppError } from '@/lib/errors'

type DevSecrets = { dataKey: string; webhookSecret: string }

function readDevSecrets(): DevSecrets {
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
    throw new AppError(
      'ENCRYPTION_NOT_CONFIGURED',
      'Secure storage is not configured. Set DATA_ENCRYPTION_KEY before using registration in production.',
    )
  }
  const dir = path.join(process.cwd(), '.data')
  const file = path.join(dir, 'dev-keys.json')
  if (existsSync(file)) {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as Partial<DevSecrets>
    if (parsed.dataKey && parsed.webhookSecret) return { dataKey: parsed.dataKey, webhookSecret: parsed.webhookSecret }
  }
  mkdirSync(dir, { recursive: true })
  const secrets = readExistingOrCreate(file)
  return secrets
}

function readExistingOrCreate(file: string): DevSecrets {
  if (existsSync(file)) {
    const parsed = JSON.parse(readFileSync(file, 'utf8')) as Partial<DevSecrets>
    if (parsed.dataKey && parsed.webhookSecret) return { dataKey: parsed.dataKey, webhookSecret: parsed.webhookSecret }
  }
  const secrets: DevSecrets = {
    dataKey: randomBytes(32).toString('base64'),
    webhookSecret: randomBytes(32).toString('base64url'),
  }
  writeFileSync(file, JSON.stringify(secrets), { mode: 0o600 })
  return secrets
}

function parseKey(value: string): Buffer {
  const trimmed = value.trim()
  let key: Buffer
  if (/^[0-9a-fA-F]{64}$/.test(trimmed)) key = Buffer.from(trimmed, 'hex')
  else key = Buffer.from(trimmed, 'base64')
  if (key.length !== 32) {
    throw new AppError('ENCRYPTION_KEY_INVALID', 'DATA_ENCRYPTION_KEY must be 32 bytes encoded as base64 or 64 hex characters.')
  }
  return key
}

function getDataKey(): Buffer {
  const configured = process.env.DATA_ENCRYPTION_KEY
  if (configured) return parseKey(configured)
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
    throw new AppError(
      'ENCRYPTION_NOT_CONFIGURED',
      'Secure storage is not configured. Ask an administrator to set DATA_ENCRYPTION_KEY.',
    )
  }
  return parseKey(readDevSecrets().dataKey)
}

export function getWebhookSecret(): string {
  const configured = process.env.PAYMENT_WEBHOOK_SECRET
  if (configured && configured.length >= 16) return configured
  if (process.env.NODE_ENV === 'production' || process.env.VERCEL) {
    throw new AppError('WEBHOOK_NOT_CONFIGURED', 'Payment webhook verification is not configured.')
  }
  return readDevSecrets().webhookSecret
}

export function encryptBuffer(plain: Buffer): string {
  const iv = randomBytes(12)
  const cipher = createCipheriv('aes-256-gcm', getDataKey(), iv)
  const encrypted = Buffer.concat([cipher.update(plain), cipher.final()])
  const tag = cipher.getAuthTag()
  return `v1.${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`
}

export function decryptBuffer(payload: string): Buffer {
  const parts = payload.split('.')
  if (parts.length !== 4 || parts[0] !== 'v1') {
    throw new AppError('DECRYPTION_FAILED', 'Stored secure data could not be read.')
  }
  try {
    const iv = Buffer.from(parts[1]!, 'base64url')
    const tag = Buffer.from(parts[2]!, 'base64url')
    const encrypted = Buffer.from(parts[3]!, 'base64url')
    const decipher = createDecipheriv('aes-256-gcm', getDataKey(), iv)
    decipher.setAuthTag(tag)
    return Buffer.concat([decipher.update(encrypted), decipher.final()])
  } catch (error) {
    if (error instanceof AppError) throw error
    throw new AppError('DECRYPTION_FAILED', 'Stored secure data could not be read.')
  }
}

export function encryptString(value: string): string {
  return encryptBuffer(Buffer.from(value, 'utf8'))
}

export function decryptString(payload: string): string {
  return decryptBuffer(payload).toString('utf8')
}
