// Liest den geheimen ICS-Link (Secret ICS_URL, mehrere mit Leerzeichen getrennt) und speichert
// Termine von -7 bis +60 Tagen in calendar_events. Einfache RRULE-Unterstützung (DAILY/WEEKLY/MONTHLY/YEARLY).
import { admin, callerUserIds, cors, json, setStatus } from '../_shared/auth.ts'

interface Ev { uid: string; title: string; start: Date; end?: Date; all_day: boolean; rrule?: string; exdates: Set<string> }

function unfold(text: string) {
  return text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)
}

function parseDate(value: string, params: string): { d: Date; allDay: boolean } {
  if (/VALUE=DATE(?!-)/.test(params) || /^\d{8}$/.test(value)) {
    return { d: new Date(Date.UTC(+value.slice(0, 4), +value.slice(4, 6) - 1, +value.slice(6, 8))), allDay: true }
  }
  const m = value.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/)
  if (!m) return { d: new Date(value), allDay: false }
  const [, y, mo, da, h, mi, s, z] = m
  if (z) return { d: new Date(Date.UTC(+y, +mo - 1, +da, +h, +mi, +s)), allDay: false }
  // Lokale Zeit (TZID): wir nehmen Europe/Berlin an und rechnen den Offset aus.
  const guess = new Date(Date.UTC(+y, +mo - 1, +da, +h, +mi, +s))
  const berlin = new Date(guess.toLocaleString('en-US', { timeZone: 'Europe/Berlin' }))
  const utc = new Date(guess.toLocaleString('en-US', { timeZone: 'UTC' }))
  return { d: new Date(guess.getTime() - (berlin.getTime() - utc.getTime())), allDay: false }
}

const unescape = (s: string) => s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1')

function parseIcs(text: string): Ev[] {
  const out: Ev[] = []
  let cur: Partial<Ev> | null = null
  for (const line of unfold(text)) {
    if (line === 'BEGIN:VEVENT') cur = { exdates: new Set() }
    else if (line === 'END:VEVENT' && cur) {
      if (cur.start && cur.uid) out.push({ title: '(ohne Titel)', all_day: false, ...cur } as Ev)
      cur = null
    } else if (cur) {
      const i = line.indexOf(':')
      if (i < 0) continue
      const [name, ...p] = line.slice(0, i).split(';')
      const params = p.join(';')
      const value = line.slice(i + 1)
      if (name === 'UID') cur.uid = value
      else if (name === 'SUMMARY') cur.title = unescape(value)
      else if (name === 'DTSTART') { const r = parseDate(value, params); cur.start = r.d; cur.all_day = r.allDay }
      else if (name === 'DTEND') cur.end = parseDate(value, params).d
      else if (name === 'RRULE') cur.rrule = value
      else if (name === 'EXDATE') value.split(',').forEach((v) => cur!.exdates!.add(parseDate(v, params).d.toISOString()))
      else if (name === 'STATUS' && value === 'CANCELLED') cur.uid = undefined
    }
  }
  return out
}

function expand(e: Ev, from: Date, to: Date): Ev[] {
  if (!e.rrule) return e.start >= from && e.start <= to ? [e] : []
  const rule = Object.fromEntries(e.rrule.split(';').map((kv) => kv.split('=')))
  const freq = rule.FREQ as string
  const interval = +(rule.INTERVAL ?? 1)
  const until = rule.UNTIL ? parseDate(rule.UNTIL, '').d : undefined
  const count = rule.COUNT ? +rule.COUNT : Infinity
  const dur = e.end ? e.end.getTime() - e.start.getTime() : 0
  const days = rule.BYDAY ? (rule.BYDAY as string).split(',').map((d) => ['SU', 'MO', 'TU', 'WE', 'TH', 'FR', 'SA'].indexOf(d.slice(-2))) : null
  const res: Ev[] = []
  let n = 0
  const step = (d: Date, k: number) => {
    const x = new Date(d)
    if (freq === 'DAILY') x.setUTCDate(x.getUTCDate() + k)
    else if (freq === 'WEEKLY') x.setUTCDate(x.getUTCDate() + 7 * k)
    else if (freq === 'MONTHLY') x.setUTCMonth(x.getUTCMonth() + k)
    else if (freq === 'YEARLY') x.setUTCFullYear(x.getUTCFullYear() + k)
    else return null
    return x
  }
  for (let i = 0; i < 2000; i++) {
    const base = step(e.start, i * interval)
    if (!base || base > to || (until && base > until)) break
    const candidates = freq === 'WEEKLY' && days
      ? days.map((wd) => { const x = new Date(base); x.setUTCDate(x.getUTCDate() + ((wd - base.getUTCDay() + 7) % 7)); return x })
      : [base]
    for (const c of candidates) {
      if (c < e.start || (until && c > until) || c > to) continue
      if (++n > count) return res
      if (c >= from && !e.exdates.has(c.toISOString())) res.push({ ...e, start: c, end: dur ? new Date(c.getTime() + dur) : undefined })
    }
  }
  return res
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const db = admin()
  const users = await callerUserIds(req, db)
  if (!users) return json({ error: 'unauthorized' }, 401)
  const urls = (Deno.env.get('ICS_URL') ?? '').split(/\s+/).filter(Boolean)
  if (!urls.length) return json({ error: 'ICS_URL fehlt' }, 500)

  const from = new Date(Date.now() - 7 * 864e5)
  const to = new Date(Date.now() + 60 * 864e5)
  for (const userId of users) {
    try {
      const events: Ev[] = []
      for (const url of urls) {
        const r = await fetch(url.replace(/^webcal:/, 'https:'))
        if (!r.ok) throw new Error(`ICS ${r.status}`)
        for (const e of parseIcs(await r.text())) events.push(...expand(e, from, to))
      }
      const rows = new Map(events.map((e) => [`${e.uid}|${e.start.toISOString()}`, { user_id: userId, uid: e.uid, title: e.title, start: e.start.toISOString(), end: e.end?.toISOString() ?? null, all_day: e.all_day }]))
      // Fenster komplett ersetzen, damit gelöschte Termine verschwinden
      await db.from('calendar_events').delete().eq('user_id', userId).gte('start', from.toISOString())
      if (rows.size) {
        const { error } = await db.from('calendar_events').upsert([...rows.values()])
        if (error) throw error
      }
      await setStatus(db, userId, 'calendar')
    } catch (e) {
      await setStatus(db, userId, 'calendar', e instanceof Error ? e.message : String(e))
      return json({ error: 'sync fehlgeschlagen' }, 502)
    }
  }
  return json({ ok: true })
})
