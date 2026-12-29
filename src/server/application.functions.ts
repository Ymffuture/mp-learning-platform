import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { runAction } from '@/lib/errors'
import { applicationDataSchema } from '@/lib/schemas'
import {
  getApplicationStatus,
  getRegistrationState,
  saveApplicationDraft,
  submitApplication,
} from './application.server'

const draftSchema = z.object({
  data: z.record(z.string(), z.unknown()),
})

export const getRegistrationStateFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => getRegistrationState())
})

export const saveApplicationDraftFn = createServerFn({ method: 'POST' })
  .validator(draftSchema)
  .handler(async ({ data }) => runAction(() => saveApplicationDraft({ data: data.data })))

export const submitApplicationFn = createServerFn({ method: 'POST' })
  .validator(applicationDataSchema)
  .handler(async ({ data }) => runAction(() => submitApplication(data)))

export const getApplicationStatusFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => getApplicationStatus())
})
