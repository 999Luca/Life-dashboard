import Papa from 'papaparse'
import { addDays, daysBetween, toISO } from './format'

export interface WorkoutSet {
  weightKg?: number
  reps?: number
  distanceKm?: number
  durationS?: number
  type?: string
}
export interface WorkoutExercise {
  title: string
  sets: WorkoutSet[]
}
export interface Workout {
  id: string
  title: string
  start: string // ISO datetime
  end: string
  exercises: WorkoutExercise[]
}

export const workoutDate = (w: Workout) => toISO(new Date(w.start))
export const durationMin = (w: Workout) => Math.round((new Date(w.end).getTime() - new Date(w.start).getTime()) / 60000)
export const setCount = (w: Workout) => w.exercises.reduce((s, e) => s + e.sets.filter((x) => x.type !== 'warmup').length, 0)
export const volumeKg = (w: Workout) =>
  Math.round(w.exercises.reduce((s, e) => s + e.sets.reduce((t, x) => t + (x.weightKg ?? 0) * (x.reps ?? 0), 0), 0))
export const runKm = (w: Workout) =>
  w.exercises
    .filter((e) => /lauf|run|jog|treadmill|laufband/i.test(e.title))
    .reduce((s, e) => s + e.sets.reduce((t, x) => t + (x.distanceKm ?? 0), 0), 0)
export const isRun = (w: Workout) => runKm(w) > 0 && volumeKg(w) === 0

/** Montag der Woche */
export function weekStart(d: string) {
  const x = new Date(d + 'T12:00:00')
  const wd = (x.getDay() + 6) % 7
  return addDays(d, -wd)
}

export interface WeekStat {
  week: string
  sessions: number
  volume: number
  km: number
}

export function weeklyStats(ws: Workout[], today: string, n = 12): WeekStat[] {
  const cur = weekStart(today)
  const weeks = Array.from({ length: n }, (_, i) => addDays(cur, -7 * (n - 1 - i)))
  const map = new Map(weeks.map((w) => [w, { week: w, sessions: 0, volume: 0, km: 0 }]))
  for (const w of ws) {
    const k = weekStart(workoutDate(w))
    const e = map.get(k)
    if (!e) continue
    if (!isRun(w)) e.sessions++
    e.volume += volumeKg(w)
    e.km += runKm(w)
  }
  return [...map.values()].map((x) => ({ ...x, km: Math.round(x.km * 10) / 10 }))
}

/** Streak: Wochen in Folge mit Ziel erreicht (laufende Woche zählt, wenn schon erreicht) */
export function weekStreak(stats: WeekStat[], goal = 4) {
  let s = 0
  for (let i = stats.length - 1; i >= 0; i--) {
    if (stats[i].sessions >= goal) s++
    else if (i === stats.length - 1) continue
    else break
  }
  return s
}

export function daysSinceLast(ws: Workout[], today: string) {
  const last = ws.map(workoutDate).sort().pop()
  return last ? daysBetween(last, today) : undefined
}

/** Hevy CSV-Export → Workouts */
export function parseHevyCsv(text: string): Workout[] {
  const res = Papa.parse<Record<string, string>>(text.replace(/^﻿/, ''), { header: true, skipEmptyLines: true })
  const map = new Map<string, Workout>()
  for (const r of res.data) {
    const start = parseHevyDate(r.start_time)
    if (!start) continue
    const key = `${r.title}|${start}`
    let w = map.get(key)
    if (!w) {
      w = { id: 'csv-' + key, title: r.title, start, end: parseHevyDate(r.end_time) ?? start, exercises: [] }
      map.set(key, w)
    }
    let ex = w.exercises.find((e) => e.title === r.exercise_title)
    if (!ex) {
      ex = { title: r.exercise_title, sets: [] }
      w.exercises.push(ex)
    }
    const num = (s?: string) => (s && s.trim() !== '' ? Number(s.replace(',', '.')) : undefined)
    ex.sets.push({ weightKg: num(r.weight_kg), reps: num(r.reps), distanceKm: num(r.distance_km), durationS: num(r.duration_seconds), type: r.set_type })
  }
  return [...map.values()].sort((a, b) => b.start.localeCompare(a.start))
}

const MONTHS: Record<string, number> = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11, mär: 2, mai: 4, okt: 9, dez: 11 }

function parseHevyDate(s?: string): string | undefined {
  if (!s) return
  const m = s.match(/(\d{1,2}) (\w{3})\w* (\d{4}),? (\d{1,2}):(\d{2})/)
  if (m) {
    const mon = MONTHS[m[2].toLowerCase()]
    if (mon === undefined) return
    return new Date(Number(m[3]), mon, Number(m[1]), Number(m[4]), Number(m[5])).toISOString()
  }
  const d = new Date(s)
  return isNaN(d.getTime()) ? undefined : d.toISOString()
}

/** Antwort der Hevy-API (v1/workouts) → Workout */
export function fromHevyApi(w: {
  id: string
  title: string
  start_time: string
  end_time: string
  exercises: { title: string; sets: { weight_kg?: number | null; reps?: number | null; distance_meters?: number | null; duration_seconds?: number | null; type?: string }[] }[]
}): Workout {
  return {
    id: w.id,
    title: w.title,
    start: w.start_time,
    end: w.end_time,
    exercises: w.exercises.map((e) => ({
      title: e.title,
      sets: e.sets.map((s) => ({
        weightKg: s.weight_kg ?? undefined,
        reps: s.reps ?? undefined,
        distanceKm: s.distance_meters ? s.distance_meters / 1000 : undefined,
        durationS: s.duration_seconds ?? undefined,
        type: s.type,
      })),
    })),
  }
}
