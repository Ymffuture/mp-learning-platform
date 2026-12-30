import { useMutation, useQueryClient, useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { ImagePlus, Trash2, UserRound } from 'lucide-react'
import { useEffect, useId, useState, type ChangeEvent } from 'react'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/Field'
import { Notice, PageHeader, PageShell } from '@/components/ui/PageHeader'
import { FeeSchedulePanel } from '@/components/profile/FeeSchedulePanel'
import { useToast } from '@/components/ui/Toast'
import { requireUserRoute } from '@/lib/guards'
import { USERNAME_MAX_LENGTH, usernameSchema } from '@/lib/username'
import { getSessionFn } from '@/server/auth.functions'
import { removeAvatarFn, updateUsernameFn, uploadAvatarFn } from '@/server/profile.functions'

export const Route = createFileRoute('/account/profile')({
  head: () => ({
    meta: [
      { title: 'Your profile | MP Academy' },
      { name: 'description', content: 'Update your MP Academy profile photo and username.' },
      { name: 'robots', content: 'noindex, nofollow' },
    ],
  }),
  beforeLoad: requireUserRoute,
  component: ProfilePage,
})

const ALLOWED_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_PHOTO_BYTES = 2 * 1024 * 1024

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(new Error('File could not be read.'))
    reader.readAsDataURL(file)
  })
}

const SOURCE_COPY: Record<string, string> = {
  upload: 'You are using a photo you uploaded.',
  google: 'You are using the photo from your Google account.',
  none: 'You have no photo yet — your initials are shown instead.',
}

function ProfilePage() {
  const queryClient = useQueryClient()
  const { toast } = useToast()
  const fetchSession = useServerFn(getSessionFn)
  const saveUsernameFn = useServerFn(updateUsernameFn)
  const uploadPhotoFn = useServerFn(uploadAvatarFn)
  const deletePhotoFn = useServerFn(removeAvatarFn)

  const { data: session } = useSuspenseQuery({
    queryKey: ['session'],
    queryFn: () => fetchSession(),
  })

  const [username, setUsername] = useState(() => session?.username ?? '')
  const [usernameTouched, setUsernameTouched] = useState(false)
  const [usernameServerError, setUsernameServerError] = useState<string | null>(null)
  const [photoError, setPhotoError] = useState<string | null>(null)
  const [photoStatus, setPhotoStatus] = useState<string>('')
  const photoInputId = useId()

  useEffect(() => {
    setUsername(session?.username ?? '')
  }, [session?.username])

  const saveUsername = useMutation({
    mutationFn: (value: string) => saveUsernameFn({ data: { username: value } }),
    onSuccess: (result) => {
      if (!result.ok) {
        setUsernameServerError(result.error)
        return
      }
      setUsernameServerError(null)
      setUsernameTouched(false)
      queryClient.setQueryData(['session'], result.data)
      toast({
        title: 'Username updated',
        description: result.data.username ? `You are now @${result.data.username}.` : 'Your username was saved.',
        tone: 'success',
      })
    },
    onError: () => setUsernameServerError('Could not reach the server. Check your connection and try again.'),
  })

  const uploadPhoto = useMutation({
    mutationFn: (input: { mime: string; dataBase64: string }) => uploadPhotoFn({ data: input }),
    onSuccess: (result) => {
      if (!result.ok) {
        setPhotoError(result.error)
        setPhotoStatus('')
        return
      }
      setPhotoError(null)
      setPhotoStatus('Photo updated.')
      queryClient.setQueryData(['session'], result.data)
      toast({ title: 'Profile photo updated', tone: 'success' })
    },
    onError: () => {
      setPhotoError('Could not reach the server. Check your connection and try again.')
      setPhotoStatus('')
    },
  })

  const removePhoto = useMutation({
    mutationFn: () => deletePhotoFn(),
    onSuccess: (result) => {
      if (!result.ok) {
        setPhotoError(result.error)
        return
      }
      setPhotoError(null)
      setPhotoStatus('Photo removed.')
      queryClient.setQueryData(['session'], result.data)
      toast({ title: 'Profile photo removed', tone: 'success' })
    },
    onError: () => setPhotoError('Could not reach the server. Check your connection and try again.'),
  })

  if (!session) {
    return (
      <PageShell>
        <PageHeader eyebrow="Account" title="Your profile." />
        <p className="mt-6 text-sm text-[#4f6679]">Loading your profile…</p>
      </PageShell>
    )
  }

  const parsedUsername = usernameSchema.safeParse(username)
  const trimmedUsername = username.trim().toLowerCase()
  const usernameUnchanged = trimmedUsername === (session.username ?? '')
  const usernameError =
    usernameServerError ?? (usernameTouched && !parsedUsername.success ? parsedUsername.error.issues[0]?.message : undefined)
  const canSaveUsername = parsedUsername.success && !usernameUnchanged && !saveUsername.isPending
  const isAdmin = session.role === 'admin'
  const busy = uploadPhoto.isPending || removePhoto.isPending

  const handlePhotoChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setPhotoError(null)
    setPhotoStatus('')
    if (!ALLOWED_PHOTO_TYPES.includes(file.type)) {
      setPhotoError('Choose a JPG, PNG or WebP photo.')
      return
    }
    if (file.size > MAX_PHOTO_BYTES) {
      setPhotoError('That photo is larger than 2 MB. Choose a smaller one.')
      return
    }
    try {
      const dataBase64 = await readFileAsDataUrl(file)
      uploadPhoto.mutate({ mime: file.type, dataBase64 })
    } catch {
      setPhotoError('That photo could not be read. Try another file.')
    }
  }

  return (
    <PageShell>
      <PageHeader
        eyebrow={isAdmin ? 'Staff profile' : `Grade ${session.grade} learner · Profile`}
        title="Your profile."
        description="Your username and photo identify your account. Your email address stays private and is never shown publicly."
      />

      <div className="mt-8 grid gap-6 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
        <aside className="panel-dark flex flex-col items-center p-6 text-center sm:p-8" aria-label="Profile preview">
          <p className="eyebrow eyebrow-gold">Profile preview</p>
          <Avatar
            user={session}
            size="xl"
            className="mt-5 ring-2 ring-gold/70 ring-offset-4 ring-offset-navy"
          />
          <p className="mt-5 break-words font-display text-xl font-semibold text-white">
            {session.username ? `@${session.username}` : 'No username yet'}
          </p>
          <p className="mt-1 text-sm text-white/65">
            {isAdmin ? 'MP Academy staff' : `Grade ${session.grade} learner`}
          </p>
          <dl className="mt-6 w-full border-t border-white/12 pt-4 text-left">
            <dt className="eyebrow eyebrow-light">Sign-in email</dt>
            <dd className="mt-1 break-all text-sm text-white/85">{session.email}</dd>
          </dl>
        </aside>

        <div className="space-y-6">
          <section className="panel" aria-labelledby="profile-photo-heading">
            <div className="flex items-start gap-3 border-b border-line p-5 sm:p-6">
              <span className="flex h-10 w-10 flex-none items-center justify-center border border-line bg-paper text-teal-deep" aria-hidden="true">
                <ImagePlus size={18} />
              </span>
              <div>
                <p className="eyebrow">Profile photo</p>
                <h2 id="profile-photo-heading" className="mt-1 text-xl font-semibold">Your photo</h2>
              </div>
            </div>
            <div className="p-5 sm:p-6">
              <p className="text-sm leading-relaxed text-[#4f6679]">{SOURCE_COPY[session.avatarSource] ?? SOURCE_COPY.none}</p>

              {photoError && (
                <div className="mt-4">
                  <Notice tone="danger" title="Your photo was not changed">{photoError}</Notice>
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <label
                  htmlFor={photoInputId}
                  className={`btn btn-secondary btn-sm ${busy ? 'pointer-events-none opacity-50' : 'cursor-pointer'}`}
                  aria-disabled={busy ? 'true' : undefined}
                >
                  <ImagePlus size={14} aria-hidden="true" />
                  <span>{uploadPhoto.isPending ? 'Uploading…' : session.avatarSource === 'none' ? 'Upload a photo' : 'Change photo'}</span>
                </label>
                <input
                  id={photoInputId}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  disabled={busy}
                  onChange={(event) => void handlePhotoChange(event)}
                />
                {session.avatarSource !== 'none' && (
                  <Button
                    variant="ghost"
                    size="sm"
                    chevron={false}
                    loading={removePhoto.isPending}
                    disabled={busy}
                    onClick={() => removePhoto.mutate()}
                  >
                    <span className="flex items-center gap-1.5">
                      <Trash2 size={14} aria-hidden="true" />
                      Remove photo
                    </span>
                  </Button>
                )}
              </div>

              <p className="mt-4 text-xs leading-relaxed text-[#667c8e]">
                Square photos look best — they are cropped to a circle. JPG, PNG or WebP up to 2 MB.
                {session.avatarSource === 'google' && ' Removing it clears your Google photo until your next Google sign-in.'}
              </p>
              <p className="sr-only" role="status" aria-live="polite">{photoStatus}</p>
            </div>
          </section>

          <section className="panel" aria-labelledby="profile-username-heading">
            <div className="flex items-start gap-3 border-b border-line p-5 sm:p-6">
              <span className="flex h-10 w-10 flex-none items-center justify-center border border-line bg-paper text-teal-deep" aria-hidden="true">
                <UserRound size={18} />
              </span>
              <div>
                <p className="eyebrow">Username</p>
                <h2 id="profile-username-heading" className="mt-1 text-xl font-semibold">How you are named</h2>
              </div>
            </div>
            <form
              className="flex flex-col gap-4 p-5 sm:p-6"
              noValidate
              onSubmit={(event) => {
                event.preventDefault()
                setUsernameServerError(null)
                setUsernameTouched(true)
                if (!parsedUsername.success || usernameUnchanged) return
                saveUsername.mutate(username.trim())
              }}
            >
              <TextField
                id="profile-username"
                name="username"
                label="Username"
                placeholder="yourname"
                autoComplete="username"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={USERNAME_MAX_LENGTH}
                value={username}
                onBlur={() => setUsernameTouched(true)}
                onChange={(event) => {
                  setUsernameServerError(null)
                  setUsername(event.target.value)
                }}
                error={usernameError}
                hint="3–20 characters. Letters, numbers and underscores. Saved in lowercase."
                required
              />
              <div className="flex flex-wrap items-center gap-3">
                <Button type="submit" loading={saveUsername.isPending} disabled={!canSaveUsername}>
                  Save username
                </Button>
                {!usernameUnchanged && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    chevron={false}
                    onClick={() => {
                      setUsernameServerError(null)
                      setUsernameTouched(false)
                      setUsername(session.username ?? '')
                    }}
                  >
                    Cancel
                  </Button>
                )}
              </div>
            </form>
          </section>
        </div>
      </div>

      {!isAdmin && <FeeSchedulePanel enabled />}
    </PageShell>
  )
}
