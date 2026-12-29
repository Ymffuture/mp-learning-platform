export function fieldError(error: unknown): string | undefined {
  if (!error) return undefined
  if (typeof error === 'string') return error
  if (typeof error === 'object' && error !== null && 'message' in error) {
    const message = (error as { message?: unknown }).message
    if (typeof message === 'string' && message) return message
  }
  return 'Please check this field.'
}

export function zodFieldError(result: { success: true } | { success: false; error: { issues: Array<{ message: string }> } }): string | undefined {
  if (result.success) return undefined
  return result.error.issues[0]?.message ?? 'Please check this field.'
}
