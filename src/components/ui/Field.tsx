import type { ComponentPropsWithRef, ReactNode } from 'react'
import { cn } from '@/lib/utils'

type FieldShellProps = {
  id: string
  label: string
  error?: string
  hint?: ReactNode
  required?: boolean
  children: ReactNode
  className?: string
}

export function FieldShell({ id, label, error, hint, required, children, className }: FieldShellProps) {
  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className="field-label">
        {label}
        {required && <span className="ml-1 text-teal-deep" aria-hidden="true">*</span>}
        {required && <span className="sr-only"> (required)</span>}
      </label>
      {children}
      {hint && !error && <p id={`${id}-hint`} className="field-hint">{hint}</p>}
      {error && <p id={`${id}-error`} className="field-error" role="alert">{error}</p>}
    </div>
  )
}

type TextFieldProps = Omit<ComponentPropsWithRef<'input'>, 'id'> & {
  id: string
  label: string
  error?: string
  hint?: ReactNode
  required?: boolean
  wrapperClassName?: string
}

export function TextField({ id, label, error, hint, required, wrapperClassName, className, ...props }: TextFieldProps) {
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} required={required} className={wrapperClassName}>
      <input
        id={id}
        className={cn('field-input', className)}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        required={required}
        {...props}
      />
    </FieldShell>
  )
}

type TextAreaFieldProps = Omit<ComponentPropsWithRef<'textarea'>, 'id'> & {
  id: string
  label: string
  error?: string
  hint?: ReactNode
  required?: boolean
  wrapperClassName?: string
}

export function TextAreaField({ id, label, error, hint, required, wrapperClassName, className, ...props }: TextAreaFieldProps) {
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} required={required} className={wrapperClassName}>
      <textarea
        id={id}
        className={cn('field-textarea', className)}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        required={required}
        {...props}
      />
    </FieldShell>
  )
}

type SelectFieldProps = Omit<ComponentPropsWithRef<'select'>, 'id'> & {
  id: string
  label: string
  error?: string
  hint?: ReactNode
  required?: boolean
  wrapperClassName?: string
  children: ReactNode
}

export function SelectField({ id, label, error, hint, required, wrapperClassName, className, children, ...props }: SelectFieldProps) {
  return (
    <FieldShell id={id} label={label} error={error} hint={hint} required={required} className={wrapperClassName}>
      <select
        id={id}
        className={cn('field-select', className)}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
        required={required}
        {...props}
      >
        {children}
      </select>
    </FieldShell>
  )
}

type CheckboxFieldProps = Omit<ComponentPropsWithRef<'input'>, 'id' | 'type'> & {
  id: string
  label: ReactNode
  error?: string
}

export function CheckboxField({ id, label, error, className, ...props }: CheckboxFieldProps) {
  return (
    <div>
      <div className="flex items-start gap-3">
        <input
          id={id}
          type="checkbox"
          className={cn('mt-0.5 h-5 w-5 flex-none rounded-none border border-line accent-teal', className)}
          aria-invalid={error ? 'true' : undefined}
          aria-describedby={error ? `${id}-error` : undefined}
          {...props}
        />
        <label htmlFor={id} className="text-sm leading-relaxed text-ink">
          {label}
        </label>
      </div>
      {error && <p id={`${id}-error`} className="field-error" role="alert">{error}</p>}
    </div>
  )
}
