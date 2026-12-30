import { createServerFn } from '@tanstack/react-start'
import { runAction } from '@/lib/errors'
import { assignmentSlugSchema, submitAssignmentSchema } from '@/lib/schemas'
import { getAssignment, getAssignments, submitAssignment } from './assignment.server'

export const getAssignmentsFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => getAssignments())
})

export const getAssignmentFn = createServerFn({ method: 'GET' })
  .validator(assignmentSlugSchema)
  .handler(async ({ data }) => runAction(() => getAssignment(data)))

export const submitAssignmentFn = createServerFn({ method: 'POST' })
  .validator(submitAssignmentSchema)
  .handler(async ({ data }) => runAction(() => submitAssignment(data)))
