import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useServerFn } from '@tanstack/react-start'
import { CheckCircle2, CreditCard, FlaskConical } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Button } from '@/components/ui/Button'
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field'
import { Notice } from '@/components/ui/PageHeader'
import { useToast } from '@/components/ui/Toast'
import {
  BANK_PAYMENT_DETAILS,
  MANUAL_PAYMENT_METHODS,
  formatZar,
  manualPaymentMethodLabel,
  type ManualPaymentMethod,
} from '@/lib/constants'
import { simulateDevPaymentFn } from '@/server/payment.functions'
import { startChargeCheckoutFn, submitChargeManualFn } from '@/server/renewal.functions'

type ChargePaymentActionsProps = {
  paymentId: string
  amountCents: number
  provider: string | null
  checkoutUrl: string | null
  manualMethod: string | null
  paymentReference: string | null
  payerNote?: string | null
  studentReference?: string
}

const BANK_ROWS: Array<{ label: string; value: string }> = [
  { label: 'Account holder', value: BANK_PAYMENT_DETAILS.accountHolder },
  { label: 'Bank', value: BANK_PAYMENT_DETAILS.bankName },
  { label: 'Account number', value: BANK_PAYMENT_DETAILS.accountNumber },
  { label: 'Branch code', value: BANK_PAYMENT_DETAILS.branchCode },
  { label: 'PayShap number', value: BANK_PAYMENT_DETAILS.payShap },
]

/**
 * Card, PayShap, EFT and cash actions for a pending renewal or last-minute charge. The server
 * recalculates every amount from the charge row, so the browser only chooses how to pay.
 */
export function ChargePaymentActions({
  paymentId,
  amountCents,
  provider,
  checkoutUrl,
  manualMethod,
  paymentReference,
  payerNote,
  studentReference,
}: ChargePaymentActionsProps) {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const startCheckout = useServerFn(startChargeCheckoutFn)
  const submitManual = useServerFn(submitChargeManualFn)
  const simulateDev = useServerFn(simulateDevPaymentFn)

  const [activePaymentId, setActivePaymentId] = useState(paymentId)
  const [method, setMethod] = useState<ManualPaymentMethod>(
    MANUAL_PAYMENT_METHODS.find((item) => item.value === manualMethod)?.value ?? 'payshap',
  )
  const [reference, setReference] = useState(paymentReference ?? '')
  const [note, setNote] = useState(paymentReference ? (payerNote ?? '') : '')
  const [referenceError, setReferenceError] = useState<string | undefined>()
  const [formError, setFormError] = useState<string | null>(null)
  const [manualOpen, setManualOpen] = useState(provider === 'manual' && !paymentReference)
  const [submitted, setSubmitted] = useState(false)
  const [devPending, setDevPending] = useState(provider === 'development')

  const amountLabel = formatZar(amountCents / 100)

  async function refresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ['my-payments'] }),
      queryClient.invalidateQueries({ queryKey: ['renewal-overview'] }),
      queryClient.invalidateQueries({ queryKey: ['tutor-chat'] }),
      queryClient.invalidateQueries({ queryKey: ['admin-payments'] }),
    ])
  }

  const checkoutMutation = useMutation({
    mutationFn: (id: string) => startCheckout({ data: { paymentId: id } }),
    onSuccess: async (response) => {
      if (!response.ok) {
        setFormError(response.error)
        return
      }
      setFormError(null)
      setActivePaymentId(response.data.paymentId)
      await refresh()
      if (response.data.checkoutUrl) {
        window.location.assign(response.data.checkoutUrl)
        return
      }
      if (response.data.dev) setDevPending(true)
    },
    onError: () => setFormError('Could not open the secure payment page. Check your connection and try again.'),
  })

  const manualMutation = useMutation({
    mutationFn: (input: { paymentId: string; method: ManualPaymentMethod; reference: string; note: string }) =>
      submitManual({ data: input }),
    onSuccess: async (response) => {
      if (!response.ok) {
        setFormError(response.error)
        return
      }
      setFormError(null)
      setSubmitted(true)
      await refresh()
    },
    onError: () => setFormError('Could not submit your payment reference. Check your connection and try again.'),
  })

  const devMutation = useMutation({
    mutationFn: (id: string) => simulateDev({ data: { paymentId: id } }),
    onSuccess: async (response) => {
      if (!response.ok) {
        setFormError(response.error)
        return
      }
      setFormError(null)
      toast({ title: 'Test payment approved', description: `${amountLabel} is marked paid.`, tone: 'success' })
      await refresh()
    },
    onError: () => setFormError('The simulated payment notification could not be processed. Please try again.'),
  })

  function handleManualSubmit(event: FormEvent<HTMLFormElement>) {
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
    manualMutation.mutate({
      paymentId: activePaymentId,
      method,
      reference: trimmedReference,
      note: note.trim().slice(0, 300),
    })
  }

  const awaitingApproval = provider === 'manual' && Boolean(paymentReference)
  const busy = checkoutMutation.isPending || manualMutation.isPending || devMutation.isPending

  return (
    <div className="space-y-4">
      {formError && <Notice tone="danger" title="Payment step did not complete">{formError}</Notice>}
      {submitted && (
        <Notice tone="success" title="Submitted for approval">
          Admissions will match reference <strong className="font-mono">{reference.trim()}</strong> against payments received.
          The charge is marked paid once approved.
        </Notice>
      )}
      {awaitingApproval && (
        <Notice tone="warning" title="Payment submitted — awaiting approval">
          {manualPaymentMethodLabel(manualMethod)} payment with reference{' '}
          <strong className="font-mono">{paymentReference}</strong> is waiting for admissions to verify it.
        </Notice>
      )}

      {devPending ? (
        <div className="border-2 border-dashed border-teal bg-[#f0f9f7] p-5" aria-label="Development payment simulator">
          <p className="eyebrow flex items-center gap-2">
            <FlaskConical size={14} aria-hidden="true" /> Local preview · Development simulator
          </p>
          <p className="mt-2 text-sm leading-relaxed text-[#456174]">
            Real card keys are not connected, so this button signs a local test notification for{' '}
            {amountLabel}. The server still verifies the signature, amount and currency before marking the charge paid.
          </p>
          <Button
            block
            className="mt-4"
            loading={devMutation.isPending}
            disabled={busy}
            onClick={() => {
              setFormError(null)
              devMutation.mutate(activePaymentId)
            }}
          >
            <span className="flex items-center justify-center gap-2">
              <CheckCircle2 size={16} aria-hidden="true" />
              Approve test payment via signed webhook
            </span>
          </Button>
        </div>
      ) : (
        <div>
          <Button
            block
            loading={checkoutMutation.isPending}
            disabled={busy}
            onClick={() => {
              setFormError(null)
              checkoutMutation.mutate(activePaymentId)
            }}
          >
            <span className="flex items-center justify-center gap-2">
              <CreditCard size={16} aria-hidden="true" />
              {awaitingApproval
                ? 'Pay by card instead'
                : checkoutUrl
                  ? 'Continue to secure card payment'
                  : `Pay ${amountLabel} by card securely`}
            </span>
          </Button>
          <p className="mt-2 text-xs leading-relaxed text-[#63798b]">
            Card payments are marked paid only after the provider’s signed notification is verified against this amount.
          </p>
        </div>
      )}

      <div className="border-t border-line pt-3">
        <button
          type="button"
          className="text-sm font-semibold text-teal-deep underline decoration-gold decoration-2 underline-offset-4 hover:text-navy"
          aria-expanded={manualOpen}
          onClick={() => setManualOpen((value) => !value)}
        >
          {manualOpen
            ? 'Hide PayShap, bank transfer or cash'
            : awaitingApproval
              ? 'Update submitted payment details'
              : 'Pay by PayShap, bank transfer or cash instead'}
        </button>

        {manualOpen && (
          <div className="mt-4 space-y-4">
            <dl className="divide-y divide-mist border-y border-line text-sm">
              {BANK_ROWS.map((row) => (
                <div key={row.label} className="flex items-start justify-between gap-4 py-2.5">
                  <dt className="text-[#52697c]">{row.label}</dt>
                  <dd className="text-right font-mono text-[0.82rem] font-semibold tracking-wide text-navy">{row.value}</dd>
                </div>
              ))}
            </dl>
            <p className="border border-gold/60 bg-[#fdf5e4] p-3 text-sm leading-relaxed text-[#5d4415]">
              <strong className="font-display font-semibold">Use a reference we can match.</strong> Pay the exact amount of{' '}
              <strong className="font-display text-navy">{amountLabel}</strong> and put your student ID{' '}
              {studentReference ? <span className="font-mono font-semibold text-navy">{studentReference}</span> : null} or your referral code
              in the payment reference field, then enter that same reference below.
            </p>
            <form className="space-y-4" onSubmit={handleManualSubmit} noValidate>
              <SelectField
                id={`charge-method-${activePaymentId}`}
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
                id={`charge-reference-${activePaymentId}`}
                label="Payment reference you used"
                required
                value={reference}
                maxLength={80}
                autoComplete="off"
                placeholder={studentReference ? `${studentReference} or your referral code` : 'Your student ID or referral code'}
                error={referenceError}
                onChange={(event) => {
                  setReference(event.target.value)
                  if (referenceError) setReferenceError(undefined)
                }}
              />
              <TextAreaField
                id={`charge-note-${activePaymentId}`}
                label="Note for admissions (optional)"
                value={note}
                maxLength={300}
                rows={2}
                placeholder="For example: paid from a family member’s account, or cash paid at the office."
                onChange={(event) => setNote(event.target.value)}
              />
              <Button type="submit" block loading={manualMutation.isPending} disabled={busy}>
                <span className="flex items-center justify-center gap-2">
                  {!manualMutation.isPending && <CheckCircle2 size={16} aria-hidden="true" />}
                  {awaitingApproval ? 'Update submitted payment details' : 'I have paid — submit for approval'}
                </span>
              </Button>
            </form>
          </div>
        )}
      </div>
    </div>
  )
}
