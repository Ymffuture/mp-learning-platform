import { createFileRoute } from '@tanstack/react-router'
import { safeRedirectTarget } from '@/lib/guards'
import { canonicalStartUrl, startGoogleAuth } from '@/server/google.server'

export const Route = createFileRoute('/api/auth/google')({
  server: {
    handlers: {
      GET: ({ request }) => {
        const canonical = canonicalStartUrl(request)
        if (canonical) {
          return new Response(null, { status: 302, headers: { Location: canonical, 'Cache-Control': 'no-store' } })
        }

        const url = new URL(request.url)
        const redirectTarget = safeRedirectTarget(url.searchParams.get('redirect'))
        const result = startGoogleAuth(redirectTarget)

        if ('error' in result) {
          return new Response(null, {
            status: 302,
            headers: { Location: '/account/login?oauth=google_not_configured', 'Cache-Control': 'no-store' },
          })
        }

        const headers = new Headers({ Location: result.url, 'Cache-Control': 'no-store' })
        for (const cookie of result.setCookies) headers.append('Set-Cookie', cookie)
        return new Response(null, { status: 302, headers })
      },
    },
  },
})
