import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { runAction } from '@/lib/errors'
import { deleteUpload, uploadDocument } from './uploads.server'

const uploadSchema = z.object({
  kind: z.enum(['id', 'results', 'consent']),
  originalName: z.string().min(1).max(180),
  mime: z.string().max(80),
  dataBase64: z.string().min(1).max(7_000_000),
})

const deleteSchema = z.object({ id: z.string().uuid() })

export const uploadDocumentFn = createServerFn({ method: 'POST' })
  .validator(uploadSchema)
  .handler(async ({ data }) => runAction(() => uploadDocument(data)))

export const deleteUploadFn = createServerFn({ method: 'POST' })
  .validator(deleteSchema)
  .handler(async ({ data }) => runAction(async () => { await deleteUpload(data); return null }))
