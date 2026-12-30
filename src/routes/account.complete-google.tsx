import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useForm } from '@tanstack/react-form'
import { useEffect, useState } from 'react'
import { AuthLayout } from '@/components/auth/AuthLayout'
import { Button } from '@/components/ui/Button'
import { CheckboxField, SelectField, TextField } from '@/components/ui/Field'
import { Notice } from '@/components/ui/PageHeader'
import { fieldError, zodFieldError } from '@/lib/form'
import { completeGoogleSignUpSchema } from '@/lib/schemas'
import { USERNAME_MAX_LENGTH, usernameSchema } from '@/lib/username'
import { completeGoogleSignUpFn, googlePendingSignUpFn } from '@/server/google.functions'

export const Route = createFileRoute('/account/complete-google')({
  head: () => ({
    meta: [
      { title: 'Finish setting up your account | MP Academy' },
      { name: 'description', content: 'Tell us your grade and date of birth to finish creating your MP Academy learner account with Google.' },
    ],
  }),
  component: CompleteGooglePage,
})

type GradeValue = 10 | 11 | 12
type CompleteValues = {
  username: string
  grade: GradeValue
  dateOfBirth: string
  guardianConsent: boolean
}

const todayIso = new Date().toISOString().slice(0, 10)

function CompleteGooglePage() {
  const router = useRouter()
  const queryClient = useQueryClient()
  const fetchPending = useServerFn(googlePendingSignUpFn)
  const completeSignUp = useServerFn(completeGoogleSignUpFn)
  const [serverError, setServerError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)

  const { data: googleAccount, isPending: checking } = useQuery({
    queryKey: ['google-pending'],
    queryFn: () => fetchPending(),
    staleTime: 0,
  })

  const form = useForm({
    defaultValues: {
      username: '',
      grade: 10,
      dateOfBirth: '',
      guardianConsent: false,
    } as CompleteValues,
    onSubmit: async ({ value }) => {
      setServerError(null)
      setPending(true)
      try {
        const response = await completeSignUp({
          data: {
            username: value.username,
            grade: value.grade,
            dateOfBirth: value.dateOfBirth,
            guardianConsent: true,
          },
        })
        if (!response.ok) {
          setServerError(response.error)
          return
        }
        queryClient.setQueryData(['session'], response.data)
        await queryClient.invalidateQueries()
        const destination = response.data.role === 'admin' ? '/admin/applications' : '/account/dashboard'
        await router.navigate({ to: destination as never })
      } catch {
        setServerError('Could not reach the sign-up service. Check your connection and try again.')
      } finally {
        setPending(false)
      }
    },
  })

  const suggestedUsername = googleAccount?.usernameSuggestion
  useEffect(() => {
    if (suggestedUsername) form.setFieldValue('username', suggestedUsername)
  }, [suggestedUsername, form])

  if (checking) {
    return (
      <AuthLayout
        eyebrow="One last step"
        title="Checking your Google account…"
        asideTitle="Your first waypoint is almost unlocked."
        asideText="Once your learner profile is complete, you can choose a subject and sit your first 20-minute entrance paper whenever you are ready."
        asidePoints={[
          'Your email is already verified by Google',
          'Your profile is stored securely on your learner account',
          'Entrance papers are free and do not expire until you start them',
        ]}
      >
        <p className="text-sm leading-relaxed text-[#52697c]">Hang tight while we confirm your Google sign-in.</p>
      </AuthLayout>
    )
  }

  if (!googleAccount) {
    return (
      <AuthLayout
        eyebrow="Google sign-up"
        title="Start with Google again."
        asideTitle="Your route is still here."
        asideText="Every lesson you complete, every paper you submit and every application update is saved to your learner account."
        asidePoints={[
          'Grade-specific lessons and downloadable notes',
          'Entrance papers and topic quizzes with clear retake rules',
          'One application tracker from submission to decision',
        ]}
      >
        <Notice tone="warning" title="No Google sign-up is in progress">
          This page only works right after you choose “Continue with Google”, and that step expires after 20 minutes.
        </Notice>
        <div className="mt-6">
          <Link to="/account/login" className="btn btn-secondary btn-block">
            <span>Back to sign in</span>
            <span className="btn-chevron" aria-hidden="true">→</span>
          </Link>
        </div>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout
      eyebrow="One last step"
      title="Finish setting up your learner account."
      description={`Signed in with Google as ${googleAccount.email}. Choose a username and tell us your grade and date of birth so lessons and papers match your level.`}
      asideTitle="Your first waypoint is almost unlocked."
      asideText="Once your learner profile is complete, you can choose a subject and sit your first 20-minute entrance paper whenever you are ready."
      asidePoints={[
        'Your email is already verified by Google',
        'Set a password any time with “Forgot your password”',
        'Entrance papers are free and do not expire until you start them',
      ]}
    >
      {serverError && (
        <div className="mb-5">
          <Notice tone="danger" title="We could not finish your account">{serverError}</Notice>
        </div>
      )}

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
          name="username"
          validators={{ onChange: ({ value }) => zodFieldError(usernameSchema.safeParse(value)) }}
        >
          {(field) => (
            <TextField
              id="google-username"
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

        <div className="grid gap-5 sm:grid-cols-2">
          <form.Field
            name="grade"
            validators={{ onChange: ({ value }) => zodFieldError(completeGoogleSignUpSchema.shape.grade.safeParse(value)) }}
          >
            {(field) => (
              <SelectField
                id="google-grade"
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
            validators={{ onChange: ({ value }) => zodFieldError(completeGoogleSignUpSchema.shape.dateOfBirth.safeParse(value)) }}
          >
            {(field) => (
              <TextField
                id="google-dob"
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
                id="google-consent"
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
              Finish my account
            </Button>
          )}
        </form.Subscribe>
      </form>
    </AuthLayout>
  )
}
