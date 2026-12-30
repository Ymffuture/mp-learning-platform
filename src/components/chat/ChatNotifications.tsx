import { useQuery } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { createContext, useContext, type ReactNode } from 'react'
import { getSessionFn } from '@/server/auth.functions'
import { chatNotificationsFn } from '@/server/tutor.functions'
import type { ChatNotificationSummary } from '@/server/tutor.server'

export const CHAT_NOTIFICATIONS_KEY = ['chat-notifications'] as const

const NO_NOTIFICATIONS: ChatNotificationSummary = { count: 0, threads: 0, latest: null }

const ChatNotificationsContext = createContext<ChatNotificationSummary>(NO_NOTIFICATIONS)

/**
 * Polls the "waiting for your reply" count once for the whole app so the sidebar, the mobile menu
 * button and the chat itself always agree. Signed-out visitors never poll.
 */
export function ChatNotificationsProvider({ children }: { children: ReactNode }) {
  const fetchSession = useServerFn(getSessionFn)
  const fetchNotifications = useServerFn(chatNotificationsFn)

  const { data: session } = useQuery({
    queryKey: ['session'],
    queryFn: () => fetchSession(),
    staleTime: 0,
  })

  const { data } = useQuery({
    queryKey: CHAT_NOTIFICATIONS_KEY,
    queryFn: () => fetchNotifications(),
    enabled: Boolean(session),
    refetchInterval: 5000,
    refetchIntervalInBackground: false,
    staleTime: 0,
  })

  const summary = data?.ok ? data.data : NO_NOTIFICATIONS

  return <ChatNotificationsContext.Provider value={summary}>{children}</ChatNotificationsContext.Provider>
}

export function useChatNotifications(): ChatNotificationSummary {
  return useContext(ChatNotificationsContext)
}
