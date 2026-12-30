import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useForm } from '@tanstack/react-form'
import { ArrowUpRight } from 'lucide-react'
import { useState } from 'react'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { AuthDivider, GoogleAuthButton } from '@/components/auth/GoogleAuthButton'
import { Button } from '@/components/ui/Button'
import { FieldShell, TextField } from '@/components/ui/Field'
import { Notice } from '@/components/ui/PageHeader'
import { fieldError, zodFieldError } from '@/lib/form'
import { safeRedirectTarget } from '@/lib/guards'
import { emailSchema, signInSchema } from '@/lib/schemas'
import { demoAccessFn, getSessionFn, resendVerificationFn, signInFn } from '@/server/auth.functions'

export const Route = createFileRoute('/account/login')({
  head: () => ({
    meta: [
      { title: 'Sign in | MP Academy' },
      { name: 'description', content: 'Sign in to your MP Academy learner or admin account.' },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { redirect?: string; oauth?: string } => ({
    redirect: typeof search.redirect === 'string' ? search.redirect : undefined,
    oauth: typeof search.oauth === 'string' ? search.oauth : undefined,
  }),
  component: LoginPage,
})

type AuthError = { message: string; code: string } | null

const OAUTH_NOTICES: Record<string, { tone: 'info' | 'warning' | 'danger'; title: string; message: string }> = {
  google_not_configured: {
    tone: 'warning',
    title: 'Google sign-in is not set up yet',
    message: 'Google sign-in needs to be configured on this site before it can be used. Sign in with your email and password for now.',
  },
  google_cancelled: {
    tone: 'info',
    title: 'Google sign-in was cancelled',
    message: 'No changes were made to your account. You can try again whenever you are ready.',
  },
  google_state_invalid: {
    tone: 'danger',
    title: 'Google sign-in could not be verified',
    message: 'That sign-in attempt expired or did not start from this site. Choose “Continue with Google” to try again.',
  },
  google_email_unverified: {
    tone: 'danger',
    title: 'Google email not verified',
    message: 'Your Google account email is not verified, so we could not sign you in with it.',
  },
  google_failed: {
    tone: 'danger',
    title: 'Google sign-in unsuccessful',
    message: 'We could not complete Google sign-in. Please try again in a moment.',
  },
}

function LoginPage() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const search = Route.useSearch()
  const fetchSession = useServerFn(getSessionFn)
  const fetchDemoAccess = useServerFn(demoAccessFn)
  const signIn = useServerFn(signInFn)
  const resend = useServerFn(resendVerificationFn)

  const { data: currentUser } = useQuery({ queryKey: ['session'], queryFn: () => fetchSession(), staleTime: 0 })
  const { data: demoAccess } = useQuery({ queryKey: ['demo-access'], queryFn: () => fetchDemoAccess(), staleTime: Infinity })
  const [serverError, setServerError] = useState<AuthError>(null)
  const [pending, setPending] = useState(false)
  const [resendPending, setResendPending] = useState(false)
  const [resendResult, setResendResult] = useState<{ message: string; devLink?: string } | null>(null)
  const [demoPending, setDemoPending] = useState<'student' | 'admin' | null>(null)

  async function finishSignIn(email: string, password: string) {
    setServerError(null)
    setResendResult(null)
    const response = await signIn({ data: { email, password } })
    if (!response.ok) {
      setServerError({ message: response.error, code: response.code })
      return
    }
    queryClient.setQueryData(['session'], response.data)
    await queryClient.invalidateQueries()
    const redirectTarget = safeRedirectTarget(search.redirect)
    const destination = redirectTarget ?? (response.data.role === 'admin' ? '/admin/applications' : '/account/dashboard')
    await router.navigate({ to: destination as never })
  }

  const form = useForm({
    defaultValues: { email: '', password: '' },
    onSubmit: async ({ value }) => {
      setPending(true)
      try {
        await finishSignIn(value.email, value.password)
      } catch {
        setServerError({ message: 'Could not reach the sign-in service. Check your connection and try again.', code: 'NETWORK' })
      } finally {
        setPending(false)
      }
    },
  })

  async function runDemo(role: 'student' | 'admin') {
    setDemoPending(role)
    setServerError(null)
    try {
      const credentials = role === 'student'
        ? { email: 'student@mpacademy.co.za', password: 'MPstudent#2026' }
        : { email: 'admin@mpacademy.co.za', password: 'MPadmin#2026' }
      form.setFieldValue('email', credentials.email)
      form.setFieldValue('password', credentials.password)
      await finishSignIn(credentials.email, credentials.password)
    } catch {
      setServerError({ message: 'Could not reach the sign-in service. Please try again.', code: 'NETWORK' })
    } finally {
      setDemoPending(null)
    }
  }

  async function handleResend() {
    const email = String(form.getFieldValue('email') ?? '')
    const check = emailSchema.safeParse(email)
    if (!check.success) {
      setResendResult({ message: check.error.issues[0]?.message ?? 'Enter your email address first.' })
      return
    }
    setResendPending(true)
    setResendResult(null)
    try {
      const response = await resend({ data: { email: check.data } })
      if (!response.ok) {
        setResendResult({ message: response.error })
      } else {
        setResendResult({
          message: 'If that account still needs verification, a fresh link has been prepared.',
          devLink: response.data.devVerifyUrl,
        })
      }
    } catch {
      setResendResult({ message: 'Could not request a new link right now. Please try again.' })
    } finally {
      setResendPending(false)
    }
  }

  const oauthNotice = search.oauth
    ? (OAUTH_NOTICES[search.oauth] ?? {
        tone: 'danger' as const,
        title: 'Google sign-in unsuccessful',
        message: 'We could not complete Google sign-in. Please try again in a moment.',
      })
    : null

  return (
    <AuthLayout
      eyebrow="Welcome back"
      title="Pick up where you left off."
      description="Sign in to continue your lessons, sit an assessment, or track your application."
      asideTitle="Your route is still here."
      asideText="Every lesson you complete, every paper you submit and every application update is saved to your learner account."
      asidePoints={[
        'Grade-specific lessons and downloadable notes',
        'Entrance papers and topic quizzes with clear retake rules',
        'One application tracker from submission to decision',
      ]}
    >
      {currentUser && (
        <div className="mb-6">
          <Notice
            tone="info"
            title={`You are already signed in as ${currentUser.email}`}
            action={
              <Link
                to={currentUser.role === 'admin' ? '/admin/applications' : '/account/dashboard'}
                className="btn btn-secondary btn-sm"
              >
                <span>Continue</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            }
          >
            Signing in below will switch to another account on this device.
          </Notice>
        </div>
      )}

      {oauthNotice && (
        <div className="mb-5">
          <Notice tone={oauthNotice.tone} title={oauthNotice.title}>
            {oauthNotice.message}
          </Notice>
        </div>
      )}

      <GoogleAuthButton redirect={search.redirect} />
      <AuthDivider>or sign in with email</AuthDivider>

      {serverError && (
        <div className="mb-5">
          <Notice tone="danger" title="Sign-in unsuccessful">
            {serverError.message}
            {serverError.code === 'EMAIL_NOT_VERIFIED' && (
              <span className="mt-3 block">
                <button type="button" className="btn btn-secondary btn-sm" disabled={resendPending} onClick={handleResend}>
                  <span>{resendPending ? 'Preparing link…' : 'Resend verification link'}</span>
                  <span className="btn-chevron" aria-hidden="true">→</span>
                </button>
              </span>
            )}
          </Notice>
        </div>
      )}

      {resendResult && (
        <div className="mb-5">
          <Notice tone={resendResult.devLink ? 'success' : 'info'} title="Verification link">
            {resendResult.message}
            {resendResult.devLink && (
              <>
                <p className="mt-2 text-xs text-[#4c6376]">
                  Email delivery is not connected in this preview, so use this local verification link:
                </p>
                <Link to={resendResult.devLink as never} className="btn btn-primary btn-sm mt-2">
                  <span>Verify email now</span>
                  <span className="btn-chevron" aria-hidden="true">→</span>
                </Link>
              </>
            )}
          </Notice>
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
          validators={{
            onChange: ({ value }) => zodFieldError(emailSchema.safeParse(value)),
          }}
        >
          {(field) => (
            <TextField
              id="login-email"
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

        <form.Field
          name="password"
          validators={{
            onChange: ({ value }) => (value.length === 0 ? 'Enter your password.' : undefined),
          }}
        >
          {(field) => (
            <div>
              <TextField
                id="login-password"
                name={field.name}
                type="password"
                label="Password"
                placeholder="Your password"
                autoComplete="current-password"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                error={field.state.meta.isTouched ? fieldError(field.state.meta.errors[0]) : undefined}
                required
              />
              <div className="mt-2 text-right">
                <Link to="/account/forgot-password" className="text-xs font-semibold text-teal-deep underline decoration-gold decoration-2 underline-offset-4 hover:text-navy">
                  Forgot your password?
                </Link>
              </div>
            </div>
          )}
        </form.Field>

        <form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
          {([canSubmit]) => (
            <Button type="submit" size="lg" block loading={pending} disabled={!canSubmit || pending}>
              Sign in to your route
            </Button>
          )}
        </form.Subscribe>
      </form>

      <p className="mt-6 border-t border-mist pt-5 text-sm text-[#52697c]">
        New to MP Academy?{' '}
        <Link to="/account/register" className="font-semibold text-teal-deep underline decoration-gold decoration-2 underline-offset-4 hover:text-navy">
          Create a free learner account
        </Link>
        .
      </p>
      <p className="mt-2 text-sm text-[#52697c]">
        Need a new verification email? Enter your email above, try to sign in, then choose{' '}
        <span className="font-medium text-navy">Resend verification link</span>.
      </p>

      {demoAccess?.enabled && (
        <div className="mt-7 border border-dashed border-line bg-paper p-4">
          <p className="eyebrow">Local preview accounts</p>
          <p className="mt-1.5 text-xs leading-relaxed text-[#5b7183]">
            Seeded only for the embedded local database. No demo accounts are created when Supabase is connected.
          </p>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <button type="button" className="btn btn-secondary btn-sm flex-1" disabled={demoPending !== null || pending} onClick={() => runDemo('student')}>
              <span>{demoPending === 'student' ? 'Signing in…' : 'Demo learner'}</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </button>
            <button type="button" className="btn btn-secondary btn-sm flex-1" disabled={demoPending !== null || pending} onClick={() => runDemo('admin')}>
              <span>{demoPending === 'admin' ? 'Signing in…' : 'Demo admin'}</span>
              <ArrowUpRight size={14} aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </AuthLayout>
  )
}
