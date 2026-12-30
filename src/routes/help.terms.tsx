import { createFileRoute } from '@tanstack/react-router'
import { MarkdownContent } from '@/components/MarkdownContent'
import { PageHeader, PageShell } from '@/components/ui/PageHeader'
import { BRAND } from '@/lib/constants'

export const Route = createFileRoute('/help/terms')({
  head: () => ({
    meta: [
      { title: 'Terms of Use | MP Academy' },
      { name: 'description', content: 'Terms governing use of the MP Academy learning platform, assessments, registration and payments.' },
    ],
  }),
  component: TermsPage,
})

const CONTENT = `# Terms of Use

_Last updated: 29 December 2026_

These terms govern your use of MP Academy. By creating an account or using the platform you agree to them. If you are under 18, your parent or guardian confirms these terms on your behalf.

## 1. Accounts

Provide accurate information and keep your password private. You are responsible for activity under your account. One account is for one learner; do not share access or attempt to access another person’s account, assessment or documents. Tell us promptly if you believe your account has been compromised.

## 2. Learning content and assessments

MP Academy provides grade-specific lessons, topic quizzes and entrance assessments for Mathematics, Physics and Life Sciences. Content is aligned to the CAPS curriculum in spirit and is an independent learning pathway; it is not an official Department of Basic Education qualification or examination.

Entrance papers are open-book assessed at home, but must be completed by you alone, without another person answering for you or using unauthorised assistance. Sona is disabled during an open assessment. We may investigate clear evidence of cheating or automation and withhold results or registration where necessary.

## 3. Assessment rules

Each paper has 10 questions, is worth 20 marks and runs for 20 minutes from the moment you open it. A pass is 13/20. An unsubmitted paper expires at the end of 20 minutes and counts as 0. You cannot pause the timer. Subject choices lock when your first entrance paper opens.

Retakes: 24 hours after a score of 50–64%; 31 days after a score below 50% or an expired paper; maximum three attempts per paper. Passed papers are locked. Entrance papers never reveal correct answers, selected answers or explanations. Topic quizzes show a worked review after submission. Results are recorded when you submit and are not changed on request, except to correct a proven technical error.

## 4. Registration and fees

Registration unlocks once you pass an entrance paper for a subject you chose. You may enrol for one subject on its own, or for both subjects if you passed both. Fees are calculated on the server from your submitted application: single subjects cost between R340 and R370; pairs cost between R640 and R680. Fees are once-off amounts in South African rand.

Your application is reviewed only after payment has been verified. Payment is confirmed only by a signed notification from the payment provider whose amount, currency and provider details match the payment record. No more than two subjects may be enrolled, and you may not register for a subject you have not passed.

## 5. Application decisions

An administrator reviews submitted applications that have a verified payment. Applications can be moved to Under review, Accepted or Declined, and every change is recorded. Accepted and Declined are final. Submitting an application does not guarantee a place. Email updates are sent when email delivery is configured.

## 6. Sona study coach

Sona provides general study guidance and explanations. It is not a marking service, an official examination authority or a substitute for your teacher. AI-generated explanations can be incomplete or wrong; verify important facts with your teacher or textbook. Sona is unavailable while an assessment is open and its use is rate limited.

## 7. Acceptable use

Do not misuse the platform: do not attempt to break authentication or payment verification, extract other learners’ data, scrape the question bank, submit malicious content, overload the service, or use automated tools in assessments. We may suspend accounts and preserve relevant records where misuse is detected.

## 8. Intellectual property

Lessons, questions, explanations and site content belong to MP Academy or its licensors. You may download your lesson notes and use them for personal study. Do not republish, resell or distribute the question bank or lessons without written permission.

## 9. Availability and liability

We work to keep the platform available and secure but do not guarantee uninterrupted access. To the extent permitted by law, MP Academy is not liable for indirect losses arising from use of the platform. Nothing in these terms limits rights you have under South African consumer law.

## 10. Contact

Questions about these terms can be sent to ${BRAND.email}.`

function TermsPage() {
  return (
    <PageShell className="max-w-4xl">
      <PageHeader
        eyebrow="Help & Support · Legal"
        title="Terms of Use"
        description="The rules for using MP Academy, including assessments, registration, fees, payments and Sona."
      />
      <article className="panel mt-8 p-6 sm:p-9 lg:p-10">
        <MarkdownContent content={CONTENT} />
      </article>
    </PageShell>
  )
}
