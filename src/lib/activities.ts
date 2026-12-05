import type { SupabaseClient } from '@supabase/supabase-js'
import { validDate } from '@/lib/admin-guard'
import type { Activity, ActivityCategory, ActivityColor } from '@/features/activity/types'

export const ACTIVITY_CATEGORIES: ActivityCategory[] = ['activity', 'meeting', 'reminder', 'task']
export const ACTIVITY_COLORS: ActivityColor[] = ['blue', 'green', 'red', 'amber', 'purple']

export const ACTIVITY_SELECT =
  'id, activity_date, end_date, start_time, title, description, category, color, is_completed, created_at, updated_at'

export interface ValidatedActivityPayload {
  activity_date: string
  end_date: string
  start_time: string | null
  title: string
  description: string | null
  category: ActivityCategory
  color: ActivityColor
  is_completed?: boolean
}

/** Validate and normalize create/update payloads for single-day or between-date activities. */
export function validateActivityPayload(
  body: Record<string, unknown>,
  requireCompleted = false,
): { data?: ValidatedActivityPayload; errors?: Record<string, string> } {
  const title = String(body.title ?? '').trim()
  const description = String(body.description ?? '').trim()
  const activityDate = validDate(String(body.activity_date ?? '').trim())
  const rawEndDate = String(body.end_date ?? '').trim()
  const parsedEndDate = rawEndDate ? validDate(rawEndDate) : activityDate
  const startTime = String(body.start_time ?? '').trim()
  const rawCategory = String(body.category ?? 'activity').trim().toLowerCase()
  const rawColor = String(body.color ?? 'blue').trim().toLowerCase()

  const errors: Record<string, string> = {}

  if (!title) {
    errors.title = 'Title is required.'
  } else if (title.length > 150) {
    errors.title = 'Title can be at most 150 characters.'
  }

  if (description.length > 1000) {
    errors.description = 'Description can be at most 1000 characters.'
  }

  if (!activityDate) {
    errors.activity_date = 'Please select a valid start date (YYYY-MM-DD).'
  }

  if (rawEndDate && !parsedEndDate) {
    errors.end_date = 'Please select a valid end date (YYYY-MM-DD).'
  } else if (activityDate && parsedEndDate && parsedEndDate < activityDate) {
    errors.end_date = 'End date cannot be earlier than start date.'
  }

  if (startTime.length > 20) {
    errors.start_time = 'Time can be at most 20 characters.'
  }

  if (!ACTIVITY_CATEGORIES.includes(rawCategory as ActivityCategory)) {
    errors.category = 'Invalid category.'
  }

  if (!ACTIVITY_COLORS.includes(rawColor as ActivityColor)) {
    errors.color = 'Invalid color.'
  }

  if (Object.keys(errors).length > 0 || !activityDate || !parsedEndDate) {
    return { errors }
  }

  const data: ValidatedActivityPayload = {
    activity_date: activityDate,
    end_date: parsedEndDate,
    start_time: startTime || null,
    title,
    description: description || null,
    category: rawCategory as ActivityCategory,
    color: rawColor as ActivityColor,
  }

  if (requireCompleted || typeof body.is_completed === 'boolean') {
    data.is_completed = Boolean(body.is_completed)
  }

  return { data }
}

/** Query filtered, non-deleted activities overlapping the requested date window. */
export async function fetchActivities(
  supabase: SupabaseClient,
  sp: URLSearchParams,
): Promise<Activity[]> {
  let query = supabase
    .from('activities')
    .select(ACTIVITY_SELECT)
    .is('deleted_at', null)

  const dateFrom = validDate(sp.get('date_from'))
  const dateTo = validDate(sp.get('date_to'))
  const category = (sp.get('category') ?? '').trim().toLowerCase()
  const rawSearch = (sp.get('search') ?? '').trim()

  // Interval overlap: [activity_date, end_date] overlaps [dateFrom, dateTo] iff end_date >= dateFrom && activity_date <= dateTo
  if (dateFrom) {
    query = query.gte('end_date', dateFrom)
  }
  if (dateTo) {
    query = query.lte('activity_date', dateTo)
  }
  if (category && category !== 'all' && ACTIVITY_CATEGORIES.includes(category as ActivityCategory)) {
    query = query.eq('category', category)
  }
  if (rawSearch) {
    // Strip PostgREST `.or()` delimiter characters so arbitrary user search never breaks filter parsing.
    const clean = rawSearch.replace(/[,()]/g, ' ').trim()
    if (clean) {
      query = query.or(`title.ilike.%${clean}%,description.ilike.%${clean}%`)
    }
  }

  const { data, error } = await query
    .order('activity_date', { ascending: true })
    .order('end_date', { ascending: true })
    .order('start_time', { ascending: true, nullsFirst: false })
    .order('id', { ascending: true })
    .range(0, 4999)

  if (error) {
    throw new Error(error.message)
  }

  return (data ?? []) as Activity[]
}
