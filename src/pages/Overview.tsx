import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Activity, CalendarDays, Dumbbell, Footprints, Lock, Wallet, Flame, ChevronRight } from 'lucide-react'
import { CardHeader, Chip, GlassCard, Segmented, SourceBadge, Button } from '@/components/ui/Glass'
import { Columns } from '@/components/charts/Columns'
import { Ring } from '@/components/charts/Mini'
import { KpiCard } from '@/components/widgets/Kpi'
import { Timeline } from '@/components/widgets/Timeline'
import { WeatherCard } from '@/components/widgets/WeatherCard'
import { useFinanceDerived } from '@/hooks/useFinanceDerived'
import { useFinance } from '@/store/finance'
import { useLife } from '@/store/life'
import { categoryTotals, dailyBalances, goalProgress, lastMonths, liquidAccounts } from '@/lib/finance/analytics'
import { daysBetween, endOfMonth, fmtDataAge, fmtDayMonth, fmtEur0, fmtLongDate, fmtMonthShort, fmtNum, fmtPct, todayISO, addDays } from '@/lib/format'
import { greeting, timelineFor } from '@/lib/day'
import { durationMin, runKm, volumeKg, weeklyStats, weekStreak, workoutDate, isRun, weekStart } from '@/lib/training'
import { VaultGate } from './finance/VaultGate'

export function Overview() {
  const f = useFinanceDerived()
  const status = useFinance((s) => s.status)
  const { workouts, template, habits, checks, workoutSource, sync } = useLife()
  const nav = useNavigate()
  const today = todayISO()
  const [chart, setChart] = useState<'spend' | 'training'>('spend')
  const now = new Date().toTimeString().slice(0, 5)

  const weeks = useMemo(() => weeklyStats(workouts, today, 8), [workouts, today])
  const thisWeek = weeks[weeks.length - 1]
  const streak = weekStreak(weeks)

  const spendMonths = useMemo(() => {
    if (!f) return []
    return lastMonths(today, 12).map((m) => {
      const total = categoryTotals(f.txs, f.cats, m + '-01', endOfMonth(m + '-01')).reduce((s, c) => s + c.amount, 0)
      return { label: fmtMonthShort(m), value: total, highlight: m === today.slice(0, 7), sub: m }
    })
  }, [f, today])

  const balanceSpark = useMemo(() => {
    if (!f) return []
    return dailyBalances(liquidAccounts(f.data.accounts), f.txs, addDays(today, -30), today).map((p) => p.balance)
  }, [f, today])

  const monthSpent = spendMonths[spendMonths.length - 1]?.value ?? 0
  const prevSpent = spendMonths[spendMonths.length - 2]?.value ?? 0
  // gleicher Zeitpunkt im Vormonat wäre exakter; Monatsfortschritt als Näherung
  const dayFrac = Number(today.slice(8, 10)) / Number(endOfMonth(today).slice(8, 10))
  const spentChange = prevSpent ? monthSpent / (prevSpent * dayFrac) - 1 : 0

  const goal = f?.data.goals[0]
  const gp = goal && f ? goalProgress(goal, f.txs, today) : null

  const timeline = timelineFor(today, template, workouts)
  const daysToPay = f ? daysBetween(today, f.free.until) : null
  const weekDays = Array.from({ length: 7 }, (_, i) => addDays(weekStart(today), i))
  const habitsDone = habits.reduce((s, h) => s + weekDays.filter((d) => checks[d]?.includes(h.id)).length, 0)
  const habitsTarget = habits.reduce((s, h) => s + h.perWeek, 0)

  return (
    <div className="space-y-5">
      {/* Begrüßung */}
      <div className="flex flex-wrap items-end justify-between gap-3 px-1">
        <div>
          <p className="text-muted text-sm">{fmtLongDate(today)}</p>
          <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">{greeting()}, Luca</h1>
          <p className="text-muted mt-1 text-sm">
            {f && daysToPay !== null ? (
              <>
                Noch <b className="text-[var(--text)]">{daysToPay} {daysToPay === 1 ? 'Tag' : 'Tage'}</b> bis zum Lohn – {f.free.free >= 0 ? <>du hast <b className="text-[var(--text)]">{fmtEur0(f.free.perDay)}</b> pro Tag.</> : <>es fehlen <b className="text-rose-400">{fmtEur0(-f.free.free)}</b>.</>}
              </>
            ) : (
              <>Diese Woche {thisWeek.sessions}/4 Workouts · {thisWeek.km.toLocaleString('de-DE')} / 10 km gelaufen.</>
            )}
          </p>
        </div>
        {f?.warnings.length ? (
          <Chip tone="warn" className="py-1 text-xs">
            Kündigungsfrist: {f.warnings[0].contract.name} bis {fmtDayMonth(f.warnings[0].deadline)}
          </Chip>
        ) : null}
      </div>

      <div className="grid gap-5 xl:grid-cols-[1fr_360px]">
        <div className="space-y-5">
          {/* KPI-Reihe */}
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {status === 'unlocked' && f ? (
              <>
                <KpiCard
                  label="Frei bis zum Lohn"
                  icon={<Wallet size={13} />}
                  value={fmtEur0(f.free.free)}
                  sub={`${fmtEur0(f.free.perDay)}/Tag · ${fmtDataAge(f.lastDate ?? today)}`}
                  spark={balanceSpark}
                  change={f.pace.status === 'ok' ? 'Im Plan' : f.pace.status === 'more' ? '+ mehr als sonst' : '+ zu schnell'}
                  tone={f.pace.status === 'ok' ? 'good' : f.pace.status === 'more' ? 'warn' : 'bad'}
                  delay={0}
                  onClick={() => nav('/finanzen')}
                />
                <KpiCard
                  label="Ausgaben Monat"
                  icon={<Activity size={13} />}
                  value={fmtEur0(monthSpent)}
                  sub="vs. Vormonat (hochgerechnet)"
                  spark={spendMonths.slice(-6).map((m) => m.value)}
                  change={`${spentChange > 0 ? '+' : '−'}${fmtPct(Math.abs(spentChange))}`}
                  tone={spentChange > 0.1 ? 'bad' : spentChange > 0 ? 'warn' : 'good'}
                  delay={0.05}
                  onClick={() => nav('/finanzen/geldfluss')}
                />
              </>
            ) : (
              <GlassCard className="col-span-2 flex items-center justify-between gap-3 p-4">
                <div className="flex items-center gap-3">
                  <div className="grid size-10 place-items-center rounded-2xl bg-white/10">
                    <Lock size={18} />
                  </div>
                  <div>
                    <div className="font-medium">Finanzen gesperrt</div>
                    <div className="text-muted text-xs">Entsperre den Tresor für Kontostand & Budget.</div>
                  </div>
                </div>
                <Button variant="primary" size="sm" onClick={() => nav('/finanzen')}>
                  Öffnen
                </Button>
              </GlassCard>
            )}
            <KpiCard
              label="Workouts Woche"
              icon={<Dumbbell size={13} />}
              value={
                <>
                  {thisWeek.sessions}
                  <span className="text-muted text-lg"> / 4</span>
                </>
              }
              sub={streak ? `${streak} Wochen Streak 🔥` : 'Streak startet bei 4/Woche'}
              spark={weeks.map((w) => w.sessions)}
              change={thisWeek.sessions >= 4 ? '+ Ziel erreicht' : `−${4 - thisWeek.sessions} offen`}
              tone={thisWeek.sessions >= 4 ? 'good' : 'neutral'}
              delay={0.1}
              onClick={() => nav('/training')}
            />
            <KpiCard
              label="Laufen Woche"
              icon={<Footprints size={13} />}
              value={
                <>
                  {thisWeek.km.toLocaleString('de-DE')}
                  <span className="text-muted text-lg"> / 10 km</span>
                </>
              }
              sub="Winter-Challenge"
              spark={weeks.map((w) => w.km)}
              change={thisWeek.km >= 10 ? '+ geschafft' : `−${(10 - thisWeek.km).toLocaleString('de-DE', { maximumFractionDigits: 1 })} km`}
              tone={thisWeek.km >= 10 ? 'good' : 'neutral'}
              delay={0.15}
              onClick={() => nav('/training')}
            />
          </div>

          {/* Hauptdiagramm */}
          <GlassCard delay={0.2}>
            <CardHeader
              title={chart === 'spend' ? 'Ausgaben pro Monat' : 'Trainingsvolumen pro Woche'}
              subtitle={
                chart === 'spend' ? (
                  <SourceBadge source="Kontoauszug (CSV)" at={f?.lastDate ? fmtDataAge(f.lastDate) : 'gesperrt'} />
                ) : (
                  <SourceBadge source={workoutSource === 'hevy' ? 'Hevy API' : workoutSource === 'csv' ? 'Hevy CSV' : 'Beispieldaten'} at={sync.hevy?.lastSuccess ? `Stand ${fmtDayMonth(sync.hevy.lastSuccess.slice(0, 10))}` : undefined} live={workoutSource === 'hevy'} />
                )
              }
              right={
                <Segmented
                  value={chart}
                  onChange={setChart}
                  options={[
                    { value: 'spend', label: 'Geld' },
                    { value: 'training', label: 'Training' },
                  ]}
                />
              }
            />
            {chart === 'spend' ? (
              f ? (
                <Columns data={spendMonths} format={fmtEur0} height={240} avg={spendMonths.slice(0, -1).reduce((s, m) => s + m.value, 0) / Math.max(1, spendMonths.length - 1)} />
              ) : (
                <VaultGate compact>
                  <></>
                </VaultGate>
              )
            ) : (
              <Columns
                data={weeks.map((w, i) => ({ label: fmtDayMonth(w.week), value: w.volume, highlight: i === weeks.length - 1, sub: `Woche ab ${fmtDayMonth(w.week)} · ${w.sessions} Einheiten` }))}
                format={(v) => `${fmtNum(v)} kg`}
                height={240}
              />
            )}
          </GlassCard>

          {/* Bento unten */}
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {gp && (
              <GlassCard delay={0.25} onClick={() => nav('/finanzen/sparziele')} className="cursor-pointer">
                <CardHeader title={gp.goal.name} subtitle="Sparziel" right={<ChevronRight size={16} className="text-muted" />} />
                <div className="flex items-center gap-4">
                  <Ring value={gp.pct} size={76} stroke={8}>
                    {Math.round(gp.pct * 100)}%
                  </Ring>
                  <div>
                    <div className="font-display text-xl font-semibold tabular">{fmtEur0(gp.saved)}</div>
                    <div className="text-muted text-xs">von {fmtEur0(gp.goal.target)}</div>
                    <Chip tone={gp.onTrack ? 'good' : 'warn'} className="mt-1.5">
                      {gp.projectedDate ? `fertig ~${fmtMonthShort(gp.projectedDate)} ${gp.projectedDate.slice(0, 4)}` : 'keine Sparrate'}
                    </Chip>
                  </div>
                </div>
              </GlassCard>
            )}
            <GlassCard delay={0.3} onClick={() => nav('/ziele')} className="cursor-pointer">
              <CardHeader title="Gewohnheiten" subtitle={`${habitsDone} / ${habitsTarget} diese Woche`} right={<Flame size={16} className="text-orange-400" />} />
              <div className="space-y-2">
                {habits.slice(0, 4).map((h) => (
                  <div key={h.id} className="flex items-center gap-2">
                    <span className="w-16 truncate text-xs">{h.name}</span>
                    <div className="flex flex-1 gap-1">
                      {weekDays.map((d) => (
                        <div key={d} className="h-2.5 flex-1 rounded-full" style={{ background: checks[d]?.includes(h.id) ? h.color : 'var(--hairline)', opacity: d > today ? 0.4 : 1 }} />
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </GlassCard>
            <GlassCard delay={0.35} onClick={() => nav('/training')} className="cursor-pointer md:col-span-2 lg:col-span-1">
              <CardHeader title="Letzte Workouts" subtitle="Hevy" right={<ChevronRight size={16} className="text-muted" />} />
              <div className="space-y-2.5">
                {workouts.slice(0, 3).map((w) => (
                  <div key={w.id} className="flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <div className="truncate font-medium">{w.title}</div>
                      <div className="text-muted text-xs">
                        {fmtDayMonth(workoutDate(w))} · {durationMin(w)} Min.
                      </div>
                    </div>
                    <span className="text-muted tabular text-xs">{isRun(w) ? `${runKm(w).toLocaleString('de-DE')} km` : `${fmtNum(volumeKg(w))} kg`}</span>
                  </div>
                ))}
              </div>
            </GlassCard>
          </div>
        </div>

        {/* Rechte Spalte: Heute */}
        <aside className="space-y-5">
          <GlassCard delay={0.1}>
            <CardHeader
              title="Heute"
              subtitle={fmtLongDate(today)}
              icon={<CalendarDays size={16} />}
              right={
                <Button size="sm" variant="subtle" onClick={() => nav('/tag')}>
                  Tag <ChevronRight size={14} />
                </Button>
              }
            />
            <Timeline items={timeline} now={now} />
          </GlassCard>
          <WeatherCard delay={0.2} days={4} />
        </aside>
      </div>
    </div>
  )
}
