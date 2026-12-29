import { createServerFn } from '@tanstack/react-start'
import { runAction } from '@/lib/errors'
import {
  forgotPasswordSchema,
  resendVerificationSchema,
  resetPasswordSchema,
  signInSchema,
  signUpSchema,
  verifyEmailSchema,
} from '@/lib/schemas'
import {
  destroySession,
  forgotPassword,
  getCurrentUser,
  resendVerification,
  resetPassword,
  signIn,
  signUp,
  verifyEmail,
} from './auth.server'
import { isLocalDatabase } from './db.server'

export const getSessionFn = createServerFn({ method: 'GET' }).handler(async () => {
  return getCurrentUser()
})

export const demoAccessFn = createServerFn({ method: 'GET' }).handler(async () => ({
  enabled: isLocalDatabase(),
}))

export const signUpFn = createServerFn({ method: 'POST' })
  .validator(signUpSchema)
  .handler(async ({ data }) => runAction(() => signUp(data)))

export const signInFn = createServerFn({ method: 'POST' })
  .validator(signInSchema)
  .handler(async ({ data }) => runAction(() => signIn(data)))

export const signOutFn = createServerFn({ method: 'POST' }).handler(async () => {
  return runAction(async () => {
    await destroySession()
    return null
  })
})

export const verifyEmailFn = createServerFn({ method: 'POST' })
  .validator(verifyEmailSchema)
  .handler(async ({ data }) => runAction(() => verifyEmail(data.token)))

export const resendVerificationFn = createServerFn({ method: 'POST' })
  .validator(resendVerificationSchema)
  .handler(async ({ data }) => runAction(() => resendVerification(data)))

export const forgotPasswordFn = createServerFn({ method: 'POST' })
  .validator(forgotPasswordSchema)
  .handler(async ({ data }) => runAction(() => forgotPassword(data)))

export const resetPasswordFn = createServerFn({ method: 'POST' })
  .validator(resetPasswordSchema)
  .handler(async ({ data }) =>
    runAction(async () => {
      await resetPassword(data.token, data.password)
      return null
    }),
  )
