export function validateOptionalUrl(raw: unknown, label = 'Drive link'): { value: string | null; error?: string } {
  const s = String(raw ?? '').trim()
  if (!s) return { value: null }
  if (s.length > 500) return { value: null, error: `${label} can be at most 500 characters.` }
  try {
    const u = new URL(s)
    if (!['http:', 'https:'].includes(u.protocol)) {
      return { value: null, error: `${label} must start with http:// or https://` }
    }
    return { value: s }
  } catch {
    return { value: null, error: `Enter a valid URL for ${label.toLowerCase()} (https://...).` }
  }
}
