import { createServerFn } from '@tanstack/react-start'
import { runAction } from '@/lib/errors'
import {
  adminTutorReplySchema,
  adminTutorThreadSchema,
  chatSyncSchema,
  chatTypingSchema,
  lastMinuteHelpSchema,
  tutorMessageSchema,
} from '@/lib/schemas'
import {
  adminGetTutorThread,
  adminListTutorThreads,
  adminMarkTutorThreadRead,
  adminSendTutorMessage,
  getChatNotificationSummary,
  getMyTutorChat,
  markStudentChatRead,
  requestLastMinuteHelp,
  sendStudentTutorMessage,
  setChatTyping,
  studentChatHeartbeat,
  syncChatState,
  tutorHeartbeat,
} from './tutor.server'

export const getMyTutorChatFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => getMyTutorChat())
})

export const chatNotificationsFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => getChatNotificationSummary())
})

export const sendTutorMessageFn = createServerFn({ method: 'POST' })
  .validator(tutorMessageSchema)
  .handler(async ({ data }) => runAction(() => sendStudentTutorMessage(data)))

export const requestLastMinuteHelpFn = createServerFn({ method: 'POST' })
  .validator(lastMinuteHelpSchema)
  .handler(async ({ data }) => runAction(() => requestLastMinuteHelp(data)))

export const tutorHeartbeatFn = createServerFn({ method: 'POST' }).handler(async () => {
  return runAction(() => tutorHeartbeat())
})

export const studentHeartbeatFn = createServerFn({ method: 'POST' }).handler(async () => {
  return runAction(() => studentChatHeartbeat())
})

export const markStudentChatReadFn = createServerFn({ method: 'POST' }).handler(async () => {
  return runAction(() => markStudentChatRead())
})

export const setChatTypingFn = createServerFn({ method: 'POST' })
  .validator(chatTypingSchema)
  .handler(async ({ data }) => runAction(() => setChatTyping(data)))

export const syncChatStateFn = createServerFn({ method: 'POST' })
  .validator(chatSyncSchema)
  .handler(async ({ data }) => runAction(() => syncChatState(data)))

export const adminListTutorThreadsFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => adminListTutorThreads())
})

export const adminGetTutorThreadFn = createServerFn({ method: 'GET' })
  .validator(adminTutorThreadSchema)
  .handler(async ({ data }) => runAction(() => adminGetTutorThread(data)))

export const adminMarkTutorThreadReadFn = createServerFn({ method: 'POST' })
  .validator(adminTutorThreadSchema)
  .handler(async ({ data }) => runAction(() => adminMarkTutorThreadRead(data)))

export const adminSendTutorMessageFn = createServerFn({ method: 'POST' })
  .validator(adminTutorReplySchema)
  .handler(async ({ data }) => runAction(() => adminSendTutorMessage(data)))
