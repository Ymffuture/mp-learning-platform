import { createServerFn } from '@tanstack/react-start'
import { runAction } from '@/lib/errors'
import { sonaMessageSchema } from '@/lib/schemas'
import { askSona } from './sona.server'

export const askSonaFn = createServerFn({ method: 'POST' })
  .validator(sonaMessageSchema)
  .handler(async ({ data }) => runAction(() => askSona(data)))
