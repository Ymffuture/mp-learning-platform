import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, useRouter, useRouterState } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import {
  BookOpen,
  ChevronDown,
  ClipboardList,
  Compass,
  FileCheck2,
  GraduationCap,
  HelpCircle,
  Home,
  LayoutDashboard,
  LogIn,
  LogOut,
  MessagesSquare,
  NotebookPen,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  UserPlus,
  UserRound,
} from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { EASE_ROUTE } from '@/lib/motion'
import { useHydrated } from '@/lib/useHydrated'
import { Wordmark } from '@/components/brand/MpLogo'
import { useChatNotifications } from '@/components/chat/ChatNotifications'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { getSessionFn, signOutFn } from '@/server/auth.functions'
import { chatAwaitingReplyLabel, chatBadgeLabel } from '@/lib/chat'
import { cn } from '@/lib/utils'

type NavChild = {
  label: string
  to: string
  icon: ReactNode
  params?: Record<string, string>
  hideForAdmin?: boolean
  badge?: number
}
type NavGroup = {
  key: string
  label: string
  icon: ReactNode
  children: NavChild[]
  adminOnly?: boolean
  badge?: number
}

const iconClass = 'h-4 w-4 flex-none'

function isActive(pathname: string, to: string): boolean {
  if (to === '/') return pathname === '/'
  if (to === '/assessments') return pathname === '/assessments'
  if (to === '/account/application') return pathname === '/account/application'
  return pathname === to || pathname.startsWith(`${to}/`)
}

function NavRow({
  to,
  label,
  icon,
  active,
  onNavigate,
  params,
  badge,
}: {
  to: string
  label: string
  icon: ReactNode
  active: boolean
  onNavigate?: () => void
  params?: Record<string, string>
  badge?: number
}) {
  const badgeText = badge ? chatBadgeLabel(badge) : ''
  return (
    <Link
      to={to as never}
      params={params as never}
      onClick={onNavigate}
      aria-current={active ? 'page' : undefined}
      className={cn(
        'group relative flex items-center gap-3 rounded-none border-l-2 px-3 py-2.5 text-[0.875rem] font-medium transition-colors',
        active
          ? 'border-gold bg-white/10 text-white'
          : 'border-transparent text-white/72 hover:border-gold/60 hover:bg-white/6 hover:text-white',
      )}
    >
      <span className={cn('flex-none transition-colors', active ? 'text-gold' : 'text-white/55 group-hover:text-gold')}>{icon}</span>
      <span className="min-w-0 flex-1">{label}</span>
      {badgeText ? (
        <span className="flex-none rounded-full bg-gold px-1.5 py-0.5 text-[0.68rem] font-bold leading-none text-navy">
          <span aria-hidden="true">{badgeText}</span>
          <span className="sr-only">{chatAwaitingReplyLabel(badge ?? 0)}</span>
        </span>
      ) : null}
      {active && <span className="h-1.5 w-1.5 flex-none bg-gold" aria-hidden="true" />}
    </Link>
  )
}

function ExpandableGroup({
  group,
  pathname,
  onNavigate,
}: {
  group: NavGroup
  pathname: string
  onNavigate?: () => void
}) {
  const childActive = group.children.some((child) => isActive(pathname, child.to))
  const [open, setOpen] = useState(childActive)
  const groupBadgeText = !open && group.badge ? chatBadgeLabel(group.badge) : ''

  useEffect(() => {
    if (childActive) setOpen(true)
  }, [childActive])

  const regionId = `nav-group-${group.key}`
  return (
    <div>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={regionId}
        onClick={() => setOpen((value) => !value)}
        className={cn(
          'flex w-full items-center gap-3 rounded-none border-b-2 border-gold/25 px-3 py-2.5 text-left font-display text-[0.82rem] font-semibold uppercase tracking-[0.08em] transition-colors',
          childActive ? 'bg-white/6 text-white' : 'text-white/65 hover:bg-teal hover:text-white',
        )}
      >
        <span className={cn('flex-none', childActive ? 'text-gold' : 'text-white/50')}>{group.icon}</span>
        <span className="min-w-0 flex-1">{group.label}</span>
        {groupBadgeText ? (
          <span className="flex-none rounded-full bg-gold px-1.5 py-0.5 text-[0.68rem] font-bold leading-none text-navy">
            <span aria-hidden="true">{groupBadgeText}</span>
            <span className="sr-only">{chatAwaitingReplyLabel(group.badge ?? 0)}</span>
          </span>
        ) : null}
        <ChevronDown size={15} aria-hidden="true" className={cn('flex-none transition-transform', open && 'rotate-180')} />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            key={regionId}
            id={regionId}
            className="overflow-hidden"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: EASE_ROUTE }}
          >
            <div className="ml-5 mt-1 flex flex-col border-l border-white/12 pl-1.5">
              {group.children.map((child) => (
                <NavRow
                  key={child.params ? `${child.to}-${child.params.slug}` : child.to}
                  to={child.to}
                  label={child.label}
                  icon={child.icon}
                  active={isActive(pathname, child.params ? `/subjects/${child.params.slug}` : child.to)}
                  onNavigate={onNavigate}
                  params={child.params}
                  badge={child.badge}
                />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

export function SidebarContent({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname })
  const router = useRouter()
  const queryClient = useQueryClient()
  const fetchSession = useServerFn(getSessionFn)
  const signOut = useServerFn(signOutFn)
  const { data: session } = useQuery({
    queryKey: ['session'],
    queryFn: () => fetchSession(),
    staleTime: 0,
  })
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => { setHydrated(true) }, [])
  const user = hydrated ? session : undefined

  const signOutMutation = useMutation({
    mutationFn: () => signOut(),
    onSuccess: async () => {
      queryClient.setQueryData(['session'], null)
      await queryClient.invalidateQueries()
      onNavigate?.()
      await router.navigate({ to: '/' })
    },
  })

  const isAdmin = user?.role === 'admin'
  const isStudent = user?.role === 'student'
  const awaitingReply = useChatNotifications().count

  const accountChildren: NavChild[] = [
    { label: 'Dashboard', to: '/account/dashboard', icon: <LayoutDashboard className={iconClass} aria-hidden="true" /> },
    { label: 'Profile', to: '/account/profile', icon: <UserRound className={iconClass} aria-hidden="true" /> },
  ]

  const helpGroup: NavGroup = {
    key: 'help',
    label: 'Help & Support',
    icon: <HelpCircle className={iconClass} aria-hidden="true" />,
    children: [
      { label: 'Help & Support', to: '/help/faq', icon: <Compass className={iconClass} aria-hidden="true" /> },
      { label: 'Contact us', to: '/help/contact', icon: <Sparkles className={iconClass} aria-hidden="true" /> },
      { label: 'Privacy', to: '/help/privacy', icon: <ShieldCheck className={iconClass} aria-hidden="true" /> },
      { label: 'Terms', to: '/help/terms', icon: <FileCheck2 className={iconClass} aria-hidden="true" /> },
    ],
  }

  return (
    <div className="flex h-full min-h-0 flex-col bg-navy text-white">
      <div className="border-b border-white/10 px-6 py-6">
        <Link to="/" onClick={onNavigate} aria-label="MP Academy home" className="inline-block">
          <Wordmark dark />
        </Link>
      </div>

      <div className="border-b border-white/8 px-6 py-4">
        <p className="eyebrow eyebrow-light">Your route</p>
        <p className="mt-1 text-sm text-white/70">
          {user
            ? isAdmin
              ? 'Admin workspace · staff access'
              : `Grade ${user.grade} learner · CAPS pathway`
            : 'Grades 10–12 · CAPS aligned'}
        </p>
      </div>

      <nav aria-label="Primary navigation" className="min-h-0 flex-1 overflow-y-auto px-3 py-4">
        <div className="flex flex-col gap-0.5">
          <NavRow to="/" label="Home" icon={<Home className={iconClass} aria-hidden="true" />} active={isActive(pathname, '/')} onNavigate={onNavigate} />

          <ExpandableGroup
            group={{
              key: 'subjects',
              label: 'Subjects',
              icon: <GraduationCap className={iconClass} aria-hidden="true" />,
              children: [
                { label: 'Mathematics', to: '/subjects/$slug', params: { slug: 'mathematics' }, icon: <span className="font-display text-[0.68rem] font-semibold tracking-wider text-current">MAT</span> },
                { label: 'Physics', to: '/subjects/$slug', params: { slug: 'physics' }, icon: <span className="font-display text-[0.68rem] font-semibold tracking-wider text-current">PHY</span> },
                { label: 'Life Sciences', to: '/subjects/$slug', params: { slug: 'life-sciences' }, icon: <span className="font-display text-[0.68rem] font-semibold tracking-wider text-current">LFS</span> },
              ],
            }}
            pathname={pathname}
            onNavigate={onNavigate}
          />

          <ExpandableGroup
            group={{
              key: 'assessments',
              label: 'Assessments',
              icon: <ClipboardList className={iconClass} aria-hidden="true" />,
              children: [
                { label: 'Entrance Assessment', to: '/assessments/entrance', icon: <span className="h-1.5 w-1.5 bg-current" aria-hidden="true" /> },
                { label: 'Topic Quizzes', to: '/assessments/quizzes', icon: <span className="h-1.5 w-1.5 bg-current" aria-hidden="true" /> },
                { label: 'Results', to: '/assessments/results', icon: <span className="h-1.5 w-1.5 bg-current" aria-hidden="true" /> },
              ],
            }}
            pathname={pathname}
            onNavigate={onNavigate}
          />

          <NavRow to="/exam-prep" label="Exam prep" icon={<FileCheck2 className={iconClass} aria-hidden="true" />} active={isActive(pathname, '/exam-prep')} onNavigate={onNavigate} />
          <NavRow to="/lessons" label="Lessons" icon={<BookOpen className={iconClass} aria-hidden="true" />} active={isActive(pathname, '/lessons')} onNavigate={onNavigate} />
          <NavRow to="/assignments" label="Assignments" icon={<NotebookPen className={iconClass} aria-hidden="true" />} active={isActive(pathname, '/assignments')} onNavigate={onNavigate} />
          {isStudent && (
            <NavRow to="/account/tutor" label="Tutor chat" icon={<MessagesSquare className={iconClass} aria-hidden="true" />} active={isActive(pathname, '/account/tutor')} onNavigate={onNavigate} badge={awaitingReply} />
          )}
          <NavRow to="/account/registration" label="Registration" icon={<UserPlus className={iconClass} aria-hidden="true" />} active={isActive(pathname, '/account/registration')} onNavigate={onNavigate} />
          <NavRow to="/account/application" label="Application Status" icon={<FileCheck2 className={iconClass} aria-hidden="true" />} active={isActive(pathname, '/account/application')} onNavigate={onNavigate} />
          <NavRow to="/account/payments" label="Payments" icon={<ReceiptText className={iconClass} aria-hidden="true" />} active={isActive(pathname, '/account/payments')} onNavigate={onNavigate} />

          {!isAdmin && !user && (
            <NavRow to="/account/login" label="Sign in" icon={<LogIn className={iconClass} aria-hidden="true" />} active={isActive(pathname, '/account/login')} onNavigate={onNavigate} />
          )}

          {isStudent && (
            <ExpandableGroup
              group={{
                key: 'account',
                label: 'Account',
                icon: <LayoutDashboard className={iconClass} aria-hidden="true" />,
                children: accountChildren,
              }}
              pathname={pathname}
              onNavigate={onNavigate}
            />
          )}

          {isAdmin && (
            <ExpandableGroup
              group={{
                key: 'admin',
                label: 'Admin workspace',
                badge: awaitingReply,
                icon: <ShieldCheck className={iconClass} aria-hidden="true" />,
                children: [
                  { label: 'Exam prep', to: '/exam-prep', icon: <FileCheck2 className={iconClass} aria-hidden="true" /> },
                  { label: 'Lessons', to: '/admin/lessons', icon: <BookOpen className={iconClass} aria-hidden="true" /> },
                  { label: 'Questions', to: '/admin/questions', icon: <ClipboardList className={iconClass} aria-hidden="true" /> },
                  { label: 'Applications', to: '/admin/applications', icon: <FileCheck2 className={iconClass} aria-hidden="true" /> },
                  { label: 'Payments', to: '/admin/payments', icon: <ReceiptText className={iconClass} aria-hidden="true" /> },
                  { label: 'Tutor inbox', to: '/admin/messages', icon: <MessagesSquare className={iconClass} aria-hidden="true" />, badge: awaitingReply },
                  { label: 'Profile', to: '/account/profile', icon: <UserRound className={iconClass} aria-hidden="true" /> },
                ],
              }}
              pathname={pathname}
              onNavigate={onNavigate}
            />
          )}

          <ExpandableGroup group={helpGroup} pathname={pathname} onNavigate={onNavigate} />
        </div>
      </nav>

      <div className="border-t border-white/10 px-5 py-5">
        {user ? (
          <div>
            <p className="eyebrow eyebrow-light">{isAdmin ? 'Signed in as admin' : 'Signed in as learner'}</p>
            <div className="mt-3 flex items-center gap-3">
              <Avatar user={user} size="md" className="ring-2 ring-gold/60 ring-offset-2 ring-offset-navy" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-white" title={user.username ? `@${user.username}` : user.email}>
                  {user.username ? `@${user.username}` : user.email.split('@')[0]}
                </p>
                <p className="truncate text-xs text-white/55" title={user.email}>{user.email}</p>
              </div>
            </div>
            <Button
              variant="onDark"
              size="sm"
              block
              className="mt-3"
              loading={signOutMutation.isPending}
              onClick={() => signOutMutation.mutate()}
            >
              <span className="flex items-center gap-2">
                <LogOut size={14} aria-hidden="true" />
                Sign out
              </span>
            </Button>
            {signOutMutation.isError && (
              <p className="mt-2 text-xs text-gold" role="alert">
                Could not sign out. Please try again.
              </p>
            )}
          </div>
        ) : (
          <div>
            <p className="font-display text-sm font-semibold text-white">Ready to find your route?</p>
            <p className="mt-1 text-xs leading-relaxed text-white/60">Choose one subject or a pair, pass your entrance paper and unlock registration.</p>
            <Link
              to="/account/register"
              onClick={onNavigate}
              className="btn btn-on-dark btn-sm btn-block mt-4"
            >
              <span>Create account</span>
              <span className="btn-chevron" aria-hidden="true">→</span>
            </Link>
          </div>
        )}
        <p className="mt-4 text-[0.68rem] leading-relaxed text-white/38">
          Meritpath Academy · Grades 10–12 · South Africa
        </p>
      </div>
    </div>
  )
}

export function DesktopSidebar() {
  return (
    <aside className="fixed inset-y-0 left-0 z-30 hidden w-[284px] border-r border-white/10 lg:block">
      <SidebarContent />
    </aside>
  )
}
