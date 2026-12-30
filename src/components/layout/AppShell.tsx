import { useRouterState } from '@tanstack/react-router'
import { AnimatePresence, motion } from 'framer-motion'
import { Menu, X } from 'lucide-react'
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { LogoLoader } from './LogoLoader'
import { DesktopSidebar, SidebarContent } from './Sidebar'
import { SiteFooter } from './SiteFooter'
import { useChatNotifications } from '@/components/chat/ChatNotifications'
import { Sona } from '@/components/sona/Sona'
import { chatAwaitingReplyLabel, chatBadgeLabel } from '@/lib/chat'
import { EASE_ROUTE } from '@/lib/motion'

export function AppShell({ children }: { children: ReactNode }) {
  const [menuOpen, setMenuOpen] = useState(false)
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const triggerRef = useRef<HTMLButtonElement>(null)
  const closeRef = useRef<HTMLButtonElement>(null)
  const drawerRef = useRef<HTMLElement>(null)

  const closeMenu = useCallback(() => {
    setMenuOpen(false)
    window.setTimeout(() => triggerRef.current?.focus(), 0)
  }, [])

  useEffect(() => {
    setMenuOpen(false)
  }, [pathname])

  useEffect(() => {
    if (!menuOpen) return
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    closeRef.current?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        closeMenu()
        return
      }
      if (event.key !== 'Tab' || !drawerRef.current) return
      const focusable = drawerRef.current.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input, select, textarea, [tabindex]:not([tabindex="-1"])',
      )
      if (!focusable.length) return
      const first = focusable[0]!
      const last = focusable[focusable.length - 1]!
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [menuOpen, closeMenu])

  const isAssessmentFocus = pathname.startsWith('/assessments/paper/')
  const awaitingReply = useChatNotifications().count
  const awaitingReplyBadge = chatBadgeLabel(awaitingReply)

  return (
    <>
      <LogoLoader />
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>
      {isAssessmentFocus ? (
        <main id="main-content" tabIndex={-1} className="min-h-screen outline-none">
          {children}
        </main>
      ) : (
        <>
      <DesktopSidebar />

      <button
        ref={triggerRef}
        type="button"
        className="btn-icon fixed left-4 top-4 z-40 shadow-lg lg:hidden"
        aria-label="Open navigation menu"
        aria-expanded={menuOpen}
        aria-controls="mobile-navigation"
        onClick={() => setMenuOpen(true)}
      >
        <Menu size={20} aria-hidden="true" />
        {awaitingReplyBadge ? (
          <span className="absolute -right-1.5 -top-1.5 inline-flex min-w-5 items-center justify-center rounded-full bg-gold px-1 text-[0.66rem] font-bold leading-5 text-navy">
            <span aria-hidden="true">{awaitingReplyBadge}</span>
            <span className="sr-only">{chatAwaitingReplyLabel(awaitingReply)}</span>
          </span>
        ) : null}
      </button>

      <AnimatePresence>
        {menuOpen && (
          <motion.div
            key="mobile-navigation"
            id="mobile-navigation"
            className="fixed inset-0 z-50 lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: EASE_ROUTE }}
          >
            <button
              type="button"
              className="absolute inset-0 h-full w-full cursor-default bg-navy-deep/75"
              aria-label="Close navigation menu"
              tabIndex={-1}
              onClick={closeMenu}
            />
            <motion.aside
              ref={drawerRef}
              role="dialog"
              aria-modal="true"
              aria-label="MP Academy navigation"
              className="absolute inset-y-0 left-0 w-[304px] max-w-[90vw] overflow-hidden border-r border-white/15 shadow-2xl"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: 0.3, ease: EASE_ROUTE }}
            >
              <button
                ref={closeRef}
                type="button"
                className="btn-icon absolute right-3 top-5 z-10"
                aria-label="Close navigation menu"
                onClick={closeMenu}
              >
                <X size={20} aria-hidden="true" />
              </button>
              <SidebarContent onNavigate={() => setMenuOpen(false)} />
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="min-h-screen lg:pl-[284px]">
        <main id="main-content" tabIndex={-1} className="min-h-[70vh] pt-16 outline-none lg:pt-0">
          {children}
        </main>
        <SiteFooter />
      </div>
      <Sona />
        </>
      )}
    </>
  )
}
