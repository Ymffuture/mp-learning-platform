import { CopyReference } from '@/components/ui/CopyReference'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { CheckCircle2, Landmark } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field'
import { Notice } from '@/components/ui/PageHeader'
import {
  BANK_PAYMENT_DETAILS,
  MANUAL_PAYMENT_METHODS,
  formatZar,
  manualPaymentMethodLabel,
  type ManualPaymentMethod,
} from '@/lib/constants'
import { submitManualPaymentFn } from '@/server/payment.functions'

type PendingManualPayment = {
  id: string
  manualMethod: string | null
  paymentReference: string | null
  payerNote: string | null
}

type ManualPaymentPanelProps = {
  applicationId: string
  studentReference: string
  amountDueCents: number
  pendingManual: PendingManualPayment | null
}

export function ManualPaymentPanel({ applicationId, studentReference, amountDueCents, pendingManual }: ManualPaymentPanelProps) {
  const queryClient = useQueryClient()
  const submitManual = useServerFn(submitManualPaymentFn)
  const [method, setMethod] = useState<ManualPaymentMethod>(
    MANUAL_PAYMENT_METHODS.find((item) => item.value === pendingManual?.manualMethod)?.value ?? 'payshap',
  )
  const [reference, setReference] = useState(pendingManual?.paymentReference ?? '')
  const [note, setNote] = useState(pendingManual?.payerNote ?? '')
  const [referenceError, setReferenceError] = useState<string | undefined>()
  const [noteError, setNoteError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [submitted, setSubmitted] = useState(false)

  const mutation = useMutation({
    mutationFn: (input: { applicationId: string; method: ManualPaymentMethod; reference: string; note: string }) =>
      submitManual({ data: input }),
    onSuccess: async (response) => {
      if (!response.ok) {
        setFormError(response.error)
        return
      }
      setFormError(null)
      setSubmitted(true)
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ['my-payments'] }),
        queryClient.invalidateQueries({ queryKey: ['application-status'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-payments'] }),
        queryClient.invalidateQueries({ queryKey: ['admin-applications'] }),
      ])
    },
    onError: () => setFormError('Could not submit your payment reference. Check your connection and try again.'),
  })

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitted(false)
    setFormError(null)
    const trimmedReference = reference.trim()
    if (trimmedReference.length < 2) {
      setReferenceError('Enter the student ID or referral code you used as your payment reference.')
      return
    }
    if (trimmedReference.length > 80) {
      setReferenceError('Keep the reference under 80 characters.')
      return
    }
    setReferenceError(undefined)
    if (note.trim().length > 300) {
      setNoteError('Keep the note under 300 characters.')
      return
    }
    setNoteError(undefined)
    mutation.mutate({ applicationId, method, reference: trimmedReference, note: note.trim() })
  }

  const bankRows: Array<{ label: string; value: string }> = [
    { label: 'Account holder', value: BANK_PAYMENT_DETAILS.accountHolder },
    { label: 'Bank', value: BANK_PAYMENT_DETAILS.bankName },
    { label: 'Account number', value: BANK_PAYMENT_DETAILS.accountNumber },
    { label: 'Branch code', value: BANK_PAYMENT_DETAILS.branchCode },
    { label: 'PayShap number', value: BANK_PAYMENT_DETAILS.payShap },
  ]

  return (
    <section className="panel p-6" aria-labelledby="manual-payment-heading">
      <p className="eyebrow flex items-center gap-2">
        <Landmark size={14} aria-hidden="true" />
        Other ways to pay
      </p>
      <h2 id="manual-payment-heading" className="mt-2 text-xl font-semibold">Pay by PayShap, bank transfer or cash</h2>
      <p className="mt-2 text-sm leading-relaxed text-[#456174]">
        Pay the exact fee of <strong className="font-display text-navy">{formatZar(amountDueCents / 100)}</strong> using the
        details below, then submit the reference you used so admissions can match your payment and approve it.
      </p>

      <dl className="mt-5 divide-y divide-mist border-y border-line text-sm">
        {bankRows.map((row) => (
          <div key={row.label} className="flex items-start justify-between gap-4 py-2.5">
            <dt className="text-[#52697c]">{row.label}</dt>
            <dd className="text-right font-mono text-[0.82rem] font-semibold tracking-wide text-navy">{row.value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-4 border border-gold/60 bg-[#fdf5e4] p-4">
        <p className="text-sm leading-relaxed text-[#5d4415]">
          <strong className="font-display font-semibold">Use a reference we can match.</strong> Put your reference number{' '}
          <CopyReference value={studentReference} className="text-navy" /> or your referral code in the payment
          reference field of your banking app, and enter that same reference below.
        </p>
      </div>

      {pendingManual && (
        <div className="mt-4">
          <Notice tone="warning" title="Payment submitted — awaiting approval">
            {manualPaymentMethodLabel(pendingManual.manualMethod)} payment with reference{' '}
            <strong className="font-mono">{pendingManual.paymentReference}</strong> is waiting for admissions to verify it.
            You can update the details below if you entered something incorrectly.
          </Notice>
        </div>
      )}
      {submitted && (
        <div className="mt-4">
          <Notice tone="success" title="Submitted for approval">
            Admissions will match reference <strong className="font-mono">{reference.trim()}</strong> against payments
            received via {manualPaymentMethodLabel(method)}. Your payment and application status update once approved.
          </Notice>
        </div>
      )}
      {formError && (
        <div className="mt-4">
          <Notice tone="danger" title="Payment reference not submitted">{formError}</Notice>
        </div>
      )}

      <form className="mt-6 space-y-4" onSubmit={handleSubmit} noValidate>
        <SelectField
          id="manual-payment-method"
          label="How did you pay?"
          required
          value={method}
          onChange={(event) => setMethod(event.target.value as ManualPaymentMethod)}
        >
          {MANUAL_PAYMENT_METHODS.map((item) => (
            <option key={item.value} value={item.value}>{item.label}</option>
          ))}
        </SelectField>
        <TextField
          id="manual-payment-reference"
          label="Payment reference you used"
          required
          value={reference}
          maxLength={80}
          autoComplete="off"
          placeholder={`${studentReference} or your referral code`}
          error={referenceError}
          hint="Your student ID or referral code, exactly as it appears on your payment."
          onChange={(event) => {
            setReference(event.target.value)
            if (referenceError) setReferenceError(undefined)
          }}
        />
        <TextAreaField
          id="manual-payment-note"
          label="Note for admissions (optional)"
          value={note}
          maxLength={300}
          rows={3}
          placeholder="For example: paid from a family member’s account, or cash paid at the office."
          error={noteError}
          onChange={(event) => {
            setNote(event.target.value)
            if (noteError) setNoteError(undefined)
          }}
        />
        <Button type="submit" block loading={mutation.isPending} disabled={mutation.isPending}>
          <span className="flex items-center justify-center gap-2">
            {!mutation.isPending && <CheckCircle2 size={16} aria-hidden="true" />}
            {pendingManual ? 'Update submitted payment details' : 'I have paid — submit for approval'}
          </span>
        </Button>
        <p className="text-xs leading-relaxed text-[#63798b]">
          Submitting this form does not mark your payment as paid. An admissions administrator approves it only after
          confirming the reference matches a payment received in the academy account.
        </p>
      </form>
    </section>
  )
}
