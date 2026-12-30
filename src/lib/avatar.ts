export type AvatarSource = 'upload' | 'google' | 'none'

export type AvatarUser = {
  id: string
  email: string
  username?: string | null
  avatarUrl?: string | null
}

const GOOGLE_AVATAR_URL = /^https:\/\/[a-z0-9-]+\.googleusercontent\.com\/[^\s"'<>]+$/i

export function isAllowedRemoteAvatarUrl(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 600 && GOOGLE_AVATAR_URL.test(value)
}

export function avatarSourceFor(input: { avatarPath?: string | null; avatarUrl?: string | null }): AvatarSource {
  if (input.avatarPath) return 'upload'
  if (isAllowedRemoteAvatarUrl(input.avatarUrl)) return 'google'
  return 'none'
}

export function avatarSrc(input: { id: string; avatarPath?: string | null; avatarUrl?: string | null }): string | null {
  if (input.avatarPath) {
    const version = input.avatarPath.split('/').pop()?.replace(/\.[A-Za-z0-9]+$/, '') ?? '0'
    return `/api/avatars/${encodeURIComponent(input.id)}?v=${encodeURIComponent(version)}`
  }
  if (isAllowedRemoteAvatarUrl(input.avatarUrl)) return input.avatarUrl
  return null
}

export function initialsFor(input: { username?: string | null; email: string }): string {
  const source = input.username?.trim() || input.email.split('@')[0] || input.email
  const words = source.split(/[^A-Za-z0-9]+/).filter(Boolean)
  if (words.length >= 2) {
    return `${words[0]![0]}${words[1]![0]}`.toUpperCase()
  }
  const compact = source.replace(/[^A-Za-z0-9]/g, '')
  return (compact.slice(0, 2) || 'MP').toUpperCase()
}
