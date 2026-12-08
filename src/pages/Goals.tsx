import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Flame, Plus, Trash2 } from 'lucide-react'
import { Button, CardHeader, Chip, GlassCard } from '@/components/ui/Glass'
import { Ring } from '@/components/charts/Mini'
import { useLife } from '@/store/life'
import { useFinanceDerived } from '@/hooks/useFinanceDerived'
import { goalProgress } from '@/lib/finance/analytics'
import { weekStart } from '@/lib/training'
import { addDays, cx, fmtEur0, fmtWeekday, todayISO } from '@/lib/format'

export default function Goals() {
  const today = todayISO()
  const { habits, checks, toggleCheck, addHabit, removeHabit } = useLife()
  const f = useFinanceDerived()
  const [name, setName] = useState('')
  const mon = weekStart(today)
  const days = Array.from({ length: 7 }, (_, i) => addDays(mon, i))
  const streak = (id: string, perWeek: number) => {
    // Wochen in Folge mit erreichtem Ziel (laufende Woche zählt, wenn schon erreicht)
    let s = 0
    for (let w = 0; w < 52; w++) {
      const start = addDays(mon, -7 * w)
      const n = Array.from({ length: 7 }, (_, i) => addDays(start, i)).filter((d) => checks[d]?.includes(id)).length
      if (n >= perWeek) s++
      else if (w === 0) continue
      else break
    }
    return s
  }
  return (
    <div className="space-y-5">
      <h1 className="font-display px-1 text-3xl font-semibold tracking-tight">Ziele</h1>
      <GlassCard hover={false}>
        <CardHeader title="Gewohnheiten" subtitle="Wochenraster · startet jeden Montag neu" icon={<Flame size={16} />} />
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px]">
            <thead>
              <tr className="text-muted text-xs">
                <th className="pb-2 text-left font-medium">Gewohnheit</th>
                {days.map((d) => (
                  <th key={d} className={cx('pb-2 font-medium', d === today && 'text-accent-glow')}>
                    {fmtWeekday(d)}
                    <div className="text-[10px]">{d.slice(8, 10)}.</div>
                  </th>
                ))}
                <th className="pb-2 font-medium">Woche</th>
                <th className="pb-2 font-medium">Streak</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {habits.map((h) => {
                const n = days.filter((d) => checks[d]?.includes(h.id)).length
                return (
                  <tr key={h.id} className="border-t border-hairline">
                    <td className="py-2.5 text-sm font-medium">
                      <span className="mr-2 inline-block size-2 rounded-full" style={{ background: h.color }} />
                      {h.name}
                    </td>
                    {days.map((d) => {
                      const on = checks[d]?.includes(h.id)
                      return (
                        <td key={d} className="text-center">
                          <button
                            disabled={d > today}
                            onClick={() => toggleCheck(d, h.id)}
                            className={cx('mx-auto grid size-8 place-items-center rounded-xl border transition active:scale-90 disabled:opacity-30', on ? 'border-transparent text-white' : 'border-hairline hover:bg-white/10')}
                            style={on ? { background: h.color, boxShadow: `0 0 12px ${h.color}88` } : undefined}
                            aria-label={`${h.name} ${d}`}
                          >
                            {on && <Check size={15} />}
                          </button>
                        </td>
                      )
                    })}
                    <td className="text-center">
                      <Chip tone={n >= h.perWeek ? 'good' : 'neutral'}>
                        {n}/{h.perWeek}
                      </Chip>
                    </td>
                    <td className="tabular text-center text-sm">{streak(h.id, h.perWeek)} 🔥</td>
                    <td>
                      <button onClick={() => removeHabit(h.id)} className="text-muted">
                        <Trash2 size={13} />
                      </button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <form onSubmit={(e) => { e.preventDefault(); if (name.trim()) { addHabit(name.trim()); setName('') } }} className="mt-4 flex gap-2">
          <input className="field max-w-xs py-2" placeholder="Neue Gewohnheit, z. B. Lesen" value={name} onChange={(e) => setName(e.target.value)} />
          <Button size="sm">
            <Plus size={14} /> Hinzufügen
          </Button>
        </form>
      </GlassCard>
      <div className="grid gap-4 md:grid-cols-2">
        {f ? (
          f.data.goals.map((g) => {
            const p = goalProgress(g, f.txs, f.today)
            return (
              <Link key={g.id} to="/finanzen/sparziele">
                <GlassCard className="flex items-center gap-4">
                  <Ring value={p.pct} size={72} stroke={8} color={g.color}>
                    {Math.round(p.pct * 100)}%
                  </Ring>
                  <div>
                    <div className="font-medium">{g.name}</div>
                    <div className="text-muted text-sm">
                      {fmtEur0(p.saved)} von {fmtEur0(g.target)}
                    </div>
                    <Chip tone={p.onTrack ? 'good' : 'warn'} className="mt-1">{p.onTrack ? 'im Plan' : 'hinter Plan'}</Chip>
                  </div>
                </GlassCard>
              </Link>
            )
          })
        ) : (
          <GlassCard className="text-muted text-sm">Sparziele: Finanzen entsperren, um sie zu sehen.</GlassCard>
        )}
      </div>
    </div>
  )
}
