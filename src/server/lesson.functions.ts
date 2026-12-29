import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { runAction } from '@/lib/errors'
import { startLessonSchema } from '@/lib/schemas'
import { getLesson, getLessonLibrary, setLessonComplete } from './lesson.server'

const lessonSlugSchema = z.object({ slug: z.string().min(2).max(200) })

export const getLessonLibraryFn = createServerFn({ method: 'GET' }).handler(async () => {
  return runAction(() => getLessonLibrary())
})

export const getLessonFn = createServerFn({ method: 'GET' })
  .validator(lessonSlugSchema)
  .handler(async ({ data }) => runAction(() => getLesson(data)))

export const setLessonCompleteFn = createServerFn({ method: 'POST' })
  .validator(startLessonSchema)
  .handler(async ({ data }) => runAction(() => setLessonComplete(data)))
