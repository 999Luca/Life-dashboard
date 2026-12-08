import type { TemplateItem } from '@/store/life'
import { workoutDate, type Workout } from './training'

export interface TimelineItem {
  id: string
  start: string
  end?: string
  title: string
  kind: TemplateItem['kind'] | 'event' | 'done'
  note?: string
  done?: boolean
}

export function isoWeekday(d: string) {
  const wd = new Date(d + 'T12:00:00').getDay()
  return wd === 0 ? 7 : wd
}

/** Fußball-Winterpause: Hallenkick läuft, Training/Spiele erst wieder ab Februar */
export function timelineFor(date: string, template: TemplateItem[], workouts: Workout[], events: TimelineItem[] = []): TimelineItem[] {
  const wd = isoWeekday(date)
  const done = workouts.filter((w) => workoutDate(w) === date)
  const items: TimelineItem[] = template
    .filter((t) => t.weekday === wd)
    .map((t) => {
      const hit = t.kind === 'gym' ? done.find((w) => !/lauf|run/i.test(w.title)) : t.kind === 'run' ? done.find((w) => /lauf|run/i.test(w.title)) : undefined
      return { id: t.id, start: t.start, end: t.end, title: t.title, kind: t.kind, note: hit ? `erledigt · ${hit.title}` : t.note, done: !!hit }
    })
  for (const w of done) {
    if (items.some((i) => i.done && i.note?.includes(w.title))) continue
    const s = new Date(w.start)
    items.push({ id: w.id, start: `${String(s.getHours()).padStart(2, '0')}:${String(s.getMinutes()).padStart(2, '0')}`, title: w.title, kind: 'done', note: 'aus Hevy', done: true })
  }
  return [...items, ...events].sort((a, b) => a.start.localeCompare(b.start))
}

export function greeting(h = new Date().getHours()) {
  if (h < 5) return 'Gute Nacht'
  if (h < 11) return 'Guten Morgen'
  if (h < 14) return 'Mahlzeit'
  if (h < 18) return 'Hey'
  return 'Guten Abend'
}
