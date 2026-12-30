import type { Variants } from 'framer-motion'

export const EASE_ROUTE: [number, number, number, number] = [0.22, 0.61, 0.36, 1]

export const riseIn: Variants = {
  hidden: { opacity: 0, y: 16 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.6, ease: EASE_ROUTE } },
}

export const fadeIn: Variants = {
  hidden: { opacity: 0, y: 10 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.7, ease: EASE_ROUTE } },
}

export function staggerChildren(step = 0.08, delay = 0): Variants {
  return {
    hidden: {},
    visible: { transition: { staggerChildren: step, delayChildren: delay } },
  }
}

export const inViewOnce = { once: true, margin: '0px 0px -12% 0px' } as const
