import { createServerFn } from '@tanstack/react-start'
import { runAction } from '@/lib/errors'
import {
  adminTutorReplySchema,
  adminTutorThreadSchema,
  lastMinuteHelpSchema,
  tutorMessageSchema,
} from '@/lib/schemas'
import {
  adminGetTutorThread,
  adminListTutorThreads,
  adminSendTutorMessage,
  getMyTutorChat,
  requestLastMinuteHelp,
  sendStudentTutorMessage,
  tutorHeartbeat,
} from './tutor.server'

export const getMyTutorChatFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => getMyTutorChat())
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

export const adminListTutorThreadsFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => adminListTutorThreads())
})

export const adminGetTutorThreadFn = createServerFn({ method: 'GET' })
  .validator(adminTutorThreadSchema)
  .handler(async ({ data }) => runAction(() => adminGetTutorThread(data)))

export const adminSendTutorMessageFn = createServerFn({ method: 'POST' })
  .validator(adminTutorReplySchema)
  .handler(async ({ data }) => runAction(() => adminSendTutorMessage(data)))
