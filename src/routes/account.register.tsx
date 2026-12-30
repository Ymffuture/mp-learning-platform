import { Link, createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useForm } from '@tanstack/react-form'
import { CheckCircle2 } from 'lucide-react'
import { useState } from 'react'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { AuthDivider, GoogleAuthButton } from '@/components/auth/GoogleAuthButton'
import { Button } from '@/components/ui/Button'
import { CheckboxField, SelectField, TextField } from '@/components/ui/Field'
import { Notice } from '@/components/ui/PageHeader'
import { fieldError, zodFieldError } from '@/lib/form'
import { emailSchema, passwordSchema, signUpSchema } from '@/lib/schemas'
import { USERNAME_MAX_LENGTH, usernameSchema } from '@/lib/username'
import { signUpFn } from '@/server/auth.functions'

export const Route = createFileRoute('/account/register')({
  head: () => ({
    meta: [
      { title: 'Create your account | MP Academy' },
      { name: 'description', content: 'Create a free MP Academy learner account for Grade 10–12 Mathematics, Physics and Life Sciences.' },
    ],
  }),
  component: RegisterPage,
})

type GradeValue = 10 | 11 | 12
type RegisterValues = {
  email: string
  username: string
  password: string
  grade: GradeValue
  dateOfBirth: string
  guardianConsent: boolean
}

const todayIso = new Date().toISOString().slice(0, 10)

function RegisterPage() {
  const signUp = useServerFn(signUpFn)
  const [serverError, setServerError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [created, setCreated] = useState<{ email: string; devVerifyUrl?: string } | null>(null)

  const form = useForm({
    defaultValues: {
      email: '',
      username: '',
      password: '',
      grade: 10,
      dateOfBirth: '',
      guardianConsent: false,
    } as RegisterValues,
    onSubmit: async ({ value }) => {
      setServerError(null)
      setPending(true)
      try {
        const response = await signUp({
          data: {
            email: value.email,
            username: value.username,
            password: value.password,
            grade: value.grade,
            dateOfBirth: value.dateOfBirth,
            guardianConsent: true,
          },
        })
        if (!response.ok) {
          setServerError(response.error)
          return
        }
        setCreated({ email: value.email, devVerifyUrl: response.data.devVerifyUrl })
      } catch {
        setServerError('Could not create your account right now. Check your connection and try again.')
      } finally {
        setPending(false)
      }
    },
  })

  if (created) {
    return (
      <AuthLayout
        eyebrow="One last step"
        title="Check your inbox to activate your account."
        asideTitle="Your first waypoint is almost unlocked."
        asideText="Once your email is verified, you can choose one subject or a pair and sit your first 20-minute entrance paper whenever you are ready."
        asidePoints={[
          'Verification links expire after 24 hours',
          'Your account stays inactive until your email is confirmed',
          'Entrance papers are free and do not expire until you start them',
        ]}
      >
        <div className="flex items-start gap-4 border border-teal/35 bg-[#eaf5f3] p-5">
          <CheckCircle2 size={24} className="mt-0.5 flex-none text-teal-deep" aria-hidden="true" />
          <div>
            <p className="font-display font-semibold text-navy">Account created for {created.email}</p>
            <p className="mt-1.5 text-sm leading-relaxed text-[#40586c]">
              We sent a verification link to that address. Open it within 24 hours to activate your account and sign in.
            </p>
          </div>
        </div>

        {created.devVerifyUrl && (
          <div className="mt-5 border border-dashed border-line bg-paper p-5">
            <p className="eyebrow">Local preview only</p>
            <p className="mt-2 text-sm leading-relaxed text-[#52697c]">
              Email delivery is not connected in this workspace, so the verification link is shown here instead of being sent. It is single-use and expires in 24 hours.
            </p>
            <a href={created.devVerifyUrl} className="btn btn-primary btn-block mt-4">
              <span>Verify my email now</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </a>
          </div>
        )}

        <p className="mt-6 text-sm leading-relaxed text-[#52697c]">
          Already verified?{' '}
          <Link to="/account/login" className="font-semibold text-teal-deep underline decoration-gold decoration-2 underline-offset-4 hover:text-navy">
            Sign in here
          </Link>
          . If the link does not arrive, try signing in with your email to request a fresh one.
        </p>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      eyebrow="Create your learner account"
      title="Start your route today."
      description="It is free to create an account and sit your entrance papers. You only pay once you are ready to register for your programme."
      asideTitle="A clear path from Grade 10 to your next chapter."
      asideText="MP Academy is built around three subjects and one structured route. No noise, no guesswork — just the next step in front of you."
      asidePoints={[
        'Lessons and notes written for your grade',
        'Topic quizzes with worked feedback after you submit',
          'An entrance paper in your chosen subject unlocks registration',
      ]}
    >
      {serverError && (
        <div className="mb-5">
          <Notice tone="danger" title="We could not create your account">{serverError}</Notice>
        </div>
      )}

      <GoogleAuthButton label="Sign up with Google" />
      <AuthDivider>or register with email</AuthDivider>

      <form
        method="post"
        className="flex flex-col gap-5"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          event.stopPropagation()
          setServerError(null)
          form.handleSubmit()
        }}
      >
        <form.Field
          name="email"
          validators={{ onChange: ({ value }) => zodFieldError(emailSchema.safeParse(value)) }}
        >
          {(field) => (
            <TextField
              id="register-email"
              name={field.name}
              type="email"
              label="Email address"
              placeholder="you@example.co.za"
              autoComplete="email"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              error={field.state.meta.isTouched ? fieldError(field.state.meta.errors[0]) : undefined}
              hint="Use an address you check regularly — we send verification and application updates here."
              required
            />
          )}
        </form.Field>

        <form.Field
          name="username"
          validators={{ onChange: ({ value }) => zodFieldError(usernameSchema.safeParse(value)) }}
        >
          {(field) => (
            <TextField
              id="register-username"
              name={field.name}
              label="Username"
              placeholder="yourname"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              maxLength={USERNAME_MAX_LENGTH}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => field.handleChange(event.target.value)}
              error={field.state.meta.isTouched ? fieldError(field.state.meta.errors[0]) : undefined}
              hint="3–20 characters using letters, numbers and underscores. Shown as @username."
              required
            />
          )}
        </form.Field>

        <form.Field
          name="password"
          validators={{ onChange: ({ value }) => zodFieldError(passwordSchema.safeParse(value)) }}
        >
          {(field) => (
            <TextField
              id="register-password"
              name={field.name}
              type="password"
              label="Create a password"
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

        <div className="grid gap-5 sm:grid-cols-2">
          <form.Field
            name="grade"
            validators={{ onChange: ({ value }) => zodFieldError(signUpSchema.shape.grade.safeParse(value)) }}
          >
            {(field) => (
              <SelectField
                id="register-grade"
                name={field.name}
                label="Current grade"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(Number(event.target.value) as GradeValue)}
                error={field.state.meta.isTouched ? fieldError(field.state.meta.errors[0]) : undefined}
                hint="Questions and lessons are drawn only from your grade."
                required
              >
                <option value={10}>Grade 10</option>
                <option value={11}>Grade 11</option>
                <option value={12}>Grade 12</option>
              </SelectField>
            )}
          </form.Field>

          <form.Field
            name="dateOfBirth"
            validators={{ onChange: ({ value }) => zodFieldError(signUpSchema.shape.dateOfBirth.safeParse(value)) }}
          >
            {(field) => (
              <TextField
                id="register-dob"
                name={field.name}
                type="date"
                label="Date of birth"
                max={todayIso}
                autoComplete="bday"
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.value)}
                error={field.state.meta.isTouched ? fieldError(field.state.meta.errors[0]) : undefined}
                required
              />
            )}
          </form.Field>
        </div>

        <form.Field
          name="guardianConsent"
          validators={{ onChange: ({ value }) => (value ? undefined : 'Please confirm this to continue.') }}
        >
          {(field) => (
            <div>
              <CheckboxField
                id="register-consent"
                name={field.name}
                checked={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => field.handleChange(event.target.checked)}
                error={field.state.meta.isTouched ? fieldError(field.state.meta.errors[0]) : undefined}
                label={
                  <>
                    I confirm that I am 18 or older, or that my parent or guardian consents to me creating this account and sharing my information for this application.
                  </>
                }
              />
              <p className="mt-2 pl-8 text-xs leading-relaxed text-[#667c8e]">
                Read our{' '}
                <Link to="/help/privacy" className="font-medium text-teal-deep underline decoration-gold underline-offset-2">Privacy Notice</Link>
                {' '}and{' '}
                <Link to="/help/terms" className="font-medium text-teal-deep underline decoration-gold underline-offset-2">Terms of Use</Link>.
              </p>
            </div>
          )}
        </form.Field>

        <form.Subscribe selector={(state) => state.canSubmit}>
          {(canSubmit) => (
            <Button type="submit" size="lg" block loading={pending} disabled={!canSubmit || pending}>
              Create my account
            </Button>
          )}
        </form.Subscribe>
      </form>

      <p className="mt-6 border-t border-mist pt-5 text-sm text-[#52697c]">
        Already have an account?{' '}
        <Link to="/account/login" className="font-semibold text-teal-deep underline decoration-gold decoration-2 underline-offset-4 hover:text-navy">
          Sign in
        </Link>
        .
      </p>
    </AuthLayout>
  )
}
