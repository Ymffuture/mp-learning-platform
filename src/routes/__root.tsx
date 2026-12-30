import type { QueryClient } from '@tanstack/react-query'
import { QueryClientProvider } from '@tanstack/react-query'
import { Link, Outlet, createRootRouteWithContext, useRouter } from '@tanstack/react-router'
import { HeadContent, Scripts } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { MotionConfig } from 'framer-motion'
import { Analytics } from '@vercel/analytics/react'
import { AppShell } from '@/components/layout/AppShell'
import { ChatNotificationsProvider } from '@/components/chat/ChatNotifications'
import { MpMark } from '@/components/brand/MpLogo'
import { Button } from '@/components/ui/Button'
import { ToastProvider } from '@/components/ui/Toast'
import appCss from '@/styles/app.css?url'

type RouterContext = {
  queryClient: QueryClient
}

export const Route = createRootRouteWithContext<RouterContext>()({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { name: 'theme-color', content: '#0d2340' },
      { title: 'MP Academy | Maths, Physics & Life Sciences for Grades 10–12' },
      {
        name: 'description',
        content:
          'A guided CAPS pathway in Mathematics, Physics and Life Sciences for Grades 10–12. Build understanding, pass your entrance papers and unlock registration.',
      },
      { name: 'robots', content: 'index, follow' },
      { property: 'og:title', content: 'MP Academy | Find your route to university' },
      {
        property: 'og:description',
        content: 'Grade-specific lessons, topic quizzes and an entrance assessment for Mathematics, Physics and Life Sciences — study one subject or a pair.',
      },
      { property: 'og:type', content: 'website' },
      { property: 'og:locale', content: 'en_ZA' },
    ],
    links: [
      { rel: 'icon', href: '/brand/meritpath-mark.png', type: 'image/png' },
      { rel: 'apple-touch-icon', href: '/brand/meritpath-mark.png' },
      { rel: 'preconnect', href: 'https://fonts.googleapis.com' },
      { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossOrigin: 'anonymous' },
      {
        rel: 'stylesheet',
        href: 'https://fonts.googleapis.com/css2?family=DM+Sans:ital,opsz,wght@0,9..40,400;0,9..40,500;0,9..40,600;0,9..40,700;1,9..40,400&family=Sora:wght@500;600;700&display=swap',
      },
      { rel: 'stylesheet', href: appCss },
    ],
  }),
  shellComponent: RootDocument,
  component: RootApp,
  notFoundComponent: NotFoundPage,
  errorComponent: RootErrorPage,
})

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="en-ZA" className="bg-paper">
      <head>
        <HeadContent />
      </head>
      <body className="min-h-screen bg-paper text-ink">
        {children}
        <Analytics />
        <Scripts />
      </body>
    </html>
  )
}

function RootApp() {
  const { queryClient } = Route.useRouteContext()
  return (
    <QueryClientProvider client={queryClient}>
      <MotionConfig reducedMotion="user">
        <ToastProvider>
          <ChatNotificationsProvider>
            <AppShell>
              <Outlet />
            </AppShell>
          </ChatNotificationsProvider>
        </ToastProvider>
      </MotionConfig>
    </QueryClientProvider>
  )
}

function NotFoundPage() {
  return (
    <section className="mx-auto flex max-w-3xl flex-col items-start px-5 py-20 sm:px-8 lg:px-10 lg:py-28">
      <p className="eyebrow">Off the path · 404</p>
      <h1 className="mt-3 text-balance text-4xl font-semibold sm:text-5xl">This waypoint does not exist.</h1>
      <p className="mt-5 max-w-xl text-lg leading-relaxed text-[#4d6477]">
        The page you were looking for may have moved. Head back to the map and choose your next step.
      </p>
      <Link to="/" className="btn btn-primary mt-8">
        <span>Back to home</span>
        <span className="btn-chevron" aria-hidden="true">→</span>
      </Link>
    </section>
  )
}

function RootErrorPage() {
  const router = useRouter()
  return (
    <section className="mx-auto flex max-w-3xl flex-col items-start px-5 py-20 sm:px-8 lg:px-10 lg:py-28">
      <MpMark height={52} />
      <p className="eyebrow mt-6">Route interrupted</p>
      <h1 className="mt-3 text-balance text-4xl font-semibold sm:text-5xl">We lost the trail for a moment.</h1>
      <p className="mt-5 max-w-xl text-lg leading-relaxed text-[#4d6477]">
        Something went wrong while loading this page. Try again — if it keeps happening, our support team can help.
      </p>
      <div className="mt-8 flex flex-wrap gap-3">
        <Button onClick={() => router.invalidate()}>Try again</Button>
        <Link to="/help/contact" className="btn btn-secondary">
          <span>Contact support</span>
          <span className="btn-chevron" aria-hidden="true">→</span>
        </Link>
      </div>
    </section>
  )
}
