import { createFileRoute } from '@tanstack/react-router'
import { runRenewalReminders } from '@/server/renewal.server'

function isAuthorised(request: Request): boolean {
  const secret = process.env.CRON_SECRET?.trim()
  if (secret) return request.headers.get('authorization') === `Bearer ${secret}`
  if (process.env.NODE_ENV !== 'production') return true
  const userAgent = request.headers.get('user-agent') ?? ''
  return request.headers.get('x-vercel-cron') === '1' || userAgent.includes('vercel-cron')
}

async function handle(request: Request): Promise<Response> {
  if (!isAuthorised(request)) {
    return Response.json({ ok: false, error: 'Unauthorized' }, { status: 401 })
  }
  try {
    const result = await runRenewalReminders()
    console.info('[renewals] Reminder run:', result)
    return Response.json({ ok: true, ...result })
  } catch (error) {
    console.error('[renewals] Reminder run failed:', error)
    return Response.json({ ok: false, error: 'Reminder run failed.' }, { status: 500 })
  }
}

export const Route = createFileRoute('/api/cron/renewal-reminders')({
  server: {
    handlers: {
      GET: async ({ request }) => handle(request),
      POST: async ({ request }) => handle(request),
    },
  },
})
