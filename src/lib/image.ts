import crypto from 'node:crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import sharp from 'sharp'
import { STORAGE_BUCKET } from '@/lib/format'

export const MAX_IMAGE_BYTES = 2 * 1024 * 1024
const MAX_DIM = 4000
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/gif'])
const ALLOWED_EXT = new Set(['jpg', 'jpeg', 'png', 'gif'])

export type ProcessedMedia = {
  disk_path: string
  original_name: string
  mime: string
  size_bytes: number
  width: number
  height: number
  thumb_path: string
  large_path: string
  webp_path: string
}

/** Validates extension, magic bytes/decode via sharp, size (<= 2MB), dimensions (<= 4000px). */
export async function validateAndProcessImage(
  file: File,
  supabase: SupabaseClient,
): Promise<{ error?: string; media?: ProcessedMedia }> {
  if (!file || file.size <= 0) {
    return { error: 'Image is required.' }
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return { error: 'Image must be 2 MB or smaller.' }
  }
  const ext = (file.name.split('.').pop() || '').toLowerCase()
  if (!ALLOWED_EXT.has(ext) || (file.type && !ALLOWED_MIME.has(file.type))) {
    return { error: 'Only JPEG, JPG, PNG or GIF images are allowed.' }
  }

  const raw = Buffer.from(await file.arrayBuffer())
  let meta: Awaited<ReturnType<ReturnType<typeof sharp>['metadata']>>
  try {
    meta = await sharp(raw).metadata()
  } catch {
    return { error: 'File content is not a valid image.' }
  }

  const format = meta.format
  if (!format || !['jpeg', 'png', 'gif'].includes(format)) {
    return { error: 'File content is not a valid image.' }
  }
  const w = meta.width ?? 0
  const h = meta.height ?? 0
  if (w <= 0 || h <= 0 || w > MAX_DIM || h > MAX_DIM) {
    return { error: 'Image dimensions must be 4000x4000 px or smaller.' }
  }

  // Re-encode strips EXIF/GPS & embedded payloads; rotate() normalizes EXIF orientation
  const base = sharp(raw).rotate()
  const isJpeg = format === 'jpeg'
  const origBuf = isJpeg
    ? await base.clone().jpeg({ quality: 85 }).toBuffer()
    : await base.clone().png({ compressionLevel: 6 }).toBuffer()

  const webpBuf = await base.clone().webp({ quality: 82 }).toBuffer()
  const thumbBuf = await base
    .clone()
    .resize({ width: 400, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer()
  const largeBuf = await base
    .clone()
    .resize({ width: 1200, withoutEnlargement: true })
    .webp({ quality: 80 })
    .toBuffer()

  const now = new Date()
  const sub = `${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}`
  const name = crypto.randomBytes(16).toString('hex')
  const origExt = isJpeg ? 'jpg' : 'png'
  const origMime = isJpeg ? 'image/jpeg' : 'image/png'

  const diskPath = `${sub}/${name}.${origExt}`
  const webpPath = `${sub}/${name}.webp`
  const thumbPath = `${sub}/${name}_400.webp`
  const largePath = `${sub}/${name}_1200.webp`

  const uploads: Array<[string, Buffer, string]> = [
    [diskPath, origBuf, origMime],
    [webpPath, webpBuf, 'image/webp'],
    [thumbPath, thumbBuf, 'image/webp'],
    [largePath, largeBuf, 'image/webp'],
  ]

  const uploaded: string[] = []
  for (const [path, buf, contentType] of uploads) {
    const { error } = await supabase.storage
      .from(STORAGE_BUCKET)
      .upload(path, buf, { contentType, cacheControl: '31536000', upsert: false })
    if (error) {
      if (uploaded.length > 0) {
        await supabase.storage.from(STORAGE_BUCKET).remove(uploaded)
      }
      return { error: `Image upload failed: ${error.message}` }
    }
    uploaded.push(path)
  }

  return {
    media: {
      disk_path: diskPath,
      original_name: file.name.slice(0, 255),
      mime: origMime,
      size_bytes: origBuf.length,
      width: w,
      height: h,
      thumb_path: thumbPath,
      large_path: largePath,
      webp_path: webpPath,
    },
  }
}

export async function deleteMediaFiles(supabase: SupabaseClient, mediaId: number) {
  const { data: row } = await supabase
    .from('media')
    .select('id, disk_path, thumb_path, large_path, webp_path')
    .eq('id', mediaId)
    .maybeSingle()

  if (!row) return
  const paths = [row.disk_path, row.thumb_path, row.large_path, row.webp_path].filter(
    (p): p is string => Boolean(p),
  )
  if (paths.length > 0) {
    await supabase.storage.from(STORAGE_BUCKET).remove(paths)
  }
  await supabase.from('media').delete().eq('id', mediaId)
}
