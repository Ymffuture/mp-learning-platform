import { createServerFn } from '@tanstack/react-start'
import { runAction } from '@/lib/errors'
import { devPaymentSchema, paymentIntentSchema } from '@/lib/schemas'
import {
  adminListPayments,
  createPaymentIntent,
  listMyPayments,
  simulateDevPayment,
} from './payment.server'

export const createPaymentIntentFn = createServerFn({ method: 'POST' })
  .validator(paymentIntentSchema)
  .handler(async ({ data }) => runAction(() => createPaymentIntent(data)))

export const listMyPaymentsFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => listMyPayments())
})

export const simulateDevPaymentFn = createServerFn({ method: 'POST' })
  .validator(devPaymentSchema)
  .handler(async ({ data }) => runAction(() => simulateDevPayment(data)))

export const adminListPaymentsFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => adminListPayments())
})
