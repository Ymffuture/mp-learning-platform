import { useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { CheckCircle2, LoaderCircle, ShieldAlert } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { verifyEmailFn } from '@/server/auth.functions'

export const Route = createFileRoute('/account/verify-email')({
  head: () => ({
    meta: [
      { title: 'Verify your email | MP Academy' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  validateSearch: (search: Record<string, unknown>): { token?: string } => ({
    token: typeof search.token === 'string' ? search.token : undefined,
  }),
  component: VerifyEmailPage,
})

type VerifyState =
  | { status: 'working' }
  | { status: 'success'; email: string; role: 'student' | 'admin' }
  | { status: 'error'; message: string }

function VerifyEmailPage() {
  const { token } = Route.useSearch()
  const queryClient = useQueryClient()
  const verifyEmail = useServerFn(verifyEmailFn)
  const [state, setState] = useState<VerifyState>(token ? { status: 'working' } : { status: 'error', message: 'This verification link is incomplete.' })
  const attempted = useRef(false)

  useEffect(() => {
    if (!token || attempted.current) return
    attempted.current = true
    ;(async () => {
      try {
        const response = await verifyEmail({ data: { token } })
        if (!response.ok) {
          setState({ status: 'error', message: response.error })
          return
        }
        queryClient.setQueryData(['session'], response.data)
        await queryClient.invalidateQueries()
        setState({ status: 'success', email: response.data.email, role: response.data.role })
      } catch {
        setState({ status: 'error', message: 'We could not reach the verification service. Check your connection and open the link again.' })
      }
    })()
  }, [token, verifyEmail, queryClient])

  return (
    <AuthLayout
      eyebrow="Email verification"
      title={
        state.status === 'success'
          ? 'Email verified. Your account is active.'
          : state.status === 'working'
            ? 'Verifying your email…'
            : 'We could not verify that link.'
      }
      asideTitle="One click confirms it really is you."
      asideText="Verifying your email keeps your account and application secure. It also lets us send you important updates about your papers and application."
      asidePoints={[
        'Verification links are single-use and expire after 24 hours',
        'You are signed in automatically once verification succeeds',
        'Expired links can be replaced from the sign-in page',
      ]}
    >
      {state.status === 'working' && (
        <div className="flex items-center gap-3 border border-line bg-paper p-5" role="status" aria-live="polite">
          <LoaderCircle size={22} className="flex-none animate-spin text-teal-deep" aria-hidden="true" />
          <div>
            <p className="font-display font-semibold text-navy">Checking your link</p>
            <p className="mt-1 text-sm text-[#52697c]">This usually takes a moment.</p>
          </div>
        </div>
      )}

      {state.status === 'success' && (
        <>
          <div className="flex items-start gap-4 border border-teal/35 bg-[#eaf5f3] p-5">
            <CheckCircle2 size={24} className="mt-0.5 flex-none text-teal-deep" aria-hidden="true" />
            <div>
              <p className="font-display font-semibold text-navy">Welcome to MP Academy, {state.email}</p>
              <p className="mt-1.5 text-sm leading-relaxed text-[#40586c]">
                Your email address is confirmed and you are now signed in. Your next step is to choose the subject — or pair — you want to study.
              </p>
            </div>
          </div>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link
              to={state.role === 'admin' ? '/admin/applications' : '/assessments/entrance'}
              className="btn btn-primary"
            >
              <span>{state.role === 'admin' ? 'Open admin workspace' : 'Choose entrance subjects'}</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
            <Link
              to={state.role === 'admin' ? '/admin/applications' : '/account/dashboard'}
              className="btn btn-secondary"
            >
              <span>Go to dashboard</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
          </div>
        </>
      )}

      {state.status === 'error' && (
        <>
          <div className="flex items-start gap-4 border border-red/30 bg-[#fbeeed] p-5" role="alert">
            <ShieldAlert size={24} className="mt-0.5 flex-none text-[#8c1d17]" aria-hidden="true" />
            <div>
              <p className="font-display font-semibold text-[#7b1c16]">This link did not work</p>
              <p className="mt-1.5 text-sm leading-relaxed text-[#5e3a37]">{state.message}</p>
            </div>
          </div>
          <p className="mt-5 text-sm leading-relaxed text-[#52697c]">
            Try signing in with your email address. If your account still needs verification, you can request a fresh single-use link from the sign-in page.
          </p>
          <div className="mt-6 flex flex-wrap gap-3">
            <Link to="/account/login" className="btn btn-primary">
              <span>Go to sign in</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
            <Link to="/account/register" className="btn btn-secondary">
              <span>Create a new account</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
          </div>
        </>
      )}
    </AuthLayout>
  )
}
