import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useForm } from '@tanstack/react-form'
import { useState } from 'react'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/Field'
import { Notice } from '@/components/ui/PageHeader'
import { fieldError, zodFieldError } from '@/lib/form'
import { emailSchema } from '@/lib/schemas'
import { forgotPasswordFn } from '@/server/auth.functions'

export const Route = createFileRoute('/account/forgot-password')({
  head: () => ({
    meta: [
      { title: 'Forgot password | MP Academy' },
      { name: 'description', content: 'Request a single-use password reset link for your MP Academy account.' },
    ],
  }),
  component: ForgotPasswordPage,
})

function ForgotPasswordPage() {
  const forgotPassword = useServerFn(forgotPasswordFn)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [sent, setSent] = useState<{ devResetUrl?: string } | null>(null)

  const form = useForm({
    defaultValues: { email: '' },
    onSubmit: async ({ value }) => {
      setPending(true)
      setError(null)
      try {
        const response = await forgotPassword({ data: { email: value.email } })
        if (!response.ok) {
          setError(response.error)
          return
        }
        setSent({ devResetUrl: response.data.devResetUrl })
      } catch {
        setError('Could not send the request right now. Check your connection and try again.')
      } finally {
        setPending(false)
      }
    },
  })

  return (
    <AuthLayout
      eyebrow="Account recovery"
      title="Reset your password."
      description="Enter the email address linked to your account. If it matches a verified account, we will prepare a single-use reset link that expires in 30 minutes."
      asideTitle="A short link, a clean reset."
      asideText="For your security, reset links can only be used once. After you set a new password, every existing session on your account is signed out."
      asidePoints={[
        'Reset links expire after 30 minutes',
        'Only the most recent reset link works',
        'All active sessions are ended after a reset',
      ]}
    >
      {sent ? (
        <>
          <Notice tone="success" title="Check your email">
            If a verified account exists for that address, a password reset link is on its way. For privacy, we do not confirm whether an account exists.
          </Notice>
          {sent.devResetUrl && (
            <div className="mt-5 border border-dashed border-line bg-paper p-5">
              <p className="eyebrow">Local preview only</p>
              <p className="mt-2 text-sm leading-relaxed text-[#52697c]">
                Email delivery is not connected in this workspace, so your single-use reset link is shown here. It expires in 30 minutes.
              </p>
              <a href={sent.devResetUrl} className="btn btn-primary btn-block mt-4">
                <span>Open reset link</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </a>
            </div>
          )}
          <div className="mt-6 flex flex-wrap gap-3">
            <button type="button" className="btn btn-secondary" onClick={() => setSent(null)}>
              <span>Use a different email</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </button>
            <Link to="/account/login" className="btn btn-ghost">
              <span>Back to sign in</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
          </div>
        </>
      ) : (
        <>
          {error && (
            <div className="mb-5">
              <Notice tone="danger" title="Request not sent">{error}</Notice>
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
              name="email"
              validators={{ onChange: ({ value }) => zodFieldError(emailSchema.safeParse(value)) }}
            >
              {(field) => (
                <TextField
                  id="forgot-email"
                  name={field.name}
                  type="email"
                  label="Email address"
                  placeholder="you@example.co.za"
                  autoComplete="email"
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
                  Send reset link
                </Button>
              )}
            </form.Subscribe>
          </form>
          <p className="mt-6 border-t border-mist pt-5 text-sm text-[#52697c]">
            Remembered it?{' '}
            <Link to="/account/login" className="font-semibold text-teal-deep underline decoration-gold decoration-2 underline-offset-4 hover:text-navy">
              Back to sign in
            </Link>
            .
          </p>
        </>
      )}
    </AuthLayout>
  )
}
