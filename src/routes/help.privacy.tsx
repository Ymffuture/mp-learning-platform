import { createFileRoute } from '@tanstack/react-router'
import { MarkdownContent } from '@/components/MarkdownContent'
import { PageHeader, PageShell } from '@/components/ui/PageHeader'
import { BRAND } from '@/lib/constants'

export const Route = createFileRoute('/help/privacy')({
  head: () => ({
    meta: [
      { title: 'Privacy Notice | MP Academy' },
      { name: 'description', content: 'How MP Academy collects, uses, encrypts and protectsyour personal information.' },
    ],
  }),
  component: PrivacyPage,
})

const CONTENT = `# Privacy Notice

_Last updated: 29 December 2026_

MP Academy (“we”, “us”) respects your privacy. This notice explains what personal information we collect, why we need it, how we protect it and the choices you have. It is written for learners in Grades 10–12 and their parents or guardians.

## 1. Information we collect

- **Account information:** your email address, password (stored only as an Argon2id hash), grade and date of birth.
- **Assessment information:** your entrance subject choice, the questions selected for each attempt, your answers, scores, pass status and retake timing.
- **Application information:** your name, date of birth, nationality, identity or passport number, contact details, parent or guardian details, school, subjects, results summary, motivation, programme choice and declaration.
- **Supporting documents:** proof of identity, latest results and consent form that you upload.
- **Payment records:** the amount, currency, status, provider reference and timestamps. We do not store full card numbers; card payments are handled by the payment provider.
- **Learning activity:** lessons you mark complete, quiz answers, and the questions you send to Sona.
- **Technical and security logs:** limited records needed to keep the service safe, such as rate-limit counters and email delivery status.

## 2. Why we use it

We use your information to create and secure your account, deliver grade-specific assessments, calculate your results and retake windows, assess your registration application, process and verify your programme fee, respond to support requests, and meet legal and security obligations. We do not sell your personal information.

## 3. How your information is protected

- Passwords are hashed with Argon2id. Session cookies are HttpOnly, Secure and opaque; only a hash of each session token is stored.
- Your application details — including your ID or passport number — are encrypted at rest with AES-256-GCM. Uploaded documents are encrypted and stored privately; they are never placed in a public folder.
- Opening a document or viewing an application is authorised on the server for the learner who owns it or for authorised admissions staff.
- Staff access to applications and payments is role-restricted and re-checked on every request.
- Payment confirmation is accepted only from a signed provider notification whose amount, currency and provider details match the server-stored payment.

## 4. Who can see your information

Authorised MP Academy admissions and support staff can see the information needed to run your application and assessments. Our service providers process data on our behalf: hosting (Vercel), a PostgreSQL database provider where configured, an email delivery provider when configured, a payment provider when configured, and OpenRouter (an AI model provider) when Sona’s AI mode is enabled. We do not share your information for advertising.

When Sona’s AI mode is enabled, the text you send to Sona and the subject and grade context are processed by the AI model provider (OpenRouter and the selected AI model) to generate a reply. If no AI provider credentials are configured or the AI service does not respond in time, Sona uses built-in study routines within our own server and does not send your question to an external AI provider.

## 5. How long we keep it

We keep account and learning records while your account is active. Application records are kept for as long as needed to administer your application and for legitimate record-keeping. Draft applications and unattached uploads can be removed on request. Rate-limit counters are short-lived. Email delivery logs contain only metadata, not message bodies.

## 6. Your rights

Under the Protection of Personal Information Act (POPIA) you may ask what personal information we hold about you, ask us to correct it, request deletion where we no longer need it, object to certain processing, and complain to the Information Regulator. Email ${BRAND.email} from the address linked to your account. We may need to verify your identity before acting on a request.

## 7. Children

Learners under 18 need parent or guardian consent, which is required during account creation and registration. Parents or guardians may contact us to access or correct a learner’s information.

## 8. Changes and contact

We may update this notice when the service or the law changes. The “last updated” date at the top will change. Questions can be sent to ${BRAND.email}.`

function PrivacyPage() {
  return (
    <PageShell className="max-w-4xl">
      <PageHeader
        eyebrow="Help & Support · Legal"
        title="Privacy Notice"
        description="Plain-language detail on what MP Academy collects, why, how it is protected and how to exercise your rights."
      />
      <article className="panel mt-8 p-6 sm:p-9 lg:p-10">
        <MarkdownContent content={CONTENT} />
      </article>
    </PageShell>
  )
}
