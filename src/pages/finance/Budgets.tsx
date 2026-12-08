import { useState } from 'react'
import { Plus, Sparkles, Trash2 } from 'lucide-react'
import { Bar, Button, Chip, GlassCard, CardHeader, Empty } from '@/components/ui/Glass'
import { Icon } from '@/components/ui/Icon'
import { useFinanceDerived } from '@/hooks/useFinanceDerived'
import { usePeriod } from '@/hooks/usePeriod'
import { useFinance } from '@/store/finance'
import { budgetStates, budgetSuggestions } from '@/lib/finance/analytics'
import { parseAmount } from '@/lib/finance/csv'
import { fmtEur0 } from '@/lib/format'

export default function Budgets() {
  const f = useFinanceDerived()!
  const update = useFinance((s) => s.update)
  const { period } = usePeriod()
  const month = period.kind === 'month' ? period.key : f.today.slice(0, 7)
  const states = budgetStates(f.data, f.txs, month, f.today)
  const sugg = budgetSuggestions(f.data, f.txs, f.today).filter((s) => s.categoryId && !f.data.budgets.some((b) => b.categoryId === s.categoryId) && s.avg > 0)
  const [editing, setEditing] = useState<string | null>(null)
  const [val, setVal] = useState('')
  const setBudget = (categoryId: string, amount: number) =>
    update((d) => ({ ...d, budgets: d.budgets.some((b) => b.categoryId === categoryId) ? d.budgets.map((b) => (b.categoryId === categoryId ? { ...b, amount } : b)) : [...d.budgets, { categoryId, amount }] }))
  const totalB = states.reduce((s, b) => s + b.budget, 0)
  const totalS = states.reduce((s, b) => s + b.spent, 0)
  return (
    <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
      <div className="space-y-3">
        {period.kind !== 'month' && <Chip tone="warn">Budgets gelten pro Monat – zeige {month}</Chip>}
        {!states.length && (
          <GlassCard hover={false}>
            <Empty title="Noch keine Budgets" text="Nimm rechts einen Vorschlag aus deinem Durchschnitt der letzten 6 Monate." />
          </GlassCard>
        )}
        {states.map((b, i) => {
          const c = f.cats.get(b.categoryId)
          const tone = b.status === 'over' ? 'bad' : b.status === 'fast' ? 'warn' : 'good'
          return (
            <GlassCard key={b.categoryId} delay={i * 0.03} className="p-4">
              <div className="mb-2 flex items-center gap-3">
                <span className="grid size-9 place-items-center rounded-xl" style={{ background: `${c?.color}22`, color: c?.color }}>
                  <Icon name={c?.icon ?? 'CircleDashed'} size={16} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-medium">{c?.name}</div>
                  <div className="text-muted text-xs">{b.sentence}</div>
                </div>
                <Chip tone={tone}>{b.status === 'over' ? 'drüber' : b.status === 'fast' ? 'zu schnell' : 'im Plan'}</Chip>
                {editing === b.categoryId ? (
                  <form onSubmit={(e) => { e.preventDefault(); const a = parseAmount(val); if (a) setBudget(b.categoryId, Math.abs(a)); setEditing(null) }}>
                    <input autoFocus className="field w-24 py-1 text-right" value={val} onChange={(e) => setVal(e.target.value)} onBlur={() => setEditing(null)} />
                  </form>
                ) : (
                  <button onClick={() => { setEditing(b.categoryId); setVal(String(b.budget / 100)) }} className="tabular text-sm font-semibold hover:text-accent-glow">
                    {fmtEur0(b.spent)} <span className="text-muted font-normal">/ {fmtEur0(b.budget)}</span>
                  </button>
                )}
                <button onClick={() => update((d) => ({ ...d, budgets: d.budgets.filter((x) => x.categoryId !== b.categoryId) }))} className="text-muted">
                  <Trash2 size={14} />
                </button>
              </div>
              <Bar value={b.spent} max={b.budget} marker={b.expectedPct} color={tone === 'bad' ? '#f87171' : tone === 'warn' ? '#fbbf24' : c?.color} />
            </GlassCard>
          )
        })}
      </div>
      <div className="space-y-4">
        <GlassCard hover={false}>
          <CardHeader title="Gesamt" subtitle={month} />
          <div className="font-display text-2xl font-semibold tabular">
            {fmtEur0(totalS)} <span className="text-muted text-base">/ {fmtEur0(totalB)}</span>
          </div>
          <Bar className="mt-2" value={totalS} max={totalB} marker={states[0]?.expectedPct} />
        </GlassCard>
        <GlassCard hover={false}>
          <CardHeader title="Vorschläge" subtitle="Ø der letzten 6 Monate" icon={<Sparkles size={15} />} />
          <div className="space-y-2">
            {sugg.slice(0, 8).map((s) => {
              const c = f.cats.get(s.categoryId!)
              return (
                <div key={s.categoryId} className="flex items-center gap-2 text-sm">
                  <Icon name={c?.icon ?? 'CircleDashed'} size={14} style={{ color: c?.color }} />
                  <span className="flex-1 truncate">{c?.name}</span>
                  <span className="tabular text-muted">{fmtEur0(s.avg)}</span>
                  <Button size="sm" variant="subtle" onClick={() => setBudget(s.categoryId!, s.avg)}>
                    <Plus size={13} />
                  </Button>
                </div>
              )
            })}
            {!sugg.length && <div className="text-muted text-sm">Alle Kategorien haben schon ein Budget.</div>}
          </div>
        </GlassCard>
      </div>
    </div>
  )
}
