import { createFileRoute } from '@tanstack/react-router'
import { GOOGLE_STATE_COOKIE, handleGoogleCallback, readCookieValue } from '@/server/google.server'

const ERROR_REDIRECTS: Record<string, string> = {
  not_configured: '/account/login?oauth=google_not_configured',
  cancelled: '/account/login?oauth=google_cancelled',
  state_invalid: '/account/login?oauth=google_state_invalid',
  email_unverified: '/account/login?oauth=google_email_unverified',
}

export const Route = createFileRoute('/api/auth/google_/callback')({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url)
        const result = await handleGoogleCallback({
          stateCookie: readCookieValue(request.headers.get('cookie'), GOOGLE_STATE_COOKIE),
          code: url.searchParams.get('code'),
          state: url.searchParams.get('state'),
          error: url.searchParams.get('error'),
        })

        const location =
          result.kind === 'signed_in'
            ? result.redirectTarget
            : result.kind === 'needs_profile'
              ? '/account/complete-google'
              : (ERROR_REDIRECTS[result.code] ?? '/account/login?oauth=google_failed')

        const headers = new Headers({ Location: location, 'Cache-Control': 'no-store' })
        for (const cookie of result.setCookies) headers.append('Set-Cookie', cookie)
        return new Response(null, { status: 302, headers })
      },
    },
  },
})
