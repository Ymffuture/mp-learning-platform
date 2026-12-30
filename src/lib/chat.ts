import { dateOnlyInSouthAfrica } from './billing'
import { formatDate } from './format'

export type ChatRole = 'student' | 'tutor'

export type ChatMessageLike = {
  id: string
  role: ChatRole
  body: string
  createdAt: string
  senderName: string
  pending?: boolean
  failed?: boolean
}

export type ChatPresenceLike = { online: boolean; lastSeenAt: string | null }

export type ChatTickState = 'sending' | 'sent' | 'delivered' | 'read'

const timeFormatter = new Intl.DateTimeFormat('en-ZA', {
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'Africa/Johannesburg',
})

const weekdayDateFormatter = new Intl.DateTimeFormat('en-ZA', {
  weekday: 'short',
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  timeZone: 'Africa/Johannesburg',
})

const DAY_MS = 24 * 60 * 60 * 1000

function toDate(value: string): Date | null {
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

/** Wall-clock time as HH:mm in South Africa, like a WhatsApp bubble timestamp. */
export function chatTimeLabel(iso: string): string {
  const date = toDate(iso)
  return date ? timeFormatter.format(date) : ''
}

export function chatDayKey(iso: string): string {
  return dateOnlyInSouthAfrica(iso)
}

/** Sticky date chip between messages: Today, Yesterday, or the calendar date. */
export function chatDayLabel(iso: string, now: Date = new Date()): string {
  const date = toDate(iso)
  if (!date) return ''
  const day = chatDayKey(iso)
  if (day === dateOnlyInSouthAfrica(now)) return 'Today'
  if (day === dateOnlyInSouthAfrica(new Date(now.getTime() - DAY_MS))) return 'Yesterday'
  return weekdayDateFormatter.format(date)
}

/** Header presence line: "online", "typing…", or "last seen today at 14:05". */
export function chatPresenceLabel(presence: ChatPresenceLike, typing: boolean, now: Date = new Date()): string {
  if (typing) return 'typing…'
  if (presence.online) return 'online'
  if (!presence.lastSeenAt) return 'offline'
  const lastSeen = toDate(presence.lastSeenAt)
  if (!lastSeen) return 'offline'
  const day = chatDayKey(presence.lastSeenAt)
  if (day === dateOnlyInSouthAfrica(now)) return `last seen today at ${chatTimeLabel(presence.lastSeenAt)}`
  if (day === dateOnlyInSouthAfrica(new Date(now.getTime() - DAY_MS))) {
    return `last seen yesterday at ${chatTimeLabel(presence.lastSeenAt)}`
  }
  return `last seen ${formatDate(lastSeen)}`
}

/**
 * WhatsApp-style ticks on your own messages: one tick once stored, two grey ticks once the other
 * side is online or has been seen since you sent it, two blue ticks once they have read it.
 */
export function chatTickState(input: {
  message: { createdAt: string; pending?: boolean; failed?: boolean }
  myRole: ChatRole
  readState: { studentLastReadAt: string | null; tutorLastReadAt: string | null }
  presence: Record<ChatRole, ChatPresenceLike>
  now?: number
}): ChatTickState {
  if (input.message.failed) return 'sent'
  if (input.message.pending) return 'sending'
  const peerRole: ChatRole = input.myRole === 'student' ? 'tutor' : 'student'
  const peerReadAt = input.myRole === 'student' ? input.readState.tutorLastReadAt : input.readState.studentLastReadAt
  const sentAt = toDate(input.message.createdAt)?.getTime() ?? 0
  const readAt = peerReadAt ? toDate(peerReadAt)?.getTime() ?? 0 : 0
  if (readAt >= sentAt && sentAt > 0) return 'read'
  const peer = input.presence[peerRole]
  const lastSeenAt = peer.lastSeenAt ? toDate(peer.lastSeenAt)?.getTime() ?? 0 : 0
  if (peer.online || lastSeenAt >= sentAt) return 'delivered'
  return 'sent'
}

function compareMessages(a: { createdAt: string; id: string }, b: { createdAt: string; id: string }): number {
  const byTime = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
  return byTime !== 0 ? byTime : a.id.localeCompare(b.id)
}

/** Merges server messages into the visible list without duplicates; optimistic sends stay at the end. */
export function mergeChatMessages<T extends ChatMessageLike>(existing: T[], incoming: T[]): T[] {
  if (incoming.length === 0) return existing
  const byId = new Map<string, T>()
  for (const message of existing) byId.set(message.id, message)
  for (const message of incoming) byId.set(message.id, message)
  const all = [...byId.values()]
  const settled = all.filter((message) => !message.pending).sort(compareMessages)
  const pending = all.filter((message) => message.pending)
  if (pending.length > 0) pending.sort(compareMessages)
  return [...settled, ...pending]
}

/** Badge text for the navigation pill: the exact count up to 99, then "99+" so the pill stays small. */
export function chatBadgeLabel(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return ''
  const whole = Math.floor(count)
  return whole > 99 ? '99+' : String(whole)
}

/** Spoken label for the badge: messages from the other side that are still waiting for a reply. */
export function chatAwaitingReplyLabel(count: number): string {
  if (!Number.isFinite(count) || count <= 0) return ''
  const whole = Math.floor(count)
  return whole === 1 ? '1 new message waiting for your reply' : `${whole} new messages waiting for your reply`
}

/** True when two consecutive messages should sit tight together (same sender, under 3 minutes). */
export function chatGroupWithPrevious(
  previous: { role: ChatRole; createdAt: string } | undefined,
  current: { role: ChatRole; createdAt: string },
): boolean {
  if (!previous || previous.role !== current.role) return false
  const gap = new Date(current.createdAt).getTime() - new Date(previous.createdAt).getTime()
  return gap >= 0 && gap < 3 * 60 * 1000
}
