import { useEffect, useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight, Plus, Trash2, Check } from 'lucide-react'
import { Button, CardHeader, GlassCard, SourceBadge } from '@/components/ui/Glass'
import { Timeline } from '@/components/widgets/Timeline'
import { WeatherCard } from '@/components/widgets/WeatherCard'
import { Icon } from '@/components/ui/Icon'
import { useLife } from '@/store/life'
import { useWeather } from '@/hooks/useWeather'
import { timelineFor } from '@/lib/day'
import { eventsToTimeline, loadEvents, type CalEvent } from '@/lib/calendar'
import { weatherLabel } from '@/lib/weather'
import { addDays, cx, fmtLongDate, todayISO } from '@/lib/format'

export default function Day() {
  const today = todayISO()
  const [date, setDate] = useState(today)
  const { template, workouts, todos, addTodo, toggleTodo, removeTodo } = useLife()
  const [events, setEvents] = useState<CalEvent[] | null>(null)
  const [calErr, setCalErr] = useState<string | null>(null)
  const [todo, setTodo] = useState('')
  const weather = useWeather()
  useEffect(() => {
    loadEvents(addDays(today, -7), addDays(today, 30))
      .then(setEvents)
      .catch((e) => setCalErr((e as Error).message))
  }, [today])
  const items = timelineFor(date, template, workouts, events ? eventsToTimeline(events, date) : [])
  const w = weather.data?.daily.find((d) => d.date === date)
  const now = date === today ? new Date().toTimeString().slice(0, 5) : date < today ? '24:00' : '00:00'
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 px-1">
        <h1 className="font-display text-3xl font-semibold tracking-tight">{date === today ? 'Heute' : fmtLongDate(date)}</h1>
        <div className="glass flex items-center rounded-full p-1">
          <button onClick={() => setDate(addDays(date, -1))} className="grid size-8 place-items-center rounded-full hover:bg-white/10" aria-label="Vorheriger Tag">
            <ChevronLeft size={16} />
          </button>
          <button onClick={() => setDate(today)} className="px-3 text-sm font-medium">
            {fmtLongDate(date)}
          </button>
          <button onClick={() => setDate(addDays(date, 1))} className="grid size-8 place-items-center rounded-full hover:bg-white/10" aria-label="Nächster Tag">
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
      <div className="grid gap-5 lg:grid-cols-[1fr_360px]">
        <GlassCard hover={false}>
          <CardHeader
            title="Timeline"
            icon={<CalendarDays size={16} />}
            subtitle={<SourceBadge source={events ? 'Wochenplan + Kalender' : 'Wochenplan'} error={calErr} at={events ? `${events.length} Termine` : 'Kalender noch nicht verbunden'} />}
            right={
              w && (
                <span className="text-muted flex items-center gap-1.5 text-sm">
                  <Icon name={weatherLabel(w.code).icon} size={16} /> {Math.round(w.min)}° / {Math.round(w.max)}°
                </span>
              )
            }
          />
          <Timeline items={items} now={now} />
        </GlassCard>
        <div className="space-y-5">
          <GlassCard hover={false}>
            <CardHeader title="To-dos" subtitle={`${todos.filter((t) => !t.done).length} offen`} />
            <form onSubmit={(e) => { e.preventDefault(); if (todo.trim()) { addTodo(todo.trim()); setTodo('') } }} className="mb-3 flex gap-2">
              <input className="field py-2" placeholder="Neues To-do" value={todo} onChange={(e) => setTodo(e.target.value)} />
              <Button variant="primary" size="sm" className="h-auto">
                <Plus size={16} />
              </Button>
            </form>
            <div className="space-y-1">
              {todos.map((t) => (
                <div key={t.id} className="group flex items-center gap-2 rounded-xl px-1 py-1.5 hover:bg-white/5">
                  <button onClick={() => toggleTodo(t.id)} className={cx('grid size-5 place-items-center rounded-md border', t.done ? 'border-accent bg-accent text-white' : 'border-hairline')}>
                    {t.done && <Check size={13} />}
                  </button>
                  <span className={cx('flex-1 text-sm', t.done && 'text-muted line-through')}>{t.title}</span>
                  <button onClick={() => removeTodo(t.id)} className="text-muted opacity-0 group-hover:opacity-100">
                    <Trash2 size={13} />
                  </button>
                </div>
              ))}
            </div>
          </GlassCard>
          <WeatherCard days={7} />
        </div>
      </div>
    </div>
  )
}
