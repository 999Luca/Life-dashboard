import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bar as RBar, BarChart, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine, Legend } from 'recharts'
import { Bar, CardHeader, Chip, GlassCard, Segmented } from '@/components/ui/Glass'
import { SankeyChart, type FlowLink, type FlowNode } from '@/components/charts/Sankey'
import { Heatmap } from '@/components/charts/Heatmap'
import { Icon } from '@/components/ui/Icon'
import { useFinanceDerived } from '@/hooks/useFinanceDerived'
import { usePeriod } from '@/hooks/usePeriod'
import { categoryTotals, dailySpend, flowSummary, lastMonths, merchantRanking, monthlySeries, kindOf } from '@/lib/finance/analytics'
import { endOfMonth, fmtEur0, fmtLongDate, fmtMonthShort, fmtPct } from '@/lib/format'

export default function Flow() {
  const f = useFinanceDerived()!
  const { period } = usePeriod()
  const nav = useNavigate()
  const [view, setView] = useState<'sankey' | 'table'>('sankey')
  const { txs, cats } = f
  const sum = flowSummary(txs, cats, period.from, period.to)
  const expenses = categoryTotals(txs, cats, period.from, period.to, 'expense')
  const income = categoryTotals(txs, cats, period.from, period.to, 'income')
  const savings = categoryTotals(txs, cats, period.from, period.to, 'saving')
  const name = (id: string | null) => (id ? cats.get(id)?.name ?? id : 'Ohne Kategorie')
  const color = (id: string | null) => (id ? cats.get(id)?.color ?? '#94a3b8' : '#94a3b8')
  const goCat = (id: string | null) => nav(`/finanzen/buchungen?p=${period.key}&q=${encodeURIComponent(id ? `kategorie:"${name(id)}"` : 'ist:unkategorisiert')}`)

  const { nodes, links } = useMemo(() => {
    const nodes: FlowNode[] = []
    const links: FlowLink[] = []
    const hub = { id: 'hub', name: 'Einnahmen', color: '#34d399' }
    nodes.push(hub)
    for (const i of income) {
      nodes.push({ id: 'in:' + i.categoryId, name: name(i.categoryId), color: color(i.categoryId) })
      links.push({ source: 'in:' + i.categoryId, target: 'hub', value: i.amount / 100 })
    }
    const outTotal = sum.expenses + sum.savings
    if (outTotal > sum.income) {
      nodes.push({ id: 'in:reserve', name: 'Aus Rücklagen', color: '#f87171' })
      links.push({ source: 'in:reserve', target: 'hub', value: (outTotal - sum.income) / 100 })
    }
    const top = expenses.slice(0, 9)
    const rest = expenses.slice(9).reduce((s, e) => s + e.amount, 0)
    for (const e of top) {
      nodes.push({ id: 'out:' + e.categoryId, name: name(e.categoryId), color: color(e.categoryId) })
      links.push({ source: 'hub', target: 'out:' + e.categoryId, value: e.amount / 100 })
    }
    if (rest > 0) {
      nodes.push({ id: 'out:more', name: 'Weitere', color: '#64748b' })
      links.push({ source: 'hub', target: 'out:more', value: rest / 100 })
    }
    if (sum.savings > 0) {
      nodes.push({ id: 'out:saving', name: 'Sparen', color: '#60a5fa' })
      links.push({ source: 'hub', target: 'out:saving', value: sum.savings / 100 })
    }
    if (sum.net > 0) {
      nodes.push({ id: 'out:rest', name: 'Übrig', color: '#a3e635' })
      links.push({ source: 'hub', target: 'out:rest', value: sum.net / 100 })
    }
    return { nodes, links }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [txs, period.key])

  const months = lastMonths(period.to < f.today ? period.to : f.today, 6)
  const heatFrom = period.kind === 'month' ? period.from : period.from
  const heat = dailySpend(txs, cats, heatFrom, period.to < f.today ? period.to : f.today)
  const topDays = [...heat.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5)
  const merchants = merchantRanking(txs, cats, period.from, period.to).slice(0, 10)

  const year = Number(period.to.slice(0, 4))
  const yoy = Array.from({ length: 12 }, (_, i) => {
    const m = String(i + 1).padStart(2, '0')
    const cur = categoryTotals(txs, cats, `${year}-${m}-01`, endOfMonth(`${year}-${m}-01`)).reduce((s, c) => s + c.amount, 0)
    const prev = categoryTotals(txs, cats, `${year - 1}-${m}-01`, endOfMonth(`${year - 1}-${m}-01`)).reduce((s, c) => s + c.amount, 0)
    return { label: fmtMonthShort(`${year}-${m}`), cur: cur / 100, prev: prev / 100 }
  })

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ['Einnahmen', fmtEur0(sum.income), 'good'],
          ['Ausgaben', fmtEur0(sum.expenses), 'neutral'],
          ['Saldo', fmtEur0(sum.income - sum.expenses), sum.income - sum.expenses >= 0 ? 'good' : 'bad'],
          ['Sparquote', fmtPct(sum.savingsRate), sum.savingsRate >= 0.2 ? 'good' : sum.savingsRate > 0 ? 'warn' : 'bad'],
        ].map(([l, v, t], i) => (
          <GlassCard key={l} delay={i * 0.04} className="p-4">
            <div className="text-muted text-xs">{l}</div>
            <div className="font-display mt-1 text-2xl font-semibold tabular">{v}</div>
            {l === 'Sparquote' && <Chip tone={t as 'good'}>{sum.savingsRate >= 0.2 ? 'stark' : 'ausbaufähig'}</Chip>}
          </GlassCard>
        ))}
      </div>

      <GlassCard hover={false}>
        <CardHeader
          title="Geldfluss"
          subtitle={`${period.label} · klick auf eine Kategorie für die Buchungen`}
          right={<Segmented value={view} onChange={setView} options={[{ value: 'sankey', label: 'Diagramm' }, { value: 'table', label: 'Tabelle' }]} />}
        />
        {!links.length ? (
          <div className="text-muted py-10 text-center text-sm">Keine Buchungen im Zeitraum.</div>
        ) : view === 'sankey' ? (
          <>
            <div className="hidden md:block">
              <SankeyChart nodes={nodes} links={links} height={Math.max(320, nodes.length * 30)} onClick={(id) => id.startsWith('out:') && !['out:more', 'out:saving', 'out:rest'].includes(id) && goCat(id.slice(4))} />
            </div>
            <div className="space-y-2.5 md:hidden">
              <FlowList items={expenses} total={sum.income || sum.expenses} name={name} color={color} onClick={goCat} icon={(id) => (id ? cats.get(id)?.icon : undefined)} />
            </div>
          </>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-muted text-left text-xs">
              <tr>
                <th className="py-2 font-medium">Kategorie</th>
                <th className="py-2 text-right font-medium">Betrag</th>
                <th className="py-2 text-right font-medium">Anteil Einnahmen</th>
                <th className="py-2 text-right font-medium">Buchungen</th>
              </tr>
            </thead>
            <tbody>
              {[...income.map((x) => ({ ...x, k: 'Einnahme' })), ...expenses.map((x) => ({ ...x, k: 'Ausgabe' })), ...savings.map((x) => ({ ...x, k: 'Sparen' }))].map((x) => (
                <tr key={x.k + x.categoryId} className="cursor-pointer border-t border-hairline hover:bg-white/5" onClick={() => goCat(x.categoryId)}>
                  <td className="py-2">
                    <span className="mr-2 inline-block size-2 rounded-full" style={{ background: color(x.categoryId) }} />
                    {name(x.categoryId)} <span className="text-muted text-xs">· {x.k}</span>
                  </td>
                  <td className="tabular py-2 text-right">{fmtEur0(x.amount)}</td>
                  <td className="tabular text-muted py-2 text-right">{sum.income ? fmtPct(x.amount / sum.income, 1) : '–'}</td>
                  <td className="tabular text-muted py-2 text-right">{x.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </GlassCard>

      {/* Kleine Diagramme pro Kategorie */}
      <div>
        <h2 className="font-display mb-3 px-1 text-lg font-semibold">Kategorien im Verlauf</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {expenses.slice(0, 8).map((e, i) => {
            const series = monthlySeries(txs, cats, months, (_t, p) => (p.categoryId === e.categoryId && p.amount < 0 && kindOf(p.categoryId, cats, p.amount) === 'expense' ? -p.amount : 0))
            const prev = series.slice(0, -1)
            const avg = prev.reduce((s, x) => s + x.value, 0) / Math.max(1, prev.length)
            const cur = series[series.length - 1].value
            const diff = avg ? cur / avg - 1 : 0
            return (
              <GlassCard key={e.categoryId ?? 'x'} delay={i * 0.03} className="cursor-pointer p-4" onClick={() => goCat(e.categoryId)}>
                <div className="flex items-center gap-2 text-sm font-medium">
                  <Icon name={(e.categoryId && cats.get(e.categoryId)?.icon) || 'CircleDashed'} size={14} style={{ color: color(e.categoryId) }} />
                  <span className="truncate">{name(e.categoryId)}</span>
                </div>
                <div className="mt-1 flex items-baseline justify-between">
                  <span className="font-display text-lg font-semibold tabular">{fmtEur0(cur)}</span>
                  <Chip tone={Math.abs(diff) < 0.1 ? 'neutral' : diff > 0 ? 'warn' : 'good'}>{Math.abs(diff) < 0.1 ? 'wie sonst' : diff > 0 ? `${fmtPct(diff)} mehr` : `${fmtPct(-diff)} weniger`}</Chip>
                </div>
                <div className="mt-2 h-14">
                  <ResponsiveContainer>
                    <BarChart data={series.map((s) => ({ ...s, v: s.value / 100 }))} margin={{ top: 2, right: 0, left: 0, bottom: 0 }}>
                      <YAxis hide />
                      <ReferenceLine y={avg / 100} stroke="var(--text-muted)" strokeDasharray="3 3" />
                      <RBar dataKey="v" radius={4} fill={color(e.categoryId)} fillOpacity={0.8} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </GlassCard>
            )
          })}
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <GlassCard hover={false}>
          <CardHeader title="Ausgaben pro Tag" subtitle={period.label} />
          <Heatmap from={heatFrom} to={period.to < f.today ? period.to : f.today} values={heat} />
          <div className="mt-4">
            <div className="text-muted mb-2 text-xs font-medium">Teuerste Tage</div>
            {topDays.map(([d, v]) => (
              <button key={d} onClick={() => nav(`/finanzen/buchungen?q=datum:${d}&alle=1`)} className="flex w-full justify-between py-1 text-sm hover:text-accent-glow">
                <span>{fmtLongDate(d)}</span>
                <span className="tabular font-medium">{fmtEur0(v)}</span>
              </button>
            ))}
          </div>
        </GlassCard>
        <GlassCard hover={false}>
          <CardHeader title="Händler" subtitle="Anteil an den Ausgaben" />
          <div className="space-y-2.5">
            {merchants.map((m) => (
              <button key={m.name} onClick={() => nav(`/finanzen/buchungen?p=${period.key}&q=${encodeURIComponent(`händler:"${m.name}"`)}`)} className="block w-full text-left">
                <div className="mb-1 flex justify-between text-sm">
                  <span className="truncate">{m.name}</span>
                  <span className="text-muted tabular text-xs">
                    {m.count}× · {fmtPct(m.share)} · <b className="text-[var(--text)]">{fmtEur0(m.amount)}</b>
                  </span>
                </div>
                <Bar value={m.share} max={merchants[0]?.share ?? 1} />
              </button>
            ))}
          </div>
        </GlassCard>
      </div>

      <GlassCard hover={false}>
        <CardHeader title={`Jahresvergleich ${year - 1} vs. ${year}`} subtitle="Ausgaben Monat für Monat" />
        <div className="h-64">
          <ResponsiveContainer>
            <LineChart data={yoy} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
              <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
              <YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} width={48} tickFormatter={(v) => `${v} €`} />
              <Tooltip formatter={(v) => fmtEur0(Number(v) * 100)} contentStyle={{ background: 'var(--glass-strong)', border: '1px solid var(--glass-edge)', borderRadius: 12 }} />
              <Legend />
              <Line dataKey="prev" name={String(year - 1)} stroke="var(--text-muted)" strokeDasharray="4 4" dot={false} />
              <Line dataKey="cur" name={String(year)} stroke="#3b82f6" strokeWidth={2.5} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </GlassCard>
    </div>
  )
}

function FlowList({ items, total, name, color, onClick, icon }: { items: { categoryId: string | null; amount: number }[]; total: number; name: (id: string | null) => string; color: (id: string | null) => string; onClick: (id: string | null) => void; icon: (id: string | null) => string | undefined }) {
  return (
    <>
      {items.map((e) => (
        <button key={e.categoryId ?? 'x'} onClick={() => onClick(e.categoryId)} className="block w-full text-left">
          <div className="mb-1 flex items-center gap-2 text-sm">
            <Icon name={icon(e.categoryId) ?? 'CircleDashed'} size={14} style={{ color: color(e.categoryId) }} />
            <span className="flex-1 truncate">{name(e.categoryId)}</span>
            <span className="tabular font-medium">{fmtEur0(e.amount)}</span>
          </div>
          <Bar value={e.amount} max={total} color={color(e.categoryId)} />
        </button>
      ))}
    </>
  )
}

