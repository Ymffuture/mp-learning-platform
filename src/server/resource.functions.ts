import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { runAction } from '@/lib/errors'
import { createResource, listResources } from './resource.server'

const schema = z.object({
  subject: z.string().max(40),
  grade: z.number().int().min(8).max(12),
  kind: z.enum(['question_paper', 'notes', 'solution']),
  title: z.string().trim().min(3).max(150),
  body: z.string().max(30_000),
  file: z.object({ name: z.string().max(120), base64: z.string().max(4_200_000) }).optional(),
})

export const listResourcesFn = createServerFn({ method: 'GET' }).handler(async () => runAction(() => listResources()))
export const createResourceFn = createServerFn({ method: 'POST' })
  .validator(schema)
  .handler(async ({ data }) => runAction(() => createResource(data)))
