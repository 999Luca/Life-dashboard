import { supabase } from './supabase'
import type { TimelineItem } from './day'

export interface CalEvent {
  uid: string
  title: string
  start: string
  end?: string
  all_day: boolean
}

/** Termine, die die Edge Function „calendar-sync“ aus deinem ICS-Link liest (URL bleibt geheim in Supabase). */
export async function loadEvents(from: string, to: string): Promise<CalEvent[] | null> {
  if (!supabase) return null
  const { data: s } = await supabase.auth.getSession()
  if (!s.session) return null
  const { data, error } = await supabase.from('calendar_events').select('uid,title,start,end,all_day').gte('start', from).lte('start', to + 'T23:59:59').order('start')
  if (error) throw new Error(error.message)
  return data as CalEvent[]
}

export function eventsToTimeline(evts: CalEvent[], date: string): TimelineItem[] {
  return evts
    .filter((e) => e.start.slice(0, 10) === date)
    .map((e) => {
      const s = new Date(e.start)
      const en = e.end ? new Date(e.end) : undefined
      const hm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
      return { id: e.uid, start: e.all_day ? '00:00' : hm(s), end: en && !e.all_day ? hm(en) : undefined, title: e.title, kind: 'event' as const, note: e.all_day ? 'ganztägig' : 'Kalender' }
    })
}
