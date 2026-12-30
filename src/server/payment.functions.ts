import { createServerFn } from '@tanstack/react-start'
import { runAction } from '@/lib/errors'
import { adminManualPaymentReviewSchema, devPaymentSchema, manualPaymentSchema, paymentIntentSchema } from '@/lib/schemas'
import {
  adminListPayments,
  adminReviewManualPayment,
  createPaymentIntent,
  listMyPayments,
  simulateDevPayment,
  submitManualPayment,
} from './payment.server'

export const createPaymentIntentFn = createServerFn({ method: 'POST' })
  .validator(paymentIntentSchema)
  .handler(async ({ data }) => runAction(() => createPaymentIntent(data)))

export const submitManualPaymentFn = createServerFn({ method: 'POST' })
  .validator(manualPaymentSchema)
  .handler(async ({ data }) => runAction(() => submitManualPayment(data)))

export const listMyPaymentsFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => listMyPayments())
})

export const simulateDevPaymentFn = createServerFn({ method: 'POST' })
  .validator(devPaymentSchema)
  .handler(async ({ data }) => runAction(() => simulateDevPayment(data)))

export const adminListPaymentsFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => adminListPayments())
})

export const adminReviewManualPaymentFn = createServerFn({ method: 'POST' })
  .validator(adminManualPaymentReviewSchema)
  .handler(async ({ data }) => runAction(() => adminReviewManualPayment(data)))
