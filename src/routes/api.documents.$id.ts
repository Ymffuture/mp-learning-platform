import { createFileRoute } from '@tanstack/react-router'
import { AppError } from '@/lib/errors'
import { getDocumentForUser } from '@/server/uploads.server'

export const Route = createFileRoute('/api/documents/$id')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const file = await getDocumentForUser(params.id)
          return new Response(new Uint8Array(file.bytes), {
            status: 200,
            headers: {
              'Content-Type': file.mime,
              'Content-Length': String(file.bytes.length),
              'Content-Disposition': `inline; filename="${file.filename.replace(/"/g, '')}"`,
              'Cache-Control': 'private, no-store',
              'X-Content-Type-Options': 'nosniff',
            },
          })
        } catch (error) {
          const code = error instanceof AppError ? error.code : 'INTERNAL'
          if (code === 'UNAUTHENTICATED') return Response.json({ error: 'Sign in to open this document.' }, { status: 401 })
          if (code === 'FORBIDDEN') return Response.json({ error: 'You do not have access to this document.' }, { status: 403 })
          if (code === 'NOT_FOUND') return Response.json({ error: 'Document not found.' }, { status: 404 })
          console.error('[documents] Download failed:', error)
          return Response.json({ error: 'Could not open document.' }, { status: 500 })
        }
      },
    },
  },
})
