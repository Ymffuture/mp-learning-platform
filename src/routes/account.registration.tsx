import { useSuspenseQuery, useQueryClient } from '@tanstack/react-query'
import { Link, createFileRoute, useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { useForm } from '@tanstack/react-form'
import { CheckCircle2, FileText, LockKeyhole, ShieldCheck, Trash2, UploadCloud } from 'lucide-react'
import { useMemo, useState } from 'react'
import { z } from 'zod'
import { SubjectCodeTile } from '@/components/SubjectGlyph'
import { Button } from '@/components/ui/Button'
import { CheckboxField, FieldShell, SelectField, TextAreaField, TextField } from '@/components/ui/Field'
import { Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import {
  PROVINCES,
  SUBJECT_BY_SLUG,
  formatZar,
  type Grade,
  type SubjectSlug,
} from '@/lib/constants'
import { priceForSubjects, validateSaId } from '@/lib/domain'
import { fieldError, zodFieldError } from '@/lib/form'
import { formatDate } from '@/lib/format'
import { requireStudentRoute } from '@/lib/guards'
import { applicationDataSchema, type ApplicationData } from '@/lib/schemas'
import { cn } from '@/lib/utils'
import { getRegistrationStateFn, saveApplicationDraftFn, submitApplicationFn } from '@/server/application.functions'
import type { RegistrationState } from '@/server/application.server'
import { deleteUploadFn, uploadDocumentFn } from '@/server/uploads.functions'
import type { UploadKind, UploadMeta } from '@/server/uploads.server'

export const Route = createFileRoute('/account/registration')({
  head: () => ({
    meta: [
      { title: 'Registration | MP Academy' },
      { name: 'description', content: 'Complete your MP Academy registration application after passing your entrance papers.' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  beforeLoad: requireStudentRoute,
  loader: ({ context }) =>
    context.queryClient.ensureQueryData({
      queryKey: ['registration-state'],
      queryFn: () => getRegistrationStateFn(),
    }),
  component: RegistrationPage,
})

type FormValues = {
  firstName: string
  lastName: string
  dateOfBirth: string
  idType: 'sa_id' | 'passport'
  idNumber: string
  nationality: string
  email: string
  phone: string
  addressLine1: string
  addressLine2: string
  city: string
  province: string
  postalCode: string
  guardianName: string
  guardianPhone: string
  guardianEmail: string
  guardianRelationship: string
  guardianConsent: boolean
  schoolName: string
  schoolProvince: string
  currentGrade: Grade
  subjects: string[]
  results: string
  motivation: string
  subjectsChosen: SubjectSlug[]
  academicYear: number
  documentIds: string[]
  declaration: boolean
}

const shape = applicationDataSchema.shape
const currentYear = new Date().getFullYear()
const maxDob = new Date().toISOString().slice(0, 10)

const STEP_META = [
  { n: 1, label: 'Personal' },
  { n: 2, label: 'Contact' },
  { n: 3, label: 'Guardian' },
  { n: 4, label: 'School' },
  { n: 5, label: 'Programme' },
  { n: 6, label: 'Documents' },
] as const

const stepSchemas = [
  z.object({ firstName: shape.firstName, lastName: shape.lastName, dateOfBirth: shape.dateOfBirth, idType: shape.idType, idNumber: shape.idNumber, nationality: shape.nationality }),
  z.object({ email: shape.email, phone: shape.phone, addressLine1: shape.addressLine1, addressLine2: shape.addressLine2, city: shape.city, province: shape.province, postalCode: shape.postalCode }),
  z.object({ guardianName: shape.guardianName, guardianPhone: shape.guardianPhone, guardianEmail: shape.guardianEmail, guardianRelationship: shape.guardianRelationship, guardianConsent: shape.guardianConsent }),
  z.object({ schoolName: shape.schoolName, schoolProvince: shape.schoolProvince, currentGrade: shape.currentGrade, subjects: shape.subjects, results: shape.results, motivation: shape.motivation }),
  z.object({ subjectsChosen: shape.subjectsChosen, academicYear: shape.academicYear }),
  z.object({ documentIds: shape.documentIds, declaration: shape.declaration }),
] as const

function validateField(name: keyof typeof shape, value: unknown): string | undefined {
  const fieldSchema = shape[name]
  if (!fieldSchema) return undefined
  return zodFieldError(fieldSchema.safeParse(value))
}

const DOC_KINDS: Array<{ kind: UploadKind; title: string; description: string; accept: string }> = [
  { kind: 'id', title: 'Proof of identity', description: 'South African ID card, smart ID or passport photo page.', accept: 'South African ID or passport' },
  { kind: 'results', title: 'Latest school results', description: 'Most recent report or statement of results showing your subjects and achievement.', accept: 'Latest report or results' },
  { kind: 'consent', title: 'Consent form', description: 'Signed parent or guardian consent form. A signed letter is acceptable.', accept: 'Signed consent form' },
]

const ACCEPTED_MIME = ['application/pdf', 'image/jpeg', 'image/png']
const MAX_FILE_BYTES = 5 * 1024 * 1024

function buildInitialValues(state: RegistrationState): FormValues {
  const draft: Record<string, unknown> = state.draftData ?? {}
  const uploadIds = state.uploads.map((upload) => upload.id)
  const draftDocIds = Array.isArray(draft.documentIds)
    ? draft.documentIds.filter((id): id is string => typeof id === 'string' && uploadIds.includes(id))
    : uploadIds
  const grade = [10, 11, 12].includes(Number(draft.currentGrade)) ? (Number(draft.currentGrade) as Grade) : state.grade
  return {
    firstName: typeof draft.firstName === 'string' ? draft.firstName : '',
    lastName: typeof draft.lastName === 'string' ? draft.lastName : '',
    dateOfBirth: typeof draft.dateOfBirth === 'string' ? draft.dateOfBirth : '',
    idType: draft.idType === 'passport' ? 'passport' : 'sa_id',
    idNumber: typeof draft.idNumber === 'string' ? draft.idNumber : '',
    nationality: typeof draft.nationality === 'string' ? draft.nationality : 'South African',
    email: typeof draft.email === 'string' && draft.email ? draft.email : state.userEmail,
    phone: typeof draft.phone === 'string' ? draft.phone : '',
    addressLine1: typeof draft.addressLine1 === 'string' ? draft.addressLine1 : '',
    addressLine2: typeof draft.addressLine2 === 'string' ? draft.addressLine2 : '',
    city: typeof draft.city === 'string' ? draft.city : '',
    province: typeof draft.province === 'string' ? draft.province : '',
    postalCode: typeof draft.postalCode === 'string' ? draft.postalCode : '',
    guardianName: typeof draft.guardianName === 'string' ? draft.guardianName : '',
    guardianPhone: typeof draft.guardianPhone === 'string' ? draft.guardianPhone : '',
    guardianEmail: typeof draft.guardianEmail === 'string' ? draft.guardianEmail : '',
    guardianRelationship: typeof draft.guardianRelationship === 'string' ? draft.guardianRelationship : '',
    guardianConsent: draft.guardianConsent === true,
    schoolName: typeof draft.schoolName === 'string' ? draft.schoolName : '',
    schoolProvince: typeof draft.schoolProvince === 'string' ? draft.schoolProvince : '',
    currentGrade: grade,
    subjects: Array.isArray(draft.subjects) ? draft.subjects.filter((item): item is string => typeof item === 'string') : [],
    results: typeof draft.results === 'string' ? draft.results : '',
    motivation: typeof draft.motivation === 'string' ? draft.motivation : '',
    subjectsChosen: Array.isArray(draft.subjectsChosen)
      ? draft.subjectsChosen.filter((item): item is SubjectSlug => typeof item === 'string' && state.passedSubjects.includes(item as SubjectSlug))
      : [],
    academicYear: Number.isInteger(Number(draft.academicYear)) && Number(draft.academicYear) >= currentYear ? Number(draft.academicYear) : currentYear,
    documentIds: draftDocIds,
    declaration: draft.declaration === true,
  }
}

function RegistrationPage() {
  const fetchState = useServerFn(getRegistrationStateFn)

  const { data: result } = useSuspenseQuery({
    queryKey: ['registration-state'],
    queryFn: () => fetchState(),
  })

  if (!result.ok) {
    return (
      <PageShell>
        <PageHeader eyebrow="Registration" title="Registration" />
        <Notice tone="danger" title="We could not open registration">{result.error}</Notice>
      </PageShell>
    )
  }

  const state = result.data
  if (!state.eligible) {
    return (
      <PageShell>
        <PageHeader
          eyebrow="Registration"
          title="Registration is still locked."
          description="You need to pass an entrance paper in a subject you want to study before you can register. You currently have passes in: none yet."
        />
        <div className="mt-8 max-w-2xl">
          <Notice
            tone="info"
            title="Your route to registration"
            action={
              <Link to="/assessments/entrance" className="btn btn-primary btn-sm">
                <span>Open entrance hub</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </Link>
            }
          >
            <ol className="mt-2 list-decimal space-y-1.5 pl-5">
              <li>Choose one subject from Mathematics, Physics and Life Sciences — or a pair if you want to study two.</li>
              <li>Pass the 20-minute entrance paper for the subject you want to study with at least 13/20.</li>
              <li>Come back here to complete your six-step registration and pay your programme fee.</li>
            </ol>
          </Notice>
        </div>
      </PageShell>
    )
  }

  if (state.status !== 'none' && state.status !== 'draft') {
    return (
      <PageShell>
        <PageHeader
          eyebrow="Registration"
          title="Your application has been submitted."
          description="Submitted applications are read-only. You can follow progress, upload checks and payment status from your application tracker."
        />
        <div className="mt-8 flex flex-wrap gap-3">
          <Link to="/account/application" className="btn btn-primary">
            <span>Track application</span>
            <span className="btn-chevron" aria-hidden="true">→</span>
          </Link>
          <Link to="/account/payments" className="btn btn-secondary">
            <span>View payments</span>
            <span className="btn-chevron" aria-hidden="true">→</span>
          </Link>
        </div>
      </PageShell>
    )
  }

  return <RegistrationWizard state={state} />
}

function RegistrationWizard({ state }: { state: RegistrationState }) {
  const router = useRouter()
  const queryClient = useQueryClient()
  const saveDraft = useServerFn(saveApplicationDraftFn)
  const submitApplication = useServerFn(submitApplicationFn)
  const initialValues = useMemo(() => buildInitialValues(state), [state])
  const [step, setStep] = useState(1)
  const [showStepErrors, setShowStepErrors] = useState(false)
  const [stepError, setStepError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [savingDraft, setSavingDraft] = useState(false)
  const [savedAt, setSavedAt] = useState<string | null>(state.status === 'draft' ? 'Draft loaded' : null)
  const [draftError, setDraftError] = useState<string | null>(null)
  const [uploads, setUploads] = useState<UploadMeta[]>(state.uploads)
  const [uploadingKind, setUploadingKind] = useState<UploadKind | null>(null)
  const [uploadError, setUploadError] = useState<string | null>(null)
  const [subjectsText, setSubjectsText] = useState(initialValues.subjects.join(', '))

  const uploadDocument = useServerFn(uploadDocumentFn)
  const deleteUpload = useServerFn(deleteUploadFn)

  const form = useForm({
    defaultValues: initialValues,
    onSubmit: async ({ value }) => {
      setSubmitError(null)
      setSubmitting(true)
      try {
        const candidate = { ...value, addressLine2: value.addressLine2 ?? '' }
        const parsed = applicationDataSchema.safeParse(candidate)
        if (!parsed.success) {
          setSubmitError(parsed.error.issues[0]?.message ?? 'Please check your application details.')
          setShowStepErrors(true)
          return
        }
        const response = await submitApplication({ data: parsed.data as ApplicationData })
        if (!response.ok) {
          setSubmitError(response.error)
          return
        }
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['registration-state'] }),
          queryClient.invalidateQueries({ queryKey: ['application-status'] }),
          queryClient.invalidateQueries({ queryKey: ['dashboard'] }),
        ])
        await router.navigate({ to: '/account/application' })
      } catch {
        setSubmitError('Your application could not be submitted right now. Your details are still on this page. Check your connection and try again.')
      } finally {
        setSubmitting(false)
      }
    },
  })

  async function persistDraft(override?: Partial<FormValues>, silent = false): Promise<boolean> {
    setDraftError(null)
    setSavingDraft(true)
    try {
      const values = override ? { ...form.state.values, ...override } : form.state.values
      const response = await saveDraft({ data: { data: values as Record<string, unknown> } })
      if (!response.ok) {
        if (!silent) setDraftError(response.error)
        return false
      }
      setSavedAt('Just now')
      return true
    } catch {
      if (!silent) setDraftError('Your draft could not be saved. Check your connection and try again.')
      return false
    } finally {
      setSavingDraft(false)
    }
  }

  function showError(fieldState: { meta: { isTouched: boolean; errors: unknown[] } }): string | undefined {
    if (!showStepErrors && !fieldState.meta.isTouched) return undefined
    return fieldError(fieldState.meta.errors[0])
  }

  async function nextStep() {
    setShowStepErrors(true)
    setStepError(null)
    await form.validateAllFields('change')
    const schema = stepSchemas[step - 1]!
    const parsed = schema.safeParse(form.state.values)
    if (!parsed.success) {
      setStepError(parsed.error.issues[0]?.message ?? 'Please complete the highlighted fields.')
      return
    }
    if (step === 1) {
      const values = form.state.values
      if (values.idType === 'sa_id' && !validateSaId(values.idNumber)) {
        setStepError('The South African ID number is not valid. Check that all 13 digits are correct.')
        return
      }
      if (values.idType === 'passport' && !/^[A-Za-z0-9]{6,20}$/.test(values.idNumber)) {
        setStepError('Enter a valid passport number (6–20 letters and numbers).')
        return
      }
    }
    if (step === 5) {
      const chosen = form.state.values.subjectsChosen
      if (!chosen.length || !chosen.every((subject) => state.passedSubjects.includes(subject))) {
        setStepError('Choose at least one subject in which you passed the entrance paper.')
        return
      }
    }
    setShowStepErrors(false)
    setStep((current) => Math.min(6, current + 1))
  }

  async function handleFinalSubmit() {
    setSubmitError(null)
    setShowStepErrors(true)
    await form.validateAllFields('change')
    if (!form.state.canSubmit) {
      setSubmitError('Some fields still need attention. Use the numbered steps above to revisit earlier sections, fix the marked fields, then submit again.')
      return
    }
    await form.handleSubmit()
  }

  function goToStep(target: number) {
    if (target < step) {
      setShowStepErrors(false)
      setStepError(null)
      setStep(target)
    }
  }

  function addUpload(meta: UploadMeta) {
    setUploads((current) => [...current.filter((item) => item.id !== meta.id), meta])
  }

  function setDocumentIds(ids: string[], baseValues?: Partial<FormValues>) {
    form.setFieldValue('documentIds', ids)
    if (baseValues) void persistDraft({ ...baseValues, documentIds: ids }, true)
  }

  async function handleFile(kind: UploadKind, file: File | undefined) {
    if (!file) return
    setUploadError(null)
    if (!ACCEPTED_MIME.includes(file.type)) {
      setUploadError('Only PDF, JPG and PNG files are accepted. Choose another file and try again.')
      return
    }
    if (file.size > MAX_FILE_BYTES) {
      setUploadError('That file is larger than 5 MB. Compress it or choose a smaller file.')
      return
    }
    setUploadingKind(kind)
    try {
      const buffer = new Uint8Array(await file.arrayBuffer())
      if (buffer.length > MAX_FILE_BYTES) {
        setUploadError('That file is larger than 5 MB. Compress it or choose a smaller file.')
        return
      }
      let binary = ''
      for (let offset = 0; offset < buffer.length; offset += 0x8000) {
        binary += String.fromCharCode(...buffer.subarray(offset, offset + 0x8000))
      }
      const base64 = btoa(binary)
      const response = await uploadDocument({ data: { kind, originalName: file.name, mime: file.type, dataBase64: base64 } })
      if (!response.ok) {
        setUploadError(response.error)
        return
      }
      addUpload(response.data)
      const nextIds = [...new Set([...(form.state.values.documentIds ?? []), response.data.id])]
      setDocumentIds(nextIds)
      await persistDraft({ documentIds: nextIds }, true)
    } catch {
      setUploadError('That file could not be uploaded. Check your connection and try again.')
    } finally {
      setUploadingKind(null)
    }
  }

  async function handleRemoveUpload(id: string) {
    setUploadError(null)
    try {
      const response = await deleteUpload({ data: { id } })
      if (!response.ok) {
        setUploadError(response.error)
        return
      }
      setUploads((current) => current.filter((item) => item.id !== id))
      const nextIds = (form.state.values.documentIds ?? []).filter((item) => item !== id)
      setDocumentIds(nextIds)
      await persistDraft({ documentIds: nextIds }, true)
    } catch {
      setUploadError('That document could not be removed. Please try again.')
    }
  }

  const uploadsById = new Map(uploads.map((upload) => [upload.id, upload]))
  const selectedDocIds = new Set(form.state.values.documentIds ?? [])
  const missingKinds = DOC_KINDS.filter(({ kind }) => !uploads.some((upload) => upload.kind === kind && selectedDocIds.has(upload.id)))
  const uploadsReady = missingKinds.length === 0

  return (
    <PageShell>
      <PageHeader
        eyebrow="Registration · Six steps"
        title="Let’s make your application official."
        description="Your entrance passes unlocked this step. Take your time, save a draft whenever you need, and come back later — your progress is stored securely against your account."
      />

      <div className="mt-6 flex flex-col gap-4 border border-teal/30 bg-[#eef8f6] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
        <div className="flex items-start gap-3">
          <CheckCircle2 size={20} className="mt-0.5 flex-none text-teal-deep" aria-hidden="true" />
          <div>
            <p className="font-display text-sm font-semibold text-navy">Eligibility confirmed</p>
            <p className="mt-0.5 text-sm text-[#456174]">
              {state.passedSubjects.length === 1
                ? `You passed ${SUBJECT_BY_SLUG[state.passedSubjects[0]!].name}. You can enrol for it on its own.`
                : `You passed ${state.passedSubjects.map((slug) => SUBJECT_BY_SLUG[slug].name).join(' and ')}. You may enrol for one or both of these subjects.`}
            </p>
          </div>
        </div>
        <span className="tag tag-teal flex-none self-start sm:self-auto">Grade {state.grade}</span>
      </div>

      <ol className="mt-6 grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-3 lg:grid-cols-6" aria-label="Registration steps">
        {STEP_META.map((item) => {
          const isCurrent = item.n === step
          const isDone = item.n < step
          return (
            <li key={item.n} className="bg-white">
              <button
                type="button"
                onClick={() => goToStep(item.n)}
                disabled={item.n >= step}
                aria-current={isCurrent ? 'step' : undefined}
                className={cn(
                  'flex w-full items-center gap-2.5 border-b-4 border-gold px-3 py-3 text-left transition-colors sm:px-4',
                  isCurrent ? 'bg-navy text-white' : isDone ? 'bg-[#f1f8f6] text-teal-deep hover:bg-teal hover:text-white' : 'cursor-default text-[#7b8f9f]',
                )}
              >
                <span
                  className={cn(
                    'flex h-6 w-6 flex-none items-center justify-center font-display text-[11px] font-bold',
                    isCurrent ? 'bg-gold text-navy' : isDone ? 'bg-teal text-white' : 'bg-mist text-[#6a7f91]',
                  )}
                >
                  {isDone ? '✓' : item.n}
                </span>
                <span className="font-display text-[0.74rem] font-semibold uppercase tracking-[0.06em]">{item.label}</span>
              </button>
            </li>
          )
        })}
      </ol>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_290px]">
        <form
          className="panel p-5 sm:p-7 lg:p-8"
          noValidate
          onSubmit={(event) => {
            event.preventDefault()
            event.stopPropagation()
            if (step < 6) {
              void nextStep()
            } else {
              void handleFinalSubmit()
            }
          }}
        >
          {stepError && (
            <div className="mb-5"><Notice tone="danger" title="Check this step">{stepError}</Notice></div>
          )}
          {submitError && (
            <div className="mb-5"><Notice tone="danger" title="Application not submitted">{submitError}</Notice></div>
          )}

          {step === 1 && (
            <StepSection eyebrow="Step 1 of 6" title="Personal details" description="Use the details exactly as they appear on your identity document.">
              <div className="grid gap-5 sm:grid-cols-2">
                <form.Field name="firstName" validators={{ onChange: ({ value }) => validateField('firstName', value) }}>
                  {(field) => (
                    <TextField id="reg-firstName" name={field.name} label="First name(s)" autoComplete="given-name" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} required />
                  )}
                </form.Field>
                <form.Field name="lastName" validators={{ onChange: ({ value }) => validateField('lastName', value) }}>
                  {(field) => (
                    <TextField id="reg-lastName" name={field.name} label="Surname" autoComplete="family-name" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} required />
                  )}
                </form.Field>
                <form.Field name="dateOfBirth" validators={{ onChange: ({ value }) => validateField('dateOfBirth', value) }}>
                  {(field) => (
                    <TextField id="reg-dob" name={field.name} type="date" label="Date of birth" max={maxDob} autoComplete="bday" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} required />
                  )}
                </form.Field>
                <form.Field name="nationality" validators={{ onChange: ({ value }) => validateField('nationality', value) }}>
                  {(field) => (
                    <TextField id="reg-nationality" name={field.name} label="Nationality" autoComplete="country-name" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} required />
                  )}
                </form.Field>
                <form.Field name="idType" validators={{ onChange: ({ value }) => validateField('idType', value) }}>
                  {(field) => (
                    <SelectField id="reg-idType" name={field.name} label="Identity document" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => { field.handleChange(e.target.value as 'sa_id' | 'passport'); form.validateField('idNumber', 'change') }} error={showError(field.state)} required>
                      <option value="sa_id">South African ID</option>
                      <option value="passport">Passport</option>
                    </SelectField>
                  )}
                </form.Field>
                <form.Field
                  name="idNumber"
                  validators={{
                    onChange: ({ value, fieldApi }) => {
                      const base = validateField('idNumber', value)
                      if (base) return base
                      const type = fieldApi.form.getFieldValue('idType')
                      if (type === 'sa_id' && !validateSaId(value)) return 'Enter a valid 13-digit South African ID number.'
                      if (type === 'passport' && !/^[A-Za-z0-9]{6,20}$/.test(value)) return 'Enter 6–20 letters and numbers.'
                      return undefined
                    },
                  }}
                >
                  {(field) => (
                    <TextField id="reg-idNumber" name={field.name} label={form.state.values.idType === 'sa_id' ? 'South African ID number' : 'Passport number'} placeholder={form.state.values.idType === 'sa_id' ? '13 digits' : 'Passport number'} value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} hint="Encrypted at rest and only visible to you and the admissions team." required />
                  )}
                </form.Field>
              </div>
            </StepSection>
          )}

          {step === 2 && (
            <StepSection eyebrow="Step 2 of 6" title="Contact details" description="We use these details for application updates. Make sure they are yours and that you can be reached.">
              <div className="grid gap-5 sm:grid-cols-2">
                <form.Field name="email" validators={{ onChange: ({ value }) => validateField('email', value) }}>
                  {(field) => (
                    <TextField id="reg-email" name={field.name} type="email" label="Email address" autoComplete="email" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} hint="Application updates are sent here." required />
                  )}
                </form.Field>
                <form.Field name="phone" validators={{ onChange: ({ value }) => validateField('phone', value) }}>
                  {(field) => (
                    <TextField id="reg-phone" name={field.name} type="tel" label="Mobile number" autoComplete="tel" placeholder="+27 82 123 4567" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} required />
                  )}
                </form.Field>
                <form.Field name="addressLine1" validators={{ onChange: ({ value }) => validateField('addressLine1', value) }}>
                  {(field) => (
                    <TextField id="reg-address1" name={field.name} label="Street address" autoComplete="address-line1" wrapperClassName="sm:col-span-2" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} required />
                  )}
                </form.Field>
                <form.Field name="addressLine2" validators={{ onChange: ({ value }) => validateField('addressLine2', value) }}>
                  {(field) => (
                    <TextField id="reg-address2" name={field.name} label="Apartment, suburb or village (optional)" autoComplete="address-line2" wrapperClassName="sm:col-span-2" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} />
                  )}
                </form.Field>
                <form.Field name="city" validators={{ onChange: ({ value }) => validateField('city', value) }}>
                  {(field) => (
                    <TextField id="reg-city" name={field.name} label="City or town" autoComplete="address-level2" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} required />
                  )}
                </form.Field>
                <form.Field name="province" validators={{ onChange: ({ value }) => validateField('province', value) }}>
                  {(field) => (
                    <SelectField id="reg-province" name={field.name} label="Province" autoComplete="address-level1" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} required>
                      <option value="">Select your province</option>
                      {PROVINCES.map((province) => <option key={province} value={province}>{province}</option>)}
                    </SelectField>
                  )}
                </form.Field>
                <form.Field name="postalCode" validators={{ onChange: ({ value }) => validateField('postalCode', value) }}>
                  {(field) => (
                    <TextField id="reg-postalCode" name={field.name} label="Postal code" inputMode="numeric" maxLength={4} autoComplete="postal-code" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} required />
                  )}
                </form.Field>
              </div>
            </StepSection>
          )}

          {step === 3 && (
            <StepSection eyebrow="Step 3 of 6" title="Parent or guardian" description="Every applicant under 18 needs a parent or guardian. Adults can enter their own details or an emergency contact.">
              <div className="grid gap-5 sm:grid-cols-2">
                <form.Field name="guardianName" validators={{ onChange: ({ value }) => validateField('guardianName', value) }}>
                  {(field) => (
                    <TextField id="reg-guardianName" name={field.name} label="Full name" autoComplete="name" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} required />
                  )}
                </form.Field>
                <form.Field name="guardianRelationship" validators={{ onChange: ({ value }) => validateField('guardianRelationship', value) }}>
                  {(field) => (
                    <TextField id="reg-guardianRelationship" name={field.name} label="Relationship to you" placeholder="Parent, guardian, self" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} required />
                  )}
                </form.Field>
                <form.Field name="guardianPhone" validators={{ onChange: ({ value }) => validateField('guardianPhone', value) }}>
                  {(field) => (
                    <TextField id="reg-guardianPhone" name={field.name} type="tel" label="Contact number" autoComplete="tel" placeholder="+27 82 123 4567" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} required />
                  )}
                </form.Field>
                <form.Field name="guardianEmail" validators={{ onChange: ({ value }) => validateField('guardianEmail', value) }}>
                  {(field) => (
                    <TextField id="reg-guardianEmail" name={field.name} type="email" label="Email address" autoComplete="email" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} required />
                  )}
                </form.Field>
                <form.Field name="guardianConsent" validators={{ onChange: ({ value }) => validateField('guardianConsent', value) }}>
                  {(field) => (
                    <div className="sm:col-span-2">
                      <CheckboxField
                        id="reg-guardianConsent"
                        name={field.name}
                        checked={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => field.handleChange(e.target.checked)}
                        error={showError(field.state)}
                        label="My parent or guardian consents to my application and confirms that the information I have given is accurate. If I am 18 or older, I confirm this for myself."
                      />
                    </div>
                  )}
                </form.Field>
              </div>
            </StepSection>
          )}

          {step === 4 && (
            <StepSection eyebrow="Step 4 of 6" title="School and academic record" description="Tell us where you are now and what your latest results look like. There is no minimum mark required for registration.">
              <div className="grid gap-5 sm:grid-cols-2">
                <form.Field name="schoolName" validators={{ onChange: ({ value }) => validateField('schoolName', value) }}>
                  {(field) => (
                    <TextField id="reg-schoolName" name={field.name} label="Current school" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} wrapperClassName="sm:col-span-2" required />
                  )}
                </form.Field>
                <form.Field name="schoolProvince" validators={{ onChange: ({ value }) => validateField('schoolProvince', value) }}>
                  {(field) => (
                    <SelectField id="reg-schoolProvince" name={field.name} label="Province of school" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} required>
                      <option value="">Select a province</option>
                      {PROVINCES.map((province) => <option key={province} value={province}>{province}</option>)}
                    </SelectField>
                  )}
                </form.Field>
                <form.Field name="currentGrade" validators={{ onChange: ({ value }) => validateField('currentGrade', value) }}>
                  {(field) => (
                    <SelectField id="reg-currentGrade" name={field.name} label="Current grade" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(Number(e.target.value) as Grade)} error={showError(field.state)} required>
                      <option value={10}>Grade 10</option>
                      <option value={11}>Grade 11</option>
                      <option value={12}>Grade 12</option>
                    </SelectField>
                  )}
                </form.Field>
                <form.Field name="subjects" validators={{ onChange: ({ value }) => validateField('subjects', value) }}>
                  {(field) => (
                    <TextField
                      id="reg-subjects"
                      name={field.name}
                      label="School subjects"
                      placeholder="Mathematics, Physical Sciences, Life Sciences, English"
                      value={subjectsText}
                      onBlur={field.handleBlur}
                      onChange={(e) => {
                        setSubjectsText(e.target.value)
                        field.handleChange(e.target.value.split(',').map((item) => item.trim()).filter(Boolean))
                      }}
                      error={showError(field.state)}
                      hint="Separate subjects with commas."
                      wrapperClassName="sm:col-span-2"
                      required
                    />
                  )}
                </form.Field>
                <form.Field name="results" validators={{ onChange: ({ value }) => validateField('results', value) }}>
                  {(field) => (
                    <TextAreaField id="reg-results" name={field.name} label="Latest results summary" placeholder="Example: Grade 11 end-of-year — Mathematics 68%, Physical Sciences 64%, Life Sciences 71%, English 72%. Overall average 69%." value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} wrapperClassName="sm:col-span-2" rows={4} required />
                  )}
                </form.Field>
                <form.Field name="motivation" validators={{ onChange: ({ value }) => validateField('motivation', value) }}>
                  {(field) => (
                    <TextAreaField id="reg-motivation" name={field.name} label="Why do you want to join MP Academy?" placeholder="Tell us what you want to achieve and how this programme fits your plans." value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(e.target.value)} error={showError(field.state)} wrapperClassName="sm:col-span-2" rows={4} required />
                  )}
                </form.Field>
              </div>
            </StepSection>
          )}

          {step === 5 && (
            <StepSection eyebrow="Step 5 of 6" title="Your programme choice" description="Choose the subject or subjects you want to study. You can only choose subjects in which you passed the entrance paper.">
              <form.Field
                name="subjectsChosen"
                validators={{ onChange: ({ value }) => validateField('subjectsChosen', value) }}
              >
                {(field) => {
                  const selected = field.state.value
                  return (
                    <fieldset>
                      <legend className="field-label">Subjects you will enrol for <span className="text-teal-deep" aria-hidden="true">*</span></legend>
                      <div className="grid gap-3 sm:grid-cols-2">
                        {state.passedSubjects.map((slug) => {
                          const subject = SUBJECT_BY_SLUG[slug]
                          const isSelected = selected.includes(slug)
                          return (
                            <label
                              key={slug}
                              className={cn(
                                'flex cursor-pointer items-start gap-4 border border-b-4 border-line border-b-gold p-4 transition-colors hover:border-teal hover:bg-[#f3faf9] has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-teal',
                                isSelected && 'border-navy border-b-gold bg-[#edf4f7] shadow-[inset_0_0_0_1px_var(--color-navy)]',
                              )}
                            >
                              <input
                                type="checkbox"
                                className="sr-only"
                                checked={isSelected}
                                onChange={(e) => {
                                  const next = e.target.checked ? [...selected, slug] : selected.filter((item) => item !== slug)
                                  field.handleChange(next)
                                }}
                              />
                              <SubjectCodeTile subject={slug} size="sm" />
                              <span className="min-w-0 flex-1">
                                <span className="block font-display text-[0.95rem] font-semibold text-navy">{subject.name}</span>
                                <span className="mt-1 block text-sm text-[#52697c]">{formatZar(subject.priceZar)} as a single subject</span>
                              </span>
                              <span className={cn('mt-1 flex h-5 w-5 flex-none items-center justify-center border', isSelected ? 'border-teal bg-teal text-white' : 'border-line bg-white text-transparent')} aria-hidden="true">
                                <CheckCircle2 size={13} />
                              </span>
                            </label>
                          )
                        })}
                      </div>
                      {showError(field.state) && <p className="field-error" role="alert">{showError(field.state)}</p>}
                      <p className="field-hint">
                        {state.passedSubjects.length === 1
                          ? `You can take ${SUBJECT_BY_SLUG[state.passedSubjects[0]!].name} on its own — the single-subject fee applies.`
                          : 'Choose the subject you want to study on its own, or select both to take the pair for less.'}
                      </p>
                    </fieldset>
                  )
                }}
              </form.Field>

              <div className="mt-6 grid gap-5 sm:grid-cols-2">
                <form.Field name="academicYear" validators={{ onChange: ({ value }) => validateField('academicYear', value) }}>
                  {(field) => (
                    <SelectField id="reg-academicYear" name={field.name} label="Academic year" value={field.state.value} onBlur={field.handleBlur} onChange={(e) => field.handleChange(Number(e.target.value))} error={showError(field.state)} required>
                      {Array.from({ length: 4 }, (_, index) => currentYear + index).map((year) => (
                        <option key={year} value={year}>{year}</option>
                      ))}
                    </SelectField>
                  )}
                </form.Field>

                <form.Subscribe selector={(s) => s.values.subjectsChosen}>
                  {(chosen) => {
                    let priceLabel = 'Select a subject to see your fee'
                    if (chosen.length > 0) {
                      try {
                        const single = chosen.reduce((sum, slug) => sum + SUBJECT_BY_SLUG[slug].priceZar, 0)
                        const payable = priceForSubjects(chosen)
                        priceLabel = `${formatZar(payable)}${chosen.length === 2 ? ` for the pair (save ${formatZar(single - payable)})` : ''}`
                      } catch {
                        priceLabel = 'Check your subject selection'
                      }
                    }
                    return (
                      <div className="border border-line border-t-4 border-t-gold bg-paper p-4">
                        <p className="eyebrow">Programme fee</p>
                        <p className="mt-2 font-display text-xl font-semibold text-navy">{priceLabel}</p>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#62788a]">
                          The payable amount is always recalculated on the server before payment.
                        </p>
                      </div>
                    )
                  }}
                </form.Subscribe>
              </div>
            </StepSection>
          )}

          {step === 6 && (
            <StepSection eyebrow="Step 6 of 6" title="Supporting documents & declaration" description="Upload one document of each kind. Files are encrypted and stored privately — only you and the admissions team can open them.">
              {uploadError && <div className="mb-5"><Notice tone="danger" title="Document upload issue">{uploadError}</Notice></div>}
              <div className="space-y-4">
                {DOC_KINDS.map((slot) => {
                  const docs = uploads.filter((upload) => upload.kind === slot.kind && selectedDocIds.has(upload.id))
                  const isUploading = uploadingKind === slot.kind
                  const inputId = `upload-${slot.kind}`
                  return (
                    <div key={slot.kind} className={cn('border p-4 sm:p-5', docs.length ? 'border-teal/35 bg-[#f2faf8]' : 'border-line bg-white')}>
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                        <div className="flex items-start gap-3.5">
                          <span className="flex h-10 w-10 flex-none items-center justify-center border border-line bg-white text-teal-deep">
                            <FileText size={19} aria-hidden="true" />
                          </span>
                          <div>
                            <p className="font-display text-[0.95rem] font-semibold text-navy">
                              {slot.title}
                              <span className="ml-1.5 text-teal-deep" aria-hidden="true">*</span>
                            </p>
                            <p className="mt-1 text-sm leading-relaxed text-[#52697c]">{slot.description}</p>
                            <p className="mt-1.5 text-xs text-[#6a7f91]">PDF, JPG or PNG · maximum 5 MB</p>
                          </div>
                        </div>
                        <div className="flex-none">
                          {docs.length === 0 ? (
                            <>
                              <label
                                htmlFor={inputId}
                                className={cn(
                                  'btn btn-secondary btn-sm cursor-pointer',
                                  isUploading && 'pointer-events-none opacity-50',
                                )}
                              >
                                <UploadCloud size={14} aria-hidden="true" />
                                <span>{isUploading ? 'Uploading…' : 'Choose file'}</span>
                                <span className="btn-chevron" aria-hidden="true">→</span>
                              </label>
                              <input
                                id={inputId}
                                type="file"
                                accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                                className="sr-only"
                                disabled={isUploading || uploadingKind !== null}
                                onChange={(event) => {
                                  const file = event.target.files?.[0]
                                  event.target.value = ''
                                  void handleFile(slot.kind, file)
                                }}
                              />
                            </>
                          ) : (
                            <span className="tag tag-teal"><CheckCircle2 size={12} aria-hidden="true" /> Uploaded</span>
                          )}
                        </div>
                      </div>

                      {docs.length > 0 && (
                        <ul className="mt-4 space-y-2 border-t border-teal/20 pt-3">
                          {docs.map((doc) => (
                            <li key={doc.id} className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                              <div className="min-w-0">
                                <p className="truncate text-sm font-medium text-navy">{doc.originalName}</p>
                                <p className="text-xs text-[#5e7486]">{Math.max(1, Math.round(doc.sizeBytes / 1024))} KB · Uploaded {formatDate(doc.createdAt)}</p>
                              </div>
                              <div className="flex flex-none items-center gap-2">
                                <a href={`/api/documents/${doc.id}`} target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
                                  <span>View</span>
                                  <span className="btn-chevron" aria-hidden="true">→</span>
                                </a>
                                <button
                                  type="button"
                                  className="btn btn-secondary btn-sm"
                                  aria-label={`Remove ${doc.originalName}`}
                                  disabled={uploadingKind !== null}
                                  onClick={() => void handleRemoveUpload(doc.id)}
                                >
                                  <Trash2 size={14} aria-hidden="true" />
                                  <span>Remove</span>
                                  <span className="btn-chevron" aria-hidden="true">→</span>
                                </button>
                              </div>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )
                })}
              </div>

              {!uploadsReady && (
                <p className="mt-4 flex items-start gap-2 border border-gold/50 bg-[#fdf5e4] p-3 text-sm leading-relaxed text-[#624913]">
                  <ShieldCheck size={17} className="mt-0.5 flex-none" aria-hidden="true" />
                  Still needed before submission: {missingKinds.map((slot) => slot.title).join(', ')}.
                </p>
              )}

              <div className="mt-6 border-t border-line pt-5">
                <form.Field
                  name="declaration"
                  validators={{ onChange: ({ value }) => validateField('declaration', value) }}
                >
                  {(field) => (
                    <CheckboxField
                      id="reg-declaration"
                      name={field.name}
                      checked={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(e) => field.handleChange(e.target.checked)}
                      error={showError(field.state)}
                      label="I declare that the information in this application is true and complete. I understand that my application will be reviewed only after my payment has been verified, and that subject choice is based on my passed entrance papers."
                    />
                  )}
                </form.Field>
              </div>
            </StepSection>
          )}

          <div className="mt-8 flex flex-col-reverse gap-3 border-t border-line pt-6 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              {step > 1 && (
                <Button variant="secondary" onClick={() => goToStep(step - 1)} disabled={submitting}>
                  <span className="flex items-center gap-2">Back</span>
                </Button>
              )}
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                disabled={savingDraft || submitting}
                onClick={() => void persistDraft()}
              >
                <span>{savingDraft ? 'Saving draft…' : 'Save draft'}</span>
                <span className="btn-chevron" aria-hidden="true">→</span>
              </button>
              {savedAt && <span className="text-xs font-medium text-teal-deep" role="status">Draft saved: {savedAt}</span>}
              {draftError && <span className="text-xs font-medium text-[#8c1d17]" role="alert">{draftError}</span>}
            </div>

            {step < 6 ? (
              <Button type="submit" size="lg" disabled={submitting || uploadingKind !== null}>
                Continue to step {step + 1}
              </Button>
            ) : (
              <Button type="submit" size="lg" loading={submitting} disabled={submitting || uploadingKind !== null || !uploadsReady}>
                Submit application
              </Button>
            )}
          </div>
        </form>

        <aside className="space-y-5 lg:sticky lg:top-8 lg:self-start">
          <div className="panel p-5">
            <p className="eyebrow">Application checklist</p>
            <ul className="mt-3 space-y-3 text-sm">
              {STEP_META.map((item) => (
                <li key={item.n} className="flex items-center justify-between gap-3">
                  <span className={item.n <= step ? 'font-medium text-navy' : 'text-[#6a7f91]'}>{item.n}. {item.label}</span>
                  {item.n < step ? (
                    <span className="tag tag-teal">Done</span>
                  ) : item.n === step ? (
                    <span className="tag tag-gold">Now</span>
                  ) : (
                    <span className="tag">Next</span>
                  )}
                </li>
              ))}
            </ul>
          </div>

          <div className="border border-line bg-white p-5">
            <p className="flex items-center gap-2 font-display text-sm font-semibold text-navy">
              <ShieldCheck size={17} className="flex-none text-teal-deep" aria-hidden="true" />
              Your privacy and security
            </p>
            <ul className="mt-3 space-y-2.5 text-xs leading-relaxed text-[#52697c]">
              <li>Your ID number and uploaded documents are encrypted at rest.</li>
              <li>Documents are stored privately and are never publicly accessible.</li>
              <li>Only you and authorised admissions staff can open your documents.</li>
              <li>After submission your application becomes read-only.</li>
            </ul>
          </div>

          <div className="border border-line border-l-4 border-l-gold bg-white p-5">
            <p className="flex items-center gap-2 font-display text-sm font-semibold text-navy">
              <LockKeyhole size={16} className="flex-none text-teal-deep" aria-hidden="true" />
              After you submit
            </p>
            <p className="mt-2 text-xs leading-relaxed text-[#52697c]">
              Pay your programme fee from the Payments page. An administrator reviews your application only once payment is verified, and you will receive an update at each status change.
            </p>
          </div>
        </aside>
      </div>
    </PageShell>
  )
}

function StepSection({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow: string
  title: string
  description: string
  children: React.ReactNode
}) {
  return (
    <section>
      <div className="border-b border-mist pb-5">
        <p className="eyebrow">{eyebrow}</p>
        <h2 className="mt-2 text-2xl font-semibold">{title}</h2>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#52697c]">{description}</p>
      </div>
      <div className="mt-6">{children}</div>
    </section>
  )
}
