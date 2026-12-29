import { createServerFn } from '@tanstack/react-start'
import { runAction } from '@/lib/errors'
import { adminStatusSchema } from '@/lib/schemas'
import { adminListApplications, adminUpdateApplicationStatus } from './application.server'

export const adminListApplicationsFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => adminListApplications())
})

export const adminUpdateApplicationStatusFn = createServerFn({ method: 'POST' })
  .validator(adminStatusSchema)
  .handler(async ({ data }) => runAction(() => adminUpdateApplicationStatus(data)))
