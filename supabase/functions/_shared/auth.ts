// Gemeinsame Helfer für die Edge Functions (Deno).
import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'

export const cors = {
  'Access-Control-Allow-Origin': Deno.env.get('ALLOWED_ORIGIN') ?? '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

export const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })

export const admin = (): SupabaseClient =>
  createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } })

/**
 * Wer ruft auf? Entweder pg_cron (Header x-cron-secret) oder der eingeloggte Nutzer (JWT).
 * Gibt die Nutzer-IDs zurück, für die synchronisiert werden soll – oder null (= 401).
 */
export async function callerUserIds(req: Request, db: SupabaseClient): Promise<string[] | null> {
  const cron = req.headers.get('x-cron-secret')
  const expected = Deno.env.get('CRON_SECRET')
  if (cron && expected && cron === expected) {
    const { data, error } = await db.auth.admin.listUsers({ perPage: 10 })
    if (error) throw error
    return data.users.map((u) => u.id)
  }
  const token = req.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  const { data, error } = await db.auth.getUser(token)
  if (error || !data.user) return null
  return [data.user.id]
}

export async function setStatus(db: SupabaseClient, userId: string, source: string, err?: string) {
  const now = new Date().toISOString()
  await db.from('sync_status').upsert({ user_id: userId, source, last_run: now, ...(err ? { last_error: err } : { last_success: now, last_error: null }) })
}
