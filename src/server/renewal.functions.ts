import { createServerFn } from '@tanstack/react-start'
import { runAction } from '@/lib/errors'
import { chargeCheckoutSchema, chargeManualPaymentSchema, renewalChargeSchema } from '@/lib/schemas'
import {
  createRenewalCharge,
  getRenewalOverview,
  startChargeCheckout,
  submitChargeManual,
} from './renewal.server'

export const getRenewalOverviewFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => getRenewalOverview())
})

export const createRenewalChargeFn = createServerFn({ method: 'POST' })
  .validator(renewalChargeSchema)
  .handler(async ({ data }) => runAction(() => createRenewalCharge(data)))

export const startChargeCheckoutFn = createServerFn({ method: 'POST' })
  .validator(chargeCheckoutSchema)
  .handler(async ({ data }) => runAction(() => startChargeCheckout(data)))

export const submitChargeManualFn = createServerFn({ method: 'POST' })
  .validator(chargeManualPaymentSchema)
  .handler(async ({ data }) => runAction(() => submitChargeManual(data)))
