import { useEffect, useRef, useState } from 'react'
import { Bar, BarChart, Line, ComposedChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { ChevronDown, Dumbbell, Flame, Footprints, RefreshCw, Timer, Upload } from 'lucide-react'
import { Button, CardHeader, Chip, GlassCard, SourceBadge } from '@/components/ui/Glass'
import { KpiCard } from '@/components/widgets/Kpi'
import { useLife } from '@/store/life'
import { daysSinceLast, durationMin, isRun, parseHevyCsv, runKm, setCount, volumeKg, weeklyStats, weekStreak, workoutDate } from '@/lib/training'
import { loadHevyFromSupabase, triggerHevySync } from '@/lib/hevy'
import { readCsvFile } from '@/store/importQueue'
import { cx, fmtDayMonth, fmtLongDate, fmtNum, relTime, todayISO } from '@/lib/format'

const PLAN = ['Mo · Lower A', 'Di · Upper A', 'Mi · Hallenkick', 'Do · Lower B', 'Sa · Upper B']

export default function Training() {
  const { workouts, workoutSource, setWorkouts, sync, setSync } = useLife()
  const today = todayISO()
  const [busy, setBusy] = useState(false)
  const [open, setOpen] = useState<string | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)
  const weeks = weeklyStats(workouts, today, 12)
  const cur = weeks[weeks.length - 1]
  const streak = weekStreak(weeks)
  const vol4 = weeks.slice(-4).reduce((s, w) => s + w.volume, 0)
  const volPrev4 = weeks.slice(-8, -4).reduce((s, w) => s + w.volume, 0)
  const volTrend = volPrev4 ? vol4 / volPrev4 - 1 : 0
  const since = daysSinceLast(workouts.filter((w) => !isRun(w)), today)

  useEffect(() => {
    loadHevyFromSupabase()
      .then((r) => {
        if (!r) return
        if (r.workouts.length) setWorkouts(r.workouts, 'hevy')
        setSync('hevy', { lastSuccess: r.status?.last_success, lastError: r.status?.last_error ?? undefined, lastRun: r.status?.last_run })
      })
      .catch((e) => setSync('hevy', { lastError: (e as Error).message }))
  }, [setWorkouts, setSync])

  const syncNow = async () => {
    setBusy(true)
    try {
      await triggerHevySync()
      const r = await loadHevyFromSupabase()
      if (r) setWorkouts(r.workouts, 'hevy')
      setSync('hevy', { lastSuccess: new Date().toISOString(), lastError: undefined })
    } catch (e) {
      setSync('hevy', { lastError: (e as Error).message })
    } finally {
      setBusy(false)
    }
  }

  const importCsv = async (f: File | undefined) => {
    if (!f) return
    let text: string
    try {
      text = await readCsvFile(f)
    } catch (e) {
      setSync('hevy', { lastError: (e as Error).message })
      return
    }
    const w = parseHevyCsv(text)
    if (w.length) {
      setWorkouts(w, 'csv')
      setSync('hevy', { lastSuccess: new Date().toISOString(), lastError: undefined })
    } else setSync('hevy', { lastError: 'Keine Workouts in der CSV gefunden' })
  }

  const src = workoutSource === 'hevy' ? 'Hevy API' : workoutSource === 'csv' ? 'Hevy CSV' : 'Beispieldaten'

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <h1 className="font-display text-3xl font-semibold tracking-tight">Training</h1>
          <SourceBadge source={src} at={sync.hevy?.lastSuccess ? relTime(sync.hevy.lastSuccess) : undefined} error={sync.hevy?.lastError} live={workoutSource === 'hevy'} />
        </div>
        <div className="flex gap-2">
          <Button size="sm" onClick={() => fileRef.current?.click()}>
            <Upload size={14} /> Hevy-CSV
          </Button>
          <input ref={fileRef} type="file" hidden onChange={(e) => void importCsv(e.target.files?.[0])} />
          <Button size="sm" variant="primary" onClick={() => void syncNow()} disabled={busy}>
            <RefreshCw size={14} className={busy ? 'animate-spin' : ''} /> Jetzt syncen
          </Button>
        </div>
      </div>
      {sync.hevy?.lastError && <GlassCard hover={false} className="border-rose-400/30 bg-rose-400/10 p-3 text-sm text-rose-400">Hevy-Sync: {sync.hevy.lastError}</GlassCard>}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard label="Einheiten Woche" icon={<Dumbbell size={13} />} value={<>{cur.sessions}<span className="text-muted text-lg"> / 4</span></>} spark={weeks.map((w) => w.sessions)} change={cur.sessions >= 4 ? '+ Ziel' : `−${4 - cur.sessions}`} tone={cur.sessions >= 4 ? 'good' : 'neutral'} sub={since !== undefined ? `letztes vor ${since} ${since === 1 ? 'Tag' : 'Tagen'}` : undefined} />
        <KpiCard label="Streak" icon={<Flame size={13} />} value={`${streak} Wo.`} sub="Wochen mit 4+ Einheiten" delay={0.05} />
        <KpiCard label="Volumen 4 Wochen" icon={<Timer size={13} />} value={`${fmtNum(Math.round(vol4 / 1000))} t`} spark={weeks.map((w) => w.volume)} change={`${volTrend >= 0 ? '+' : '−'}${Math.abs(Math.round(volTrend * 100))} %`} tone={volTrend >= 0 ? 'good' : 'warn'} delay={0.1} />
        <KpiCard label="Laufen Woche" icon={<Footprints size={13} />} value={<>{cur.km.toLocaleString('de-DE')}<span className="text-muted text-lg"> / 10 km</span></>} spark={weeks.map((w) => w.km)} change={cur.km >= 10 ? '+ geschafft' : `−${(10 - cur.km).toLocaleString('de-DE', { maximumFractionDigits: 1 })} km`} tone={cur.km >= 10 ? 'good' : 'neutral'} delay={0.15} sub="Winter-Challenge" />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <GlassCard hover={false}>
          <CardHeader title="Einheiten & Volumen" subtitle="letzte 12 Wochen · Ziel 4/Woche" />
          <div className="h-56">
            <ResponsiveContainer>
              <ComposedChart data={weeks.map((w, i) => ({ ...w, label: fmtDayMonth(w.week), t: Math.round(w.volume / 100) / 10, cur: i === weeks.length - 1 }))} margin={{ top: 6, right: 4, left: 0, bottom: 0 }}>
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 10 }} />
                <YAxis yAxisId="s" hide domain={[0, 6]} />
                <YAxis yAxisId="v" hide />
                <Tooltip contentStyle={{ background: 'var(--glass-strong)', border: '1px solid var(--glass-edge)', borderRadius: 12 }} formatter={(v, n) => (n === 't' ? `${v} t` : v)} />
                <ReferenceLine yAxisId="s" y={4} stroke="#34d399" strokeDasharray="4 4" />
                <Bar yAxisId="s" dataKey="sessions" name="Einheiten" radius={8} fill="#3b82f6" fillOpacity={0.85} />
                <Line yAxisId="v" dataKey="t" name="t" stroke="#a855f7" strokeWidth={2} dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>
        <GlassCard hover={false}>
          <CardHeader title="Laufkilometer" subtitle="Winter-Challenge · 10 km pro Woche" />
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={weeks.map((w) => ({ label: fmtDayMonth(w.week), km: w.km }))} margin={{ top: 6, right: 4, left: 0, bottom: 0 }}>
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 10 }} />
                <YAxis hide domain={[0, 14]} />
                <Tooltip contentStyle={{ background: 'var(--glass-strong)', border: '1px solid var(--glass-edge)', borderRadius: 12 }} formatter={(v) => `${v} km`} />
                <ReferenceLine y={10} stroke="#34d399" strokeDasharray="4 4" />
                <Bar dataKey="km" radius={8} fill="#22d3ee" fillOpacity={0.85} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>
      </div>

      <div className="grid gap-5 lg:grid-cols-[1fr_300px]">
        <GlassCard hover={false}>
          <CardHeader title="Letzte Workouts" subtitle={`${workouts.length} insgesamt`} />
          <div className="space-y-1">
            {workouts.slice(0, 20).map((w) => (
              <div key={w.id} className="rounded-2xl hover:bg-white/5">
                <button onClick={() => setOpen(open === w.id ? null : w.id)} className="flex w-full items-center gap-3 px-2 py-2.5 text-left">
                  <span className={cx('grid size-9 place-items-center rounded-xl', isRun(w) ? 'bg-cyan-400/15 text-cyan-400' : 'bg-blue-500/15 text-blue-400')}>{isRun(w) ? <Footprints size={16} /> : <Dumbbell size={16} />}</span>
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-medium">{w.title}</div>
                    <div className="text-muted text-xs">
                      {fmtLongDate(workoutDate(w))} · {durationMin(w)} Min. · {isRun(w) ? `${runKm(w).toLocaleString('de-DE')} km` : `${w.exercises.length} Übungen · ${setCount(w)} Sätze`}
                    </div>
                  </div>
                  {!isRun(w) && <span className="tabular text-sm font-medium">{fmtNum(volumeKg(w))} kg</span>}
                  <ChevronDown size={14} className={cx('text-muted transition', open === w.id && 'rotate-180')} />
                </button>
                {open === w.id && (
                  <div className="space-y-1 px-14 pb-3 text-xs">
                    {w.exercises.map((e) => (
                      <div key={e.title} className="flex justify-between gap-3">
                        <span>{e.title}</span>
                        <span className="text-muted tabular">{e.sets.map((s) => (s.distanceKm ? `${s.distanceKm} km` : `${s.weightKg ?? 'KG'}×${s.reps ?? '–'}`)).join(' · ')}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </GlassCard>
        <GlassCard hover={false}>
          <CardHeader title="Wochenplan" subtitle="Hevy-Routinen" />
          <div className="space-y-2">
            {PLAN.map((p) => (
              <div key={p} className="glass rounded-xl px-3 py-2 text-sm">
                {p}
              </div>
            ))}
            <Chip tone="neutral" className="mt-2">Fußball: Winterpause bis Ende Januar</Chip>
          </div>
        </GlassCard>
      </div>
    </div>
  )
}
