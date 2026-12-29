import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useForm } from '@tanstack/react-form'
import { CheckCircle2 } from 'lucide-react'
import { useState } from 'react'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/Field'
import { Notice } from '@/components/ui/PageHeader'
import { fieldError, zodFieldError } from '@/lib/form'
import { passwordSchema } from '@/lib/schemas'
import { resetPasswordFn } from '@/server/auth.functions'

export const Route = createFileRoute('/account/reset-password')({
  head: () => ({
    meta: [
      { title: 'Choose a new password | MP Academy' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { token?: string } => ({
    token: typeof search.token === 'string' ? search.token : undefined,
  }),
  component: ResetPasswordPage,
})

function ResetPasswordPage() {
  const { token } = Route.useSearch()
  const resetPassword = useServerFn(resetPasswordFn)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [done, setDone] = useState(false)
  const [invalidLink, setInvalidLink] = useState(false)

  const form = useForm({
    defaultValues: { password: '', confirmPassword: '' },
    onSubmit: async ({ value }) => {
      if (!token) {
        setInvalidLink(true)
        return
      }
      setPending(true)
      setError(null)
      try {
        const response = await resetPassword({ data: { token, password: value.password } })
        if (!response.ok) {
          if (response.code === 'INVALID_TOKEN') setInvalidLink(true)
          setError(response.error)
          return
        }
        setDone(true)
      } catch {
        setError('Could not reset your password right now. Check your connection and try again.')
      } finally {
        setPending(false)
      }
    },
  })

  return (
    <AuthLayout
      eyebrow="Account recovery"
      title={done ? 'Password updated.' : 'Choose a new password.'}
      description={done ? undefined : 'Your new password must be at least 12 characters and include a letter and a number. For security, this link works only once.'}
      asideTitle="Back on the trail in under a minute."
      asideText="After a successful reset, every existing session is closed. Sign in with your new password to continue where you left off."
      asidePoints={[
        'Use a unique password you do not use elsewhere',
        'Reset links are single-use and expire after 30 minutes',
        'All old sessions are revoked when the reset succeeds',
      ]}
    >
      {done ? (
        <>
          <div className="flex items-start gap-4 border border-teal/35 bg-[#eaf5f3] p-5">
            <CheckCircle2 size={24} className="mt-0.5 flex-none text-teal-deep" aria-hidden="true" />
            <div>
              <p className="font-display font-semibold text-navy">Your password has been changed</p>
              <p className="mt-1.5 text-sm leading-relaxed text-[#40586c]">
                All old sessions have been signed out. Use your new password to sign in again.
              </p>
            </div>
          </div>
          <Link to="/account/login" className="btn btn-primary btn-lg btn-block mt-6">
            <span>Continue to sign in</span>
            <span className="btn-chevron" aria-hidden="true">→</span>
          </Link>
        </>
      ) : invalidLink || !token ? (
        <>
          <Notice tone="danger" title="This reset link is not valid">
            It may have expired, already been used, or been copied incompletely. Request a fresh single-use link to try again.
          </Notice>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/account/forgot-password" className="btn btn-primary">
              <span>Request a new link</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
            <Link to="/account/login" className="btn btn-secondary">
              <span>Back to sign in</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
          </div>
        </>
      ) : (
        <>
          {error && (
            <div className="mb-5">
              <Notice tone="danger" title="Password not changed">{error}</Notice>
            </div>
          )}
          <form
            method="post"
            className="flex flex-col gap-5"
            noValidate
            onSubmit={(event) => {
              event.preventDefault()
              event.stopPropagation()
              form.handleSubmit()
            }}
          >
            <form.Field
              name="password"
              validators={{ onChange: ({ value }) => zodFieldError(passwordSchema.safeParse(value)) }}
            >
              {(field) => (
                <TextField
                  id="reset-password"
                  name={field.name}
                  type="password"
                  label="New password"
                  placeholder="At least 12 characters"
                  autoComplete="new-password"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  error={field.state.meta.isTouched ? fieldError(field.state.meta.errors[0]) : undefined}
                  hint="At least 12 characters, including a letter and a number."
                  required
                />
              )}
            </form.Field>

            <form.Field
              name="confirmPassword"
              validators={{
                onChange: ({ value, fieldApi }) => {
                  if (!value) return 'Confirm your new password.'
                  return value === fieldApi.form.getFieldValue('password') ? undefined : 'The passwords do not match.'
                },
              }}
            >
              {(field) => (
                <TextField
                  id="reset-confirm-password"
                  name={field.name}
                  type="password"
                  label="Confirm new password"
                  placeholder="Re-enter your new password"
                  autoComplete="new-password"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => field.handleChange(event.target.value)}
                  error={field.state.meta.isTouched ? fieldError(field.state.meta.errors[0]) : undefined}
                  required
                />
              )}
            </form.Field>

            <form.Subscribe selector={(state) => state.canSubmit}>
              {(canSubmit) => (
                <Button type="submit" size="lg" block loading={pending} disabled={!canSubmit || pending}>
                  Save new password
                </Button>
              )}
            </form.Subscribe>
          </form>
          <p className="mt-6 border-t border-mist pt-5 text-sm text-[#52697c]">
            Link expired?{' '}
            <Link to="/account/forgot-password" className="font-semibold text-teal-deep underline decoration-gold decoration-2 underline-offset-4 hover:text-navy">
              Request a new one
            </Link>
            .
          </p>
        </>
      )}
    </AuthLayout>
  )
}
