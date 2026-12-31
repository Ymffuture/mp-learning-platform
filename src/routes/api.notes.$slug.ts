import { createFileRoute } from '@tanstack/react-router'
import { getNotesDownload } from '@/server/lesson.server'

export const Route = createFileRoute('/api/notes/$slug')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const file = await getNotesDownload(params.slug)
          if (!file) {
            return Response.json({ error: 'Notes not found for your grade.' }, { status: 404 })
          }
          return new Response(file.content, {
            status: 200,
            headers: {
              'Content-Type': 'text/markdown; charset=utf-8',
              'Content-Disposition': `attachment; filename="${file.filename}"`,
              'Cache-Control': 'private, no-store',
              'X-Content-Type-Options': 'nosniff',
            },
          })
        } catch (error) {
          const code = error instanceof Error && 'code' in error ? String((error as { code?: string }).code) : ''
          if (code === 'UNAUTHENTICATED') {
            return Response.json({ error: 'Sign in to download notes.' }, { status: 401 })
          }
          if (code === 'PAYMENT_REQUIRED') {
            return Response.json({ error: 'Notes unlock after payment.' }, { status: 402 })
          }
          if (code === 'STUDENT_ONLY' || code === 'FORBIDDEN') {
            return Response.json({ error: 'Student access required.' }, { status: 403 })
          }
          console.error('[notes] Download failed:', error)
          return Response.json({ error: 'Could not download notes.' }, { status: 500 })
        }
      },
    },
  },
})
