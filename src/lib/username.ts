import { z } from 'zod'

export const USERNAME_MIN_LENGTH = 3
export const USERNAME_MAX_LENGTH = 20

const USERNAME_PATTERN = /^[A-Za-z0-9](?:[A-Za-z0-9_]*[A-Za-z0-9])?$/

export const RESERVED_USERNAMES = new Set([
  'admin',
  'administrator',
  'api',
  'help',
  'moderator',
  'mp_academy',
  'mpadmin',
  'mpacademy',
  'mpteam',
  'official',
  'root',
  'staff',
  'support',
  'system',
])

export const usernameSchema = z
  .string()
  .trim()
  .min(USERNAME_MIN_LENGTH, `Use at least ${USERNAME_MIN_LENGTH} characters.`)
  .max(USERNAME_MAX_LENGTH, `Keep your username to ${USERNAME_MAX_LENGTH} characters or fewer.`)
  .regex(
    USERNAME_PATTERN,
    'Use letters, numbers and underscores. Start and end with a letter or number.',
  )
  .refine(
    (value) => !RESERVED_USERNAMES.has(value.toLowerCase()),
    'That username is reserved. Choose another.',
  )

export function normaliseUsername(value: string): string {
  return value.trim().toLowerCase()
}

function sanitiseUsername(value: string): string {
  return value
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '')
}

export function usernameSuggestion(name: string, email: string): string {
  const fromName = sanitiseUsername(name)
  const fromEmail = sanitiseUsername(email.split('@')[0] ?? '')
  const raw = fromName.length >= USERNAME_MIN_LENGTH ? fromName : fromEmail || 'learner'
  let base = raw.replace(/^_+|_+$/g, '').slice(0, USERNAME_MAX_LENGTH)
  if (base.length < USERNAME_MIN_LENGTH) base = 'learner'
  if (RESERVED_USERNAMES.has(base)) base = `${base.slice(0, USERNAME_MAX_LENGTH - 3)}_mp`
  return base
}

export function usernameFromEmail(email: string): string {
  const local = sanitiseUsername(email.split('@')[0] ?? '')
  const base = local.replace(/^_+|_+$/g, '').slice(0, USERNAME_MAX_LENGTH)
  if (base.length < USERNAME_MIN_LENGTH) return 'learner'
  return RESERVED_USERNAMES.has(base) ? `${base.slice(0, USERNAME_MAX_LENGTH - 3)}_mp` : base
}
