import { AnimatePresence, motion } from 'framer-motion'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { EASE_ROUTE } from '@/lib/motion'
import { cn } from '@/lib/utils'

export type ToastTone = 'success' | 'error' | 'warning' | 'info'

export type ToastInput = {
  title: string
  description?: string
  tone?: ToastTone
  duration?: number
}

type ToastItem = ToastInput & { id: string; tone: ToastTone }

type ToastContextValue = {
  toast: (input: ToastInput) => void
  dismiss: (id: string) => void
}

const ToastContext = createContext<ToastContextValue | null>(null)

const TONES: Record<ToastTone, { border: string; iconWrap: string; icon: ReactNode; title: string }> = {
  success: {
    border: 'border-l-teal',
    iconWrap: 'bg-[#e7f3f1] text-teal-deep',
    icon: <CheckCircle2 size={18} aria-hidden="true" />,
    title: 'text-teal-deep',
  },
  error: {
    border: 'border-l-red',
    iconWrap: 'bg-[#f8e6e4] text-[#8c1d17]',
    icon: <XCircle size={18} aria-hidden="true" />,
    title: 'text-[#8c1d17]',
  },
  warning: {
    border: 'border-l-gold',
    iconWrap: 'bg-[#fdf3df] text-[#765417]',
    icon: <AlertTriangle size={18} aria-hidden="true" />,
    title: 'text-[#765417]',
  },
  info: {
    border: 'border-l-blue',
    iconWrap: 'bg-[#e4f1f7] text-[#0f5f82]',
    icon: <Info size={18} aria-hidden="true" />,
    title: 'text-[#0f5f82]',
  },
}

let toastSequence = 0

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([])
  const timers = useRef(new Map<string, number>())

  const dismiss = useCallback((id: string) => {
    const timer = timers.current.get(id)
    if (timer) {
      window.clearTimeout(timer)
      timers.current.delete(id)
    }
    setItems((current) => current.filter((item) => item.id !== id))
  }, [])

  const toast = useCallback(
    (input: ToastInput) => {
      toastSequence += 1
      const id = `toast-${Date.now()}-${toastSequence}`
      const tone = input.tone ?? 'info'
      const next: ToastItem = { ...input, id, tone }
      setItems((current) => [...current.slice(-3), next])
      const duration = input.duration ?? (tone === 'error' ? 8000 : 5000)
      const timer = window.setTimeout(() => dismiss(id), duration)
      timers.current.set(id, timer)
    },
    [dismiss],
  )

  useEffect(() => {
    const pending = timers.current
    return () => {
      for (const timer of pending.values()) window.clearTimeout(timer)
      pending.clear()
    }
  }, [])

  const value = useMemo(() => ({ toast, dismiss }), [toast, dismiss])

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        aria-label="Notifications"
        className="pointer-events-none fixed inset-x-4 top-4 z-[80] flex flex-col items-stretch gap-2.5 sm:inset-x-auto sm:bottom-6 sm:left-1/2 sm:top-auto sm:w-[380px] sm:-translate-x-1/2"
      >
        <AnimatePresence initial={false}>
        {items.map((item) => {
          const tone = TONES[item.tone]
          return (
            <motion.div
              key={item.id}
              role={item.tone === 'error' ? 'alert' : 'status'}
              initial={{ opacity: 0, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.98 }}
              transition={{ duration: 0.22, ease: EASE_ROUTE }}
              className={cn(
                'pointer-events-auto flex items-start gap-3 border border-l-4 border-line bg-white p-3.5 shadow-[0_18px_40px_-18px_rgba(8,26,48,0.55)]',
                tone.border,
              )}
            >
              <span className={cn('flex h-9 w-9 flex-none items-center justify-center', tone.iconWrap)}>{tone.icon}</span>
              <div className="min-w-0 flex-1 pt-0.5">
                <p className={cn('font-display text-[0.86rem] font-semibold leading-snug', tone.title)}>{item.title}</p>
                {item.description && (
                  <p className="mt-1 text-[0.8rem] leading-relaxed text-[#52697c]">{item.description}</p>
                )}
              </div>
              <button
                type="button"
                aria-label="Dismiss notification"
                onClick={() => dismiss(item.id)}
                className="-mr-1 -mt-1 flex h-7 w-7 flex-none items-center justify-center text-[#718697] transition-colors hover:bg-mist hover:text-navy"
              >
                <X size={15} aria-hidden="true" />
              </button>
            </motion.div>
          )
        })}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  )
}

export function useToast(): ToastContextValue {
  const context = useContext(ToastContext)
  if (!context) throw new Error('useToast must be used within a ToastProvider')
  return context
}
