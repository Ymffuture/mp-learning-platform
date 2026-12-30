import { createFileRoute } from '@tanstack/react-router'
import { AppError } from '@/lib/errors'
import { getAvatarImage } from '@/server/profile.server'

export const Route = createFileRoute('/api/avatars/$id')({
  server: {
    handlers: {
      GET: async ({ params }) => {
        try {
          const image = await getAvatarImage(params.id)
          return new Response(new Uint8Array(image.bytes), {
            status: 200,
            headers: {
              'Content-Type': image.mime,
              'Content-Length': String(image.bytes.length),
              'Content-Disposition': 'inline',
              'Cache-Control': 'private, max-age=300',
              'Cross-Origin-Resource-Policy': 'same-origin',
              'X-Content-Type-Options': 'nosniff',
            },
          })
        } catch (error) {
          const code = error instanceof AppError ? error.code : 'INTERNAL'
          if (code === 'UNAUTHENTICATED') return Response.json({ error: 'Sign in to view profile photos.' }, { status: 401 })
          if (code === 'NOT_FOUND') return Response.json({ error: 'Profile photo not found.' }, { status: 404 })
          if (code === 'STORAGE_NOT_CONFIGURED') return Response.json({ error: 'Photo storage is not configured.' }, { status: 503 })
          console.error('[avatars] Could not serve profile photo:', error)
          return Response.json({ error: 'Could not load profile photo.' }, { status: 500 })
        }
      },
    },
  },
})
