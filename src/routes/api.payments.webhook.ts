import { createFileRoute } from '@tanstack/react-router'
import { handlePaymentWebhook } from '@/server/payment.server'

export const Route = createFileRoute('/api/payments/webhook')({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const rawBody = await request.text()
        const stripeSignature = request.headers.get('stripe-signature')
        const devSignature = request.headers.get('x-mp-signature')
        if (stripeSignature) {
          const result = await handlePaymentWebhook(rawBody, stripeSignature, 'stripe')
          return Response.json(result.body, { status: result.status })
        }
        if (devSignature) {
          const result = await handlePaymentWebhook(rawBody, devSignature, 'dev')
          return Response.json(result.body, { status: result.status })
        }
        return Response.json({ error: 'Missing webhook signature.' }, { status: 400 })
      },
    },
  },
})
