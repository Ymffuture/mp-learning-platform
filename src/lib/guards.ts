import type { QueryClient } from '@tanstack/react-query'
import { redirect } from '@tanstack/react-router'
import { getSessionFn } from '@/server/auth.functions'

type GuardContext = {
  context: { queryClient: QueryClient }
  location: { href: string }
}

async function loadSession(queryClient: QueryClient) {
  return queryClient.ensureQueryData({
    queryKey: ['session'],
    queryFn: () => getSessionFn(),
    staleTime: 0,
  })
}

export function safeRedirectTarget(target: unknown): string | null {
  if (typeof target !== 'string') return null
  if (!target.startsWith('/') || target.startsWith('//')) return null
  return target
}

export async function requireUserRoute({ context, location }: GuardContext) {
  const user = await loadSession(context.queryClient)
  if (!user) {
    throw redirect({ to: '/account/login', search: { redirect: location.href } })
  }
  return user
}

export async function requireStudentRoute({ context, location }: GuardContext) {
  const user = await loadSession(context.queryClient)
  if (!user) {
    throw redirect({ to: '/account/login', search: { redirect: location.href } })
  }
  if (user.role !== 'student') {
    throw redirect({ to: '/admin/applications' })
  }
  return user
}

export async function requireAdminRoute({ context, location }: GuardContext) {
  const user = await loadSession(context.queryClient)
  if (!user) {
    throw redirect({ to: '/account/login', search: { redirect: location.href } })
  }
  if (user.role !== 'admin') {
    throw redirect({ to: '/account/dashboard' })
  }
  return user
}
