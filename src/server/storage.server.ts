import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { AppError } from '@/lib/errors'

export const DOCUMENTS_BUCKET = 'application-documents'

const globalStore = globalThis as unknown as { __mpSupabaseAdmin?: SupabaseClient }

function getStorageClient(): SupabaseClient | null {
  const url = process.env.SUPABASE_URL?.trim() || process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_SECRET_KEY?.trim()
  if (!url || !serviceKey) return null
  if (!globalStore.__mpSupabaseAdmin) {
    globalStore.__mpSupabaseAdmin = createClient(url, serviceKey, {
      auth: { persistSession: false, autoRefreshToken: false },
    })
  }
  return globalStore.__mpSupabaseAdmin
}

export function isObjectStorageConfigured(): boolean {
  return getStorageClient() !== null
}

function requireStorageClient(): SupabaseClient {
  const client = getStorageClient()
  if (!client) {
    throw new AppError(
      'STORAGE_NOT_CONFIGURED',
      'Document storage is not configured. Ask an administrator to connect Supabase Storage.',
    )
  }
  return client
}

export async function uploadDocumentObject(path: string, payload: Buffer): Promise<void> {
  const { error } = await requireStorageClient()
    .storage.from(DOCUMENTS_BUCKET)
    .upload(path, payload, { contentType: 'application/octet-stream', upsert: false })
  if (error) {
    console.error('[storage] Could not upload document object:', error.message)
    throw new AppError('UPLOAD_FAILED', 'The document could not be saved to secure storage. Please try again.')
  }
}

export async function downloadDocumentObject(path: string): Promise<Buffer | null> {
  const { data, error } = await requireStorageClient().storage.from(DOCUMENTS_BUCKET).download(path)
  if (error || !data) {
    console.error('[storage] Could not download document object:', error?.message ?? 'empty response')
    return null
  }
  return Buffer.from(await data.arrayBuffer())
}

export async function uploadAvatarObject(path: string, payload: Buffer, contentType: string): Promise<void> {
  const { error } = await requireStorageClient()
    .storage.from(DOCUMENTS_BUCKET)
    .upload(path, payload, { contentType, upsert: false })
  if (error) {
    console.error('[storage] Could not upload avatar object:', error.message)
    throw new AppError('UPLOAD_FAILED', 'Your photo could not be saved right now. Please try again.')
  }
}

export async function downloadAvatarObject(path: string): Promise<Buffer | null> {
  const { data, error } = await requireStorageClient().storage.from(DOCUMENTS_BUCKET).download(path)
  if (error || !data) {
    console.error('[storage] Could not download avatar object:', error?.message ?? 'empty response')
    return null
  }
  return Buffer.from(await data.arrayBuffer())
}

export async function removeDocumentObject(path: string): Promise<void> {
  const client = getStorageClient()
  if (!client) return
  const { error } = await client.storage.from(DOCUMENTS_BUCKET).remove([path])
  if (error) console.error('[storage] Could not remove document object:', error.message)
}
