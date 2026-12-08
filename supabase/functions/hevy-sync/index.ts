// Holt Workouts aus der Hevy-API (braucht Hevy Pro) und speichert sie in hevy_workouts.
// Der API-Key liegt nur als Supabase Secret HEVY_API_KEY vor – nie im Frontend.
import { admin, callerUserIds, cors, json, setStatus } from '../_shared/auth.ts'

const API = 'https://api.hevyapp.com/v1'

interface HevySet { type?: string; weight_kg?: number | null; reps?: number | null; distance_meters?: number | null; duration_seconds?: number | null }
interface HevyWorkout { id: string; title: string; start_time: string; end_time: string; exercises: { title: string; sets: HevySet[] }[] }

const convert = (w: HevyWorkout) =>
  w.exercises.map((e) => ({
    title: e.title,
    sets: e.sets.map((s) => ({
      weightKg: s.weight_kg ?? undefined,
      reps: s.reps ?? undefined,
      distanceKm: s.distance_meters ? s.distance_meters / 1000 : undefined,
      durationS: s.duration_seconds ?? undefined,
      type: s.type,
    })),
  }))

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const db = admin()
  const users = await callerUserIds(req, db)
  if (!users) return json({ error: 'unauthorized' }, 401)
  const key = Deno.env.get('HEVY_API_KEY')
  if (!key) return json({ error: 'HEVY_API_KEY fehlt' }, 500)

  let synced = 0
  for (const userId of users) {
    try {
      // Erstes Mal: alles (max. 20 Seiten à 10), danach reichen die letzten 3 Seiten.
      const { count } = await db.from('hevy_workouts').select('id', { count: 'exact', head: true }).eq('user_id', userId)
      const maxPages = count ? 3 : 20
      for (let page = 1; page <= maxPages; page++) {
        const r = await fetch(`${API}/workouts?page=${page}&pageSize=10`, { headers: { 'api-key': key, accept: 'application/json' } })
        if (r.status === 404) break
        if (!r.ok) throw new Error(`Hevy ${r.status}`)
        const body = (await r.json()) as { page_count: number; workouts: HevyWorkout[] }
        if (!body.workouts?.length) break
        const rows = body.workouts.map((w) => ({ id: w.id, user_id: userId, title: w.title, start_time: w.start_time, end_time: w.end_time, exercises: convert(w), updated_at: new Date().toISOString() }))
        const { error } = await db.from('hevy_workouts').upsert(rows)
        if (error) throw error
        synced += rows.length
        if (page >= body.page_count) break
      }
      await setStatus(db, userId, 'hevy')
    } catch (e) {
      await setStatus(db, userId, 'hevy', e instanceof Error ? e.message : String(e))
      return json({ error: 'sync fehlgeschlagen' }, 502)
    }
  }
  return json({ synced })
})
