import { createFileRoute } from '@tanstack/react-router'
import { AppError } from '@/lib/errors'
import { getResourceFile } from '@/server/resource.server'

export const Route = createFileRoute('/api/resources/$id')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const file = await getResourceFile(params.id)
          if (!file) return Response.json({ error: 'Not found.' }, { status: 404 })
          return new Response(new Uint8Array(file.content), {
            headers: { 'Content-Type': 'application/pdf', 'Content-Disposition': `attachment; filename="${file.name}"`, 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
          })
        } catch (error) {
          if (error instanceof AppError) return Response.json({ error: error.message }, { status: 403 })
          console.error('[resources] Download failed:', error)
          return Response.json({ error: 'Could not download.' }, { status: 500 })
        }
      },
    },
  },
})
