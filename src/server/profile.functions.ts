import { createServerFn } from '@tanstack/react-start'
import { z } from 'zod'
import { runAction } from '@/lib/errors'
import { usernameSchema } from '@/lib/username'
import { removeAvatar, updateUsername, uploadAvatar } from './profile.server'

const updateUsernameSchema = z.object({ username: usernameSchema })

const avatarUploadSchema = z.object({
  mime: z.string().max(80),
  dataBase64: z.string().min(1).max(3_000_000),
})

export const updateUsernameFn = createServerFn({ method: 'POST' })
  .validator(updateUsernameSchema)
  .handler(({ data }) => runAction(() => updateUsername(data)))

export const uploadAvatarFn = createServerFn({ method: 'POST' })
  .validator(avatarUploadSchema)
  .handler(({ data }) => runAction(() => uploadAvatar(data)))

export const removeAvatarFn = createServerFn({ method: 'POST' }).handler(() => runAction(() => removeAvatar()))
