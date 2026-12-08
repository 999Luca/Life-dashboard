import { addDays } from '@/lib/format'
import type { Workout } from '@/lib/training'

const PLANS: Record<string, [string, number, number][]> = {
  'Lower A': [['Kniebeuge (Langhantel)', 90, 6], ['Rumänisches Kreuzheben', 80, 8], ['Beinpresse', 160, 10], ['Beinbeuger liegend', 45, 12], ['Wadenheben stehend', 70, 15]],
  'Upper A': [['Bankdrücken (Langhantel)', 77.5, 6], ['Rudern vorgebeugt', 70, 8], ['Schulterdrücken (Kurzhantel)', 24, 10], ['Latzug', 65, 10], ['Bizepscurls', 14, 12], ['Trizepsdrücken Kabel', 25, 12]],
  'Lower B': [['Kreuzheben', 130, 5], ['Bulgarian Split Squat', 20, 10], ['Beinstrecker', 55, 12], ['Hip Thrust', 100, 10]],
  'Upper B': [['Schrägbankdrücken (Kurzhantel)', 30, 8], ['Klimmzüge', 0, 8], ['Seitheben', 10, 15], ['Rudern Kabel', 60, 10], ['Hammercurls', 16, 12], ['Dips', 0, 10]],
}

export function buildDemoWorkouts(today: string): Workout[] {
  const out: Workout[] = []
  let seed = 7
  const r = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 84; i >= 0; i--) {
    const d = addDays(today, -i)
    const wd = new Date(d + 'T12:00:00').getDay()
    const plan = wd === 1 ? 'Lower A' : wd === 2 ? 'Upper A' : wd === 4 ? 'Lower B' : wd === 6 ? 'Upper B' : null
    const progress = 1 + (84 - i) * 0.0012
    if (plan && r() > 0.12 && i > 0) {
      const start = new Date(`${d}T${wd === 6 ? '10:05' : '17:10'}:00`)
      const ex = PLANS[plan].map(([title, w, reps]) => ({
        title,
        sets: Array.from({ length: 3 + (r() > 0.6 ? 1 : 0) }, () => ({ weightKg: w ? Math.round(w * progress * 2) / 2 : undefined, reps: reps + Math.round(r() * 2 - 1), type: 'normal' })),
      }))
      out.push({ id: `demo-${d}`, title: plan, start: start.toISOString(), end: new Date(start.getTime() + (58 + r() * 22) * 60000).toISOString(), exercises: ex })
    }
    if ((wd === 5 || wd === 0) && i > 0 && r() > 0.2 && i < 60) {
      const start = new Date(`${d}T${wd === 5 ? '16:35' : '10:40'}:00`)
      const km = Math.round((4 + r() * 2.5) * 10) / 10
      out.push({
        id: `demo-run-${d}`,
        title: 'Laufen',
        start: start.toISOString(),
        end: new Date(start.getTime() + km * 5.6 * 60000).toISOString(),
        exercises: [{ title: 'Laufen', sets: [{ distanceKm: km, durationS: Math.round(km * 336) }] }],
      })
    }
  }
  return out.sort((a, b) => b.start.localeCompare(a.start))
}
