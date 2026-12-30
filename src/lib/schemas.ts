import { z } from 'zod'
import { GRADES, SUBJECT_SLUGS } from './constants'
import { usernameSchema } from './username'

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .max(254, 'Email address is too long.')
  .refine((value) => EMAIL_PATTERN.test(value), 'Enter a valid email address.')

export const passwordSchema = z
  .string()
  .min(12, 'Use at least 12 characters.')
  .max(200, 'Password is too long.')
  .regex(/[A-Za-z]/, 'Include at least one letter.')
  .regex(/\d/, 'Include at least one number.')

export const gradeSchema = z.union([z.literal(10), z.literal(11), z.literal(12)])

export const dateOfBirthSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter your date of birth.')
  .refine((value) => {
    const date = new Date(`${value}T00:00:00Z`)
    if (Number.isNaN(date.getTime())) return false
    const now = new Date()
    const age = (now.getTime() - date.getTime()) / (365.25 * 24 * 60 * 60 * 1000)
    return age >= 10 && age <= 35
  }, 'Enter a valid date of birth. Learners are normally between 14 and 22.')

export const guardianConsentSchema = z.literal(
  true,
  'You must confirm that you are 18 or older, or have guardian consent.',
)

export const signUpSchema = z.object({
  email: emailSchema,
  username: usernameSchema,
  password: passwordSchema,
  grade: gradeSchema,
  dateOfBirth: dateOfBirthSchema,
  guardianConsent: guardianConsentSchema,
})

export const completeGoogleSignUpSchema = z.object({
  username: usernameSchema,
  grade: gradeSchema,
  dateOfBirth: dateOfBirthSchema,
  guardianConsent: guardianConsentSchema,
})

export const signInSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Enter your password.').max(200),
})

export const forgotPasswordSchema = z.object({ email: emailSchema })

export const resendVerificationSchema = z.object({ email: emailSchema })

export const resetPasswordSchema = z.object({
  token: z.string().min(20, 'This reset link is incomplete.').max(200),
  password: passwordSchema,
})

export const verifyEmailSchema = z.object({
  token: z.string().min(20, 'This verification link is incomplete.').max(200),
})

export const subjectSlugSchema = z.enum(SUBJECT_SLUGS)

export const entranceStartSchema = z
  .object({
    subjects: z
      .array(subjectSlugSchema)
      .min(1, 'Choose at least one subject.')
      .max(2, 'Choose no more than two subjects.')
      .refine((items) => new Set(items).size === items.length, 'Choose different subjects.'),
    firstSubject: subjectSlugSchema,
  })
  .refine((value) => value.subjects.includes(value.firstSubject), {
    message: 'Your first paper must be one of your chosen subjects.',
  })

export const startPaperSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('entrance'), subject: subjectSlugSchema }),
  z.object({ kind: z.literal('quiz'), subject: subjectSlugSchema, topic: z.string().min(2).max(80) }),
])

export const submitAttemptSchema = z.object({
  attemptId: z.string().uuid(),
  answers: z.record(z.string().min(1), z.number().int().min(0).max(3).nullable()),
})

export const attemptIdSchema = z.object({ attemptId: z.string().uuid() })

export const startLessonSchema = z.object({
  lessonId: z.string().min(1).max(120),
  complete: z.boolean(),
})

export const applicationStepKeys = [
  'personal',
  'contact',
  'guardian',
  'school',
  'results',
  'documents',
] as const

const currentYear = new Date().getFullYear()

export const applicationDataSchema = z.object({
  firstName: z.string().trim().min(2, 'Enter your first name.').max(60),
  lastName: z.string().trim().min(2, 'Enter your last name.').max(60),
  dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Enter your date of birth.'),
  idType: z.enum(['sa_id', 'passport']),
  idNumber: z
    .string()
    .trim()
    .min(6, 'Enter your ID or passport number.')
    .max(30, 'ID number is too long.')
    .regex(/^[A-Za-z0-9]+$/, 'Use letters and numbers only.'),
  nationality: z.string().trim().min(2, 'Enter your nationality.').max(60),
  email: emailSchema,
  phone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{9,18}$/, 'Enter a valid phone number.'),
  addressLine1: z.string().trim().min(4, 'Enter your street address.').max(120),
  addressLine2: z.string().trim().max(120).optional().default(''),
  city: z.string().trim().min(2, 'Enter your city or town.').max(80),
  province: z.string().trim().min(2, 'Choose your province.').max(60),
  postalCode: z.string().trim().regex(/^\d{4}$/, 'Enter a 4-digit postal code.'),
  guardianName: z.string().trim().min(2, 'Enter your parent or guardian’s full name.').max(120),
  guardianPhone: z
    .string()
    .trim()
    .regex(/^\+?[0-9 ()-]{9,18}$/, 'Enter a valid guardian phone number.'),
  guardianEmail: z.string().trim().email('Enter a valid guardian email address.').max(254),
  guardianRelationship: z.string().trim().min(2, 'Enter the relationship.').max(60),
  guardianConsent: z.literal(true, 'Guardian consent is required.'),
  schoolName: z.string().trim().min(2, 'Enter your current school.').max(120),
  schoolProvince: z.string().trim().min(2, 'Choose your school’s province.').max(60),
  currentGrade: gradeSchema,
  subjects: z.array(z.string().trim().min(2).max(60)).min(1, 'List your school subjects.').max(12),
  results: z
    .string()
    .trim()
    .min(10, 'Share your latest results or expected achievement.')
    .max(1200, 'Keep your results summary under 1200 characters.'),
  motivation: z
    .string()
    .trim()
    .min(20, 'Tell us in a few sentences why you want to join.')
    .max(1000, 'Keep your motivation under 1000 characters.'),
  subjectsChosen: z
    .array(subjectSlugSchema)
    .min(1, 'Choose at least one subject for your programme.')
    .max(2, 'Choose no more than two subjects.')
    .refine((items) => new Set(items).size === items.length, 'Choose each subject only once.'),
  academicYear: z.coerce
    .number()
    .int()
    .min(currentYear, 'Choose the current or next academic year.')
    .max(currentYear + 3, 'Choose a year within the next three years.'),
  documentIds: z.array(z.string().min(1).max(80)).max(6).default([]),
  declaration: z.literal(true, 'You must declare that your information is accurate.'),
})

export type ApplicationData = z.infer<typeof applicationDataSchema>

export const saveApplicationSchema = z.object({
  data: applicationDataSchema,
  submit: z.boolean(),
})

export const uploadMetaSchema = z.object({
  kind: z.enum(['id', 'results', 'consent']),
  originalName: z.string().min(1).max(180),
})

export const paymentIntentSchema = z.object({
  applicationId: z.string().uuid(),
})

export const devPaymentSchema = z.object({
  paymentId: z.string().uuid(),
})

export const manualPaymentSchema = z.object({
  applicationId: z.string().uuid(),
  method: z.enum(['payshap', 'bank_transfer', 'cash']),
  reference: z.string().trim().min(2, 'Enter the student ID or referral code you used as your payment reference.').max(80, 'Keep the reference under 80 characters.'),
  note: z.string().trim().max(300, 'Keep the note under 300 characters.').optional().default(''),
})

export const adminManualPaymentReviewSchema = z.object({
  paymentId: z.string().uuid(),
  decision: z.enum(['approve', 'reject']),
  note: z.string().trim().max(300, 'Keep the note under 300 characters.').optional().default(''),
})

export const adminStatusSchema = z.object({
  applicationId: z.string().uuid(),
  status: z.enum(['under_review', 'accepted', 'declined']),
  note: z.string().trim().max(600).optional().default(''),
})

export const adminLessonSchema = z.object({
  id: z.string().optional(),
  subject: subjectSlugSchema,
  grade: gradeSchema,
  topic: z.string().trim().min(2).max(80),
  title: z.string().trim().min(4).max(140),
  summary: z.string().trim().min(10).max(280),
  content: z.string().trim().min(40).max(20000),
  estimatedMinutes: z.coerce.number().int().min(3).max(90),
  published: z.boolean(),
})

export const adminQuestionSchema = z.object({
  id: z.string().optional(),
  subject: subjectSlugSchema,
  grade: gradeSchema,
  topic: z.string().trim().min(2).max(80),
  prompt: z.string().trim().min(8).max(1200),
  options: z.tuple([
    z.string().trim().min(1).max(240),
    z.string().trim().min(1).max(240),
    z.string().trim().min(1).max(240),
    z.string().trim().min(1).max(240),
  ]),
  correctIndex: z.coerce.number().int().min(0).max(3),
  explanation: z.string().trim().min(8).max(800),
  active: z.boolean(),
})

export const adminQuestionIdSchema = z.object({ id: z.string().min(1).max(120) })

export const assignmentSlugSchema = z.object({ slug: z.string().min(2).max(200) })

export const submitAssignmentSchema = z.object({
  slug: z.string().min(2).max(200),
  answers: z
    .record(z.string().min(1).max(120), z.coerce.number().int().min(0).max(31))
    .refine((value) => Object.keys(value).length <= 40, 'Too many answers were submitted.'),
})

export const sonaMessageSchema = z.object({
  message: z.string().trim().min(2, 'Ask a question first.').max(1200, 'Keep your question under 1200 characters.'),
  subject: z.union([subjectSlugSchema, z.literal('general')]).default('general'),
  topic: z.string().trim().max(80).optional(),
  grade: gradeSchema.optional(),
})

export const gradeNumberSchema = z.coerce.number().refine((value) => (GRADES as readonly number[]).includes(value))

export const renewalChargeSchema = z.object({
  periodIndex: z.number().int().min(1).max(600),
})

export const chargeCheckoutSchema = z.object({
  paymentId: z.string().uuid(),
})

export const chargeManualPaymentSchema = z.object({
  paymentId: z.string().uuid(),
  method: z.enum(['payshap', 'bank_transfer', 'cash']),
  reference: z
    .string()
    .trim()
    .min(2, 'Enter the student ID or referral code you used as your payment reference.')
    .max(80, 'Keep the reference under 80 characters.'),
  note: z.string().trim().max(300, 'Keep the note under 300 characters.').optional().default(''),
})

export const tutorMessageSchema = z.object({
  body: z.string().trim().min(1, 'Write a message first.').max(2000, 'Keep messages under 2000 characters.'),
})

export const lastMinuteHelpSchema = z.object({
  assignmentTitle: z
    .string()
    .trim()
    .min(2, 'Name the assignment or lesson you need help with.')
    .max(140, 'Keep the title under 140 characters.'),
  dueAt: z
    .string()
    .min(10, 'Choose when the work is due.')
    .max(40)
    .refine((value) => !Number.isNaN(Date.parse(value)), 'Choose a valid due date and time.'),
  note: z.string().trim().max(600, 'Keep the note under 600 characters.').optional().default(''),
})

export const adminTutorReplySchema = z.object({
  threadId: z.string().uuid(),
  body: z.string().trim().min(1, 'Write a reply first.').max(2000, 'Keep replies under 2000 characters.'),
})

export const adminTutorThreadSchema = z.object({
  threadId: z.string().uuid(),
})

export const chatTypingSchema = z.object({
  typing: z.boolean(),
  threadId: z.string().uuid().optional(),
})

export const chatSyncSchema = z.object({
  threadId: z.string().uuid().optional(),
})
