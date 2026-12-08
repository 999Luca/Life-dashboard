import { supabase } from './supabase'
import type { Workout } from './training'

/** Holt die Workouts, die die Edge Function „hevy-sync“ stündlich in Supabase schreibt. */
export async function loadHevyFromSupabase(): Promise<{ workouts: Workout[]; status?: { last_success?: string; last_error?: string; last_run?: string } } | null> {
  if (!supabase) return null
  const { data: session } = await supabase.auth.getSession()
  if (!session.session) return null
  const [{ data, error }, { data: st }] = await Promise.all([
    supabase.from('hevy_workouts').select('id,title,start_time,end_time,exercises').order('start_time', { ascending: false }).limit(400),
    supabase.from('sync_status').select('last_success,last_error,last_run').eq('source', 'hevy').maybeSingle(),
  ])
  if (error) throw new Error(error.message)
  return {
    workouts: (data ?? []).map((w) => ({ id: w.id, title: w.title, start: w.start_time, end: w.end_time, exercises: w.exercises })),
    status: st ?? undefined,
  }
}

export async function triggerHevySync() {
  if (!supabase) throw new Error('Supabase ist noch nicht eingerichtet')
  const { data, error } = await supabase.functions.invoke('hevy-sync', { body: {} })
  if (error) throw new Error(error.message)
  return data as { synced: number }
}
