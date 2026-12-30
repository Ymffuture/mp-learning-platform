import { createServerFn } from '@tanstack/react-start'
import { runAction } from '@/lib/errors'
import { completeGoogleSignUpSchema } from '@/lib/schemas'
import { completeGoogleSignUp, getPendingGoogleSignUp } from './google.server'

export const googlePendingSignUpFn = createServerFn({ method: 'GET' }).handler(async () => {
  return getPendingGoogleSignUp()
})

export const completeGoogleSignUpFn = createServerFn({ method: 'POST' })
  .validator(completeGoogleSignUpSchema)
  .handler(async ({ data }) => runAction(() => completeGoogleSignUp(data)))
