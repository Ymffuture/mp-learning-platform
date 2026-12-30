import { describe, expect, it } from 'vitest'
import {
  chatAwaitingReplyLabel,
  chatBadgeLabel,
  chatDayLabel,
  chatGroupWithPrevious,
  chatPresenceLabel,
  chatTickState,
  mergeChatMessages,
  type ChatMessageLike,
} from '@/lib/chat'

const message = (overrides: Partial<ChatMessageLike> & { id: string }): ChatMessageLike => ({
  role: 'student',
  body: 'Hello',
  createdAt: '2026-12-30T10:00:00.000Z',
  senderName: '@thabo',
  ...overrides,
})

describe('chat day and presence labels', () => {
  const now = new Date('2026-12-30T12:00:00.000Z')

  it('labels today, yesterday and older days in South African time', () => {
    expect(chatDayLabel('2026-12-30T09:00:00.000Z', now)).toBe('Today')
    expect(chatDayLabel('2026-12-29T09:00:00.000Z', now)).toBe('Yesterday')
    expect(chatDayLabel('2026-12-20T09:00:00.000Z', now)).toContain('2026')
  })

  it('describes tutor presence like a messaging app', () => {
    expect(chatPresenceLabel({ online: true, lastSeenAt: null }, false, now)).toBe('online')
    expect(chatPresenceLabel({ online: true, lastSeenAt: null }, true, now)).toBe('typing…')
    expect(chatPresenceLabel({ online: false, lastSeenAt: '2026-12-30T10:15:00.000Z' }, false, now)).toBe(
      'last seen today at 12:15',
    )
    expect(chatPresenceLabel({ online: false, lastSeenAt: '2026-12-29T10:15:00.000Z' }, false, now)).toBe(
      'last seen yesterday at 12:15',
    )
    expect(chatPresenceLabel({ online: false, lastSeenAt: null }, false, now)).toBe('offline')
  })
})

describe('chat delivery ticks', () => {
  const base = {
    myRole: 'student' as const,
    readState: { studentLastReadAt: null, tutorLastReadAt: null },
    presence: {
      student: { online: true, lastSeenAt: '2026-12-30T10:00:00.000Z' },
      tutor: { online: false, lastSeenAt: null },
    },
  }

  it('shows a clock while sending and one tick once stored', () => {
    expect(chatTickState({ ...base, message: { createdAt: '2026-12-30T10:00:00.000Z', pending: true } })).toBe('sending')
    expect(chatTickState({ ...base, message: { createdAt: '2026-12-30T10:00:00.000Z' } })).toBe('sent')
  })

  it('shows two grey ticks once the peer is online or seen after sending', () => {
    expect(
      chatTickState({
        ...base,
        message: { createdAt: '2026-12-30T10:00:00.000Z' },
        presence: { ...base.presence, tutor: { online: true, lastSeenAt: null } },
      }),
    ).toBe('delivered')
    expect(
      chatTickState({
        ...base,
        message: { createdAt: '2026-12-30T10:00:00.000Z' },
        presence: { ...base.presence, tutor: { online: false, lastSeenAt: '2026-12-30T10:01:00.000Z' } },
      }),
    ).toBe('delivered')
  })

  it('shows blue ticks when the peer read after it was sent', () => {
    expect(
      chatTickState({
        ...base,
        message: { createdAt: '2026-12-30T10:00:00.000Z' },
        readState: { studentLastReadAt: null, tutorLastReadAt: '2026-12-30T10:02:00.000Z' },
      }),
    ).toBe('read')
    expect(
      chatTickState({
        ...base,
        message: { createdAt: '2026-12-30T10:05:00.000Z' },
        readState: { studentLastReadAt: null, tutorLastReadAt: '2026-12-30T10:02:00.000Z' },
      }),
    ).toBe('sent')
  })
})

describe('chat notification badges', () => {
  it('shows an exact count up to 99 and hides when nothing is waiting', () => {
    expect(chatBadgeLabel(0)).toBe('')
    expect(chatBadgeLabel(1)).toBe('1')
    expect(chatBadgeLabel(99)).toBe('99')
    expect(chatBadgeLabel(100)).toBe('99+')
    expect(chatBadgeLabel(Number.NaN)).toBe('')
  })

  it('speaks the count for screen readers', () => {
    expect(chatAwaitingReplyLabel(1)).toBe('1 new message waiting for your reply')
    expect(chatAwaitingReplyLabel(4)).toBe('4 new messages waiting for your reply')
    expect(chatAwaitingReplyLabel(0)).toBe('')
  })
})

describe('chat message merging', () => {
  it('dedupes by id, sorts by time and keeps optimistic sends at the end', () => {
    const existing = [
      message({ id: 'b', createdAt: '2026-12-30T10:00:02.000Z', role: 'tutor' }),
      message({ id: 'pending-1', createdAt: '2026-12-30T10:00:09.000Z', pending: true }),
    ]
    const incoming = [
      message({ id: 'a', createdAt: '2026-12-30T10:00:01.000Z' }),
      message({ id: 'b', createdAt: '2026-12-30T10:00:02.000Z', role: 'tutor', body: 'Edited' }),
    ]
    const merged = mergeChatMessages(existing, incoming)
    expect(merged.map((item) => item.id)).toEqual(['a', 'b', 'pending-1'])
    expect(merged[1]!.body).toBe('Edited')
  })

  it('groups consecutive messages from the same sender within three minutes', () => {
    expect(
      chatGroupWithPrevious(
        { role: 'tutor', createdAt: '2026-12-30T10:00:00.000Z' },
        { role: 'tutor', createdAt: '2026-12-30T10:01:30.000Z' },
      ),
    ).toBe(true)
    expect(
      chatGroupWithPrevious(
        { role: 'tutor', createdAt: '2026-12-30T10:00:00.000Z' },
        { role: 'student', createdAt: '2026-12-30T10:01:30.000Z' },
      ),
    ).toBe(false)
    expect(
      chatGroupWithPrevious(
        { role: 'tutor', createdAt: '2026-12-30T10:00:00.000Z' },
        { role: 'tutor', createdAt: '2026-12-30T10:10:00.000Z' },
      ),
    ).toBe(false)
  })
})
