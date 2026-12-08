import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { addDays, toISO, todayISO, uid } from '@/lib/format'
import type { Workout } from '@/lib/training'
import { buildDemoWorkouts } from '@/demo/training'

export interface TemplateItem {
  id: string
  weekday: number // 1 = Mo … 7 = So
  start: string // 'HH:MM'
  end?: string
  title: string
  kind: 'work' | 'gym' | 'football' | 'run' | 'learn' | 'commute' | 'other'
  note?: string
}

export interface Todo {
  id: string
  title: string
  done: boolean
  due?: string
}

export interface Habit {
  id: string
  name: string
  color: string
  perWeek: number
}

export interface SyncInfo {
  lastSuccess?: string
  lastError?: string
  lastRun?: string
}

interface LifeState {
  template: TemplateItem[]
  todos: Todo[]
  habits: Habit[]
  /** 'YYYY-MM-DD' → Habit-IDs */
  checks: Record<string, string[]>
  workouts: Workout[]
  workoutSource: 'demo' | 'hevy' | 'csv'
  sync: Record<string, SyncInfo>
  icsUrlSet: boolean
  addTodo(title: string): void
  toggleTodo(id: string): void
  removeTodo(id: string): void
  toggleCheck(date: string, habitId: string): void
  addHabit(name: string): void
  removeHabit(id: string): void
  setWorkouts(w: Workout[], source: LifeState['workoutSource']): void
  setSync(source: string, info: SyncInfo): void
  setTemplate(t: TemplateItem[]): void
}

const T = (weekday: number, start: string, end: string | undefined, title: string, kind: TemplateItem['kind'], note?: string): TemplateItem => ({
  id: `${weekday}-${start}-${title}`,
  weekday,
  start,
  end,
  title,
  kind,
  note,
})

export const DEFAULT_TEMPLATE: TemplateItem[] = [
  ...[1, 2, 3, 4].flatMap((d) => [
    T(d, '07:50', '08:25', 'Pendeln nach Aalen', 'commute', '38 km'),
    T(d, '08:30', '15:30', 'Papierfabrik Palm', 'work', 'vor Ort'),
    T(d, '15:35', '16:10', 'Heimfahrt', 'commute', '38 km'),
  ]),
  T(5, '08:30', '15:30', 'Homeoffice', 'work', 'Palm · remote'),
  T(1, '17:00', '18:15', 'Gym · Lower A', 'gym', 'Hevy'),
  T(2, '17:00', '18:15', 'Gym · Upper A', 'gym', 'Hevy'),
  T(3, '19:00', '20:30', 'Hallenkick', 'football', 'Winterpause bis Ende Januar'),
  T(4, '17:00', '18:15', 'Gym · Lower B', 'gym', 'Hevy'),
  T(6, '10:00', '11:15', 'Gym · Upper B', 'gym', 'Hevy'),
  T(5, '16:30', '17:15', 'Laufen 5 km', 'run', 'Winter-Challenge'),
  T(7, '10:30', '11:15', 'Laufen 5 km', 'run', 'Winter-Challenge'),
  ...[1, 2, 3, 4, 5, 6, 7].map((d) => T(d, '21:00', '21:15', 'Spanisch', 'learn', '15 Min.')),
  T(5, '15:45', '16:15', 'ABAP lernen', 'learn'),
  T(7, '17:00', '18:00', 'ABAP lernen', 'learn'),
]

export const DEFAULT_HABITS: Habit[] = [
  { id: 'gym', name: 'Gym', color: '#3b82f6', perWeek: 4 },
  { id: 'run', name: 'Laufen', color: '#22d3ee', perWeek: 2 },
  { id: 'es', name: 'Spanisch', color: '#f59e0b', perWeek: 7 },
  { id: 'abap', name: 'ABAP', color: '#a855f7', perWeek: 2 },
]

function demoChecks(): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  const today = todayISO()
  for (let i = 1; i <= 30; i++) {
    const d = addDays(today, -i)
    const wd = new Date(d).getDay()
    const list: string[] = []
    if ([1, 2, 4, 6].includes(wd) && i % 9 !== 0) list.push('gym')
    if ([5, 0].includes(wd)) list.push('run')
    if (i % 4 !== 0) list.push('es')
    if (wd === 5) list.push('abap')
    out[d] = list
  }
  return out
}

export const useLife = create<LifeState>()(
  persist(
    (set) => ({
      template: DEFAULT_TEMPLATE,
      todos: [
        { id: uid(), title: 'Kontoauszug-CSV exportieren', done: false },
        { id: uid(), title: 'Hevy API-Key holen', done: false },
        { id: uid(), title: 'Geschenk für Mama', done: false, due: toISO(new Date(Date.now() + 7 * 864e5)) },
      ],
      habits: DEFAULT_HABITS,
      checks: demoChecks(),
      workouts: buildDemoWorkouts(todayISO()),
      workoutSource: 'demo',
      sync: {},
      icsUrlSet: false,
      addTodo: (title) => set((s) => ({ todos: [{ id: uid(), title, done: false }, ...s.todos] })),
      toggleTodo: (id) => set((s) => ({ todos: s.todos.map((t) => (t.id === id ? { ...t, done: !t.done } : t)) })),
      removeTodo: (id) => set((s) => ({ todos: s.todos.filter((t) => t.id !== id) })),
      toggleCheck: (date, habitId) =>
        set((s) => {
          const cur = s.checks[date] ?? []
          return { checks: { ...s.checks, [date]: cur.includes(habitId) ? cur.filter((x) => x !== habitId) : [...cur, habitId] } }
        }),
      addHabit: (name) => set((s) => ({ habits: [...s.habits, { id: uid(), name, color: '#34d399', perWeek: 3 }] })),
      removeHabit: (id) => set((s) => ({ habits: s.habits.filter((h) => h.id !== id) })),
      setWorkouts: (w, source) => set({ workouts: w, workoutSource: source }),
      setSync: (source, info) => set((s) => ({ sync: { ...s.sync, [source]: { ...s.sync[source], ...info } } })),
      setTemplate: (t) => set({ template: t }),
    }),
    { name: 'glassy-life', version: 1 },
  ),
)
