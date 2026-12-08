import { supabase } from './supabase'

/** Kurs per ISIN über die Supabase Edge Function „quote“ (nur die ISIN wird gesendet). */
export async function fetchQuote(isin: string): Promise<{ price: number; date: string; name?: string }> {
  if (!supabase) throw new Error('Supabase ist noch nicht eingerichtet (siehe SETUP.md)')
  const { data, error } = await supabase.functions.invoke('quote', { body: { isin } })
  if (error) throw new Error(error.message)
  if (!data?.price) throw new Error(data?.error ?? 'Kein Kurs gefunden')
  return data
}
