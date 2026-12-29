import { createServerFn } from '@tanstack/react-start'
import { runAction } from '@/lib/errors'
import { adminLessonSchema, adminQuestionSchema } from '@/lib/schemas'
import {
  adminListLessons,
  adminListQuestions,
  adminSaveLesson,
  adminSaveQuestion,
} from './admin-content.server'

export const adminListLessonsFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => adminListLessons())
})

export const adminSaveLessonFn = createServerFn({ method: 'POST' })
  .validator(adminLessonSchema)
  .handler(async ({ data }) => runAction(() => adminSaveLesson(data)))

export const adminListQuestionsFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => adminListQuestions())
})

export const adminSaveQuestionFn = createServerFn({ method: 'POST' })
  .validator(adminQuestionSchema)
  .handler(async ({ data }) => runAction(() => adminSaveQuestion(data)))
