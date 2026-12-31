export const BRAND = {
  name: 'MP Academy',
  tagline: 'Mathematics · Physics · Life Sciences',
  phone: '074 400 4582',
  phoneHref: 'tel:+27744004582',
  whatsapp: 'https://wa.me/27744004582',
  email: 'meritpathacademy@gmail.com',
  address: 'Johannesburg, South Africa',
  socials: {
    tiktok: 'https://www.tiktok.com/@meritpathacademy',
    whatsapp: 'https://wa.me/27744004582',
    discord: 'https://discord.gg/meritpathacademy',
  },
} as const

export const SOCIAL_LINKS = [
  { key: 'tiktok', label: 'TikTok', handle: '@meritpathacademy', href: BRAND.socials.tiktok },
  { key: 'whatsapp', label: 'WhatsApp', handle: '074 400 4582', href: BRAND.socials.whatsapp },
  { key: 'discord', label: 'Discord', handle: 'Merit Path Academy community', href: BRAND.socials.discord },
] as const

export const GRADES = [10, 11, 12] as const
export type Grade = (typeof GRADES)[number]

export const SUBJECT_SLUGS = ['mathematics', 'physics', 'life-sciences'] as const
export type SubjectSlug = (typeof SUBJECT_SLUGS)[number]

export type Subject = {
  slug: SubjectSlug
  name: string
  shortName: string
  code: string
  priceZar: number
  blurb: string
  description: string
  topics: readonly string[]
  focus: readonly string[]
}

export const SUBJECTS: readonly Subject[] = [
  {
    slug: 'mathematics',
    name: 'Mathematics',
    shortName: 'Maths',
    code: 'MAT',
    priceZar: 370,
    blurb: 'Algebra, functions, trigonometry, finance and data — built for Paper 1 and Paper 2 confidence.',
    description:
      'A grade-specific CAPS pathway that turns procedures into understanding. Every quiz gives worked feedback, and every lesson ends with a downloadable summary you can use offline.',
    topics: ['Algebra & Number', 'Functions & Graphs', 'Trigonometry & Geometry', 'Finance, Data & Probability'],
    focus: ['Paper 1 & Paper 2 foundations', 'Worked examples with exam language', 'Error spotting and method marks'],
  },
  {
    slug: 'physics',
    name: 'Physics',
    shortName: 'Physics',
    code: 'PHY',
    priceZar: 360,
    blurb: 'Mechanics, waves, electricity and energy — learn to read the physical world before you calculate.',
    description:
      'Physics at MP Academy starts with the mental model, then the formula, then the calculation. Grade-banded questions help you practise the exact skills your CAPS year demands.',
    topics: ['Mechanics', 'Waves & Light', 'Electricity & Magnetism', 'Energy & Change'],
    focus: ['Free-body thinking and units', 'Multi-step CAPS calculations', 'Graph interpretation and definitions'],
  },
  {
    slug: 'life-sciences',
    name: 'Life Sciences',
    shortName: 'Life Sciences',
    code: 'LFS',
    priceZar: 340,
    blurb: 'Cells, systems, genetics and ecology — connect the concepts and speak the language of marks.',
    description:
      'Life Sciences rewards precise terminology and linked ideas. Our pathway drills definitions, processes and application so you can move from “I know it” to “I can show it”.',
    topics: ['Cells & Molecular Life', 'Human Systems & Homeostasis', 'Genetics & Reproduction', 'Ecology & Evolution'],
    focus: ['Terminology with meaning', 'Diagram and process questions', 'Genetics problem-solving'],
  },
]

export const SUBJECT_BY_SLUG = Object.fromEntries(SUBJECTS.map((s) => [s.slug, s])) as Record<
  SubjectSlug,
  Subject
>

export const PAIR_PRICES: Record<string, number> = {
  'mathematics+physics': 680,
  'mathematics+life-sciences': 680,
  'physics+life-sciences': 640,
}

export const GRADE_LABEL = (grade: number) => `Grade ${grade}`

export const APP_NAME = 'MP Academy'

export const ADMIN_NAV = [
  { to: '/admin/lessons', label: 'Lessons', icon: 'BookOpen' },
  { to: '/admin/questions', label: 'Questions', icon: 'ListChecks' },
  { to: '/admin/applications', label: 'Applications', icon: 'ClipboardCheck' },
  { to: '/admin/payments', label: 'Payments', icon: 'CreditCard' },
] as const

export const PROVINCES = [
  'Eastern Cape',
  'Free State',
  'Gauteng',
  'KwaZulu-Natal',
  'Limpopo',
  'Mpumalanga',
  'Northern Cape',
  'North West',
  'Western Cape',
] as const

export const APPLICATION_STATUSES = ['submitted', 'under_review', 'accepted', 'declined'] as const
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number]

export const STATUS_LABELS: Record<ApplicationStatus, string> = {
  submitted: 'Submitted',
  under_review: 'Under review',
  accepted: 'Accepted',
  declined: 'Declined',
}

export const ASSESSMENT_RULES = {
  questionsPerPaper: 10,
  pointsPerQuestion: 2,
  maxScore: 20,
  durationMinutes: 20,
  passScore: 13,
  rewrite24hMinScore: 10,
  rewrite24hDelayMs: 24 * 60 * 60 * 1000,
  rewrite31dDelayMs: 31 * 24 * 60 * 60 * 1000,
  maxAttempts: 3,
} as const

export const ASSIGNMENT_RULES = {
  questionsPerAssignment: 4,
  optionsPerQuestion: 4,
} as const

export const BILLING_RULES = {
  renewalEveryMonths: 1,
  reminderDaysBefore: 3,
  increaseAfterMonths: 3,
  increaseRate: 0.15,
  /** Students whose first programme payment is on/after this date get one 15% increase
   * after their first 3 months; students who started earlier keep the fee they are on. */
  increasePolicyStartsOn: '2026-12-31',
  lastMinuteWindowHours: 24,
  lastMinuteHelpFeeZar: 23,
} as const

export const PAYMENT_KINDS = ['programme', 'renewal', 'last_minute'] as const
export type PaymentKind = (typeof PAYMENT_KINDS)[number]

export function paymentKindLabel(kind: string | null | undefined, periodIndex?: number | null): string {
  if (kind === 'renewal') {
    return periodIndex ? `Monthly renewal · month ${periodIndex + 1}` : 'Monthly renewal'
  }
  if (kind === 'last_minute') return 'Last-minute assignment help'
  return 'Programme fee'
}

export const SUBJECT_COMBINATIONS = [
  ['mathematics', 'physics'],
  ['mathematics', 'life-sciences'],
  ['physics', 'life-sciences'],
] as const

export function pairKey(a: SubjectSlug, b: SubjectSlug): string {
  return SUBJECT_SLUGS.filter((slug) => slug === a || slug === b).join('+')
}

export function formatZar(amount: number): string {
  return new Intl.NumberFormat('en-ZA', {
    style: 'currency',
    currency: 'ZAR',
    maximumFractionDigits: 0,
  }).format(amount)
}

export const MANUAL_PAYMENT_METHODS = [
  { value: 'payshap', label: 'PayShap' },
  { value: 'bank_transfer', label: 'Bank transfer (EFT)' },
  { value: 'cash', label: 'Cash' },
] as const

export type ManualPaymentMethod = (typeof MANUAL_PAYMENT_METHODS)[number]['value']

export function manualPaymentMethodLabel(value: string | null | undefined): string {
  return MANUAL_PAYMENT_METHODS.find((method) => method.value === value)?.label ?? 'Bank transfer, PayShap or cash'
}

export function paymentProviderLabel(provider: string | null | undefined, manualMethod?: string | null): string {
  if (provider === 'stripe') return 'Stripe Checkout'
  if (provider === 'development') return 'Development simulator'
  if (provider === 'manual') return manualPaymentMethodLabel(manualMethod)
  return 'Payment provider'
}

export const BANK_PAYMENT_DETAILS = {
  accountHolder: 'KGOMOTSO LEONARD NKOSI',
  bankName: 'GoTyme Bank',
  accountNumber: '51003021975',
  branchCode: '678910',
  payShap: '0744004582',
} as const
