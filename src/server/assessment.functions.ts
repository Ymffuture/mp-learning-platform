import { createServerFn } from '@tanstack/react-start'
import { runAction } from '@/lib/errors'
import {
  attemptIdSchema,
  entranceStartSchema,
  startPaperSchema,
  submitAttemptSchema,
} from '@/lib/schemas'
import {
  getDashboardData,
  getEntranceOverview,
  getPaper,
  getQuizCatalog,
  getResult,
  getResults,
  startEntrance,
  startPaper,
  submitAttempt,
} from './assessment.server'

export const getEntranceOverviewFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => getEntranceOverview())
})

export const startEntranceFn = createServerFn({ method: 'POST' })
  .validator(entranceStartSchema)
  .handler(async ({ data }) => runAction(() => startEntrance(data)))

export const startPaperFn = createServerFn({ method: 'POST' })
  .validator(startPaperSchema)
  .handler(async ({ data }) => runAction(() => startPaper(data)))

export const getPaperFn = createServerFn({ method: 'GET' })
  .validator(attemptIdSchema)
  .handler(async ({ data }) => runAction(() => getPaper(data.attemptId)))

export const submitAttemptFn = createServerFn({ method: 'POST' })
  .validator(submitAttemptSchema)
  .handler(async ({ data }) => runAction(() => submitAttempt(data)))

export const getResultsFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => getResults())
})

export const getResultFn = createServerFn({ method: 'GET' })
  .validator(attemptIdSchema)
  .handler(async ({ data }) => runAction(() => getResult(data)))

export const getQuizCatalogFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => getQuizCatalog())
})

export const getDashboardFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => getDashboardData())
})
