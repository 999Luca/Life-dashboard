import { useState } from 'react'
import { Car, Pencil, Plus, Trash2 } from 'lucide-react'
import { Area, ComposedChart, Line, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { Button, CardHeader, Chip, GlassCard, Empty } from '@/components/ui/Glass'
import { Dialog, Field } from '@/components/ui/Dialog'
import { Ring } from '@/components/charts/Mini'
import { useFinanceDerived } from '@/hooks/useFinanceDerived'
import { useFinance } from '@/store/finance'
import { goalProgress, loanRate, monthsBetween } from '@/lib/finance/analytics'
import { parseAmount } from '@/lib/finance/csv'
import { addMonths, fmtEur, fmtEur0, fmtMedDate, fmtMonthShort, uid } from '@/lib/format'
import type { SavingsGoal } from '@/lib/finance/types'

export default function SavingsGoals() {
  const f = useFinanceDerived()!
  const [edit, setEdit] = useState<SavingsGoal | null>(null)
  return (
    <div className="space-y-5">
      <div className="flex justify-end">
        <Button variant="primary" size="sm" onClick={() => setEdit({ id: uid(), name: '', target: 100000, date: addMonths(f.today, 12), startAmount: 0, color: '#3b82f6' })}>
          <Plus size={14} /> Neues Sparziel
        </Button>
      </div>
      {!f.data.goals.length && (
        <GlassCard hover={false}>
          <Empty title="Noch kein Sparziel" text="Leg ein Ziel an und ordne ein Konto oder einen Empfänger zu – der Fortschritt kommt aus deinen echten Buchungen." />
        </GlassCard>
      )}
      {f.data.goals.map((g) => (
        <GoalCard key={g.id} goal={g} onEdit={() => setEdit(g)} />
      ))}
      {edit && <GoalDialog goal={edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

function GoalCard({ goal, onEdit }: { goal: SavingsGoal; onEdit: () => void }) {
  const f = useFinanceDerived()!
  const base = goalProgress(goal, f.txs, f.today)
  const [rate, setRate] = useState<number | null>(null)
  const p = rate !== null ? goalProgress(goal, f.txs, f.today, rate) : base
  const months = Math.max(1, monthsBetween(f.today, goal.date))
  // Soll-Linie vs. Prognose
  const chart = Array.from({ length: Math.min(36, months + 2) }, (_, i) => {
    const d = addMonths(f.today.slice(0, 8) + '01', i)
    return {
      label: `${fmtMonthShort(d)} ${d.slice(2, 4)}`,
      soll: Math.min(goal.target, base.saved + base.requiredMonthly * i) / 100,
      prognose: Math.min(goal.target * 1.2, p.saved + p.monthlyRate * i) / 100,
    }
  })
  const loan = goal.loan
  const rest = loan ? Math.max(0, loan.price - Math.max(goal.target, p.saved)) : 0
  return (
    <GlassCard hover={false}>
      <CardHeader
        title={goal.name}
        subtitle={`Ziel ${fmtEur0(goal.target)} bis ${fmtMedDate(goal.date)}${goal.match ? ` · zählt: „${goal.match}“` : ''}`}
        right={
          <Button size="sm" variant="subtle" onClick={onEdit}>
            <Pencil size={14} />
          </Button>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[220px_1fr]">
        <div className="flex flex-col items-center gap-3">
          <Ring value={p.pct} size={150} stroke={14} color={goal.color}>
            <div className="text-center">
              <div className="font-display text-2xl font-semibold">{Math.round(p.pct * 100)}%</div>
              <div className="text-muted text-[11px]">{fmtEur0(p.saved)}</div>
            </div>
          </Ring>
          <Chip tone={p.onTrack ? 'good' : 'warn'}>{p.projectedDate ? `fertig ~${fmtMedDate(p.projectedDate)}` : 'keine Sparrate erkannt'}</Chip>
          <div className="text-muted text-center text-xs">
            Erkannte Sparrate <b className="text-[var(--text)]">{fmtEur0(base.monthlyRate)}</b>/Monat
            <br />
            Nötig für das Datum: <b className="text-[var(--text)]">{fmtEur0(base.requiredMonthly)}</b>/Monat
          </div>
        </div>
        <div className="space-y-5">
          <div className="h-48">
            <ResponsiveContainer>
              <ComposedChart data={chart} margin={{ top: 6, right: 6, left: 0, bottom: 0 }}>
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 10 }} minTickGap={20} />
                <YAxis hide />
                <Tooltip formatter={(v) => fmtEur0(Number(v) * 100)} contentStyle={{ background: 'var(--glass-strong)', border: '1px solid var(--glass-edge)', borderRadius: 12 }} />
                <Area dataKey="prognose" name="Prognose" stroke={goal.color} fill={goal.color} fillOpacity={0.15} strokeWidth={2} />
                <Line dataKey="soll" name="Soll-Linie" stroke="var(--text-muted)" strokeDasharray="5 5" dot={false} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
          <div>
            <div className="mb-1 flex justify-between text-sm">
              <span className="font-medium">Was wäre, wenn …</span>
              <span className="tabular">{fmtEur0(p.monthlyRate)} / Monat</span>
            </div>
            <input type="range" min={0} max={Math.max(150000, base.requiredMonthly * 2)} step={2500} value={rate ?? base.monthlyRate} onChange={(e) => setRate(Number(e.target.value))} className="w-full accent-blue-500" />
            <div className="text-muted text-xs">
              → neues Zieldatum: <b className="text-[var(--text)]">{p.projectedDate ? fmtMedDate(p.projectedDate) : 'nie'}</b>
              {rate !== null && (
                <button className="ml-2 text-accent-glow" onClick={() => setRate(null)}>
                  zurücksetzen
                </button>
              )}
            </div>
          </div>
          <div>
            <div className="mb-2 text-sm font-medium">Monat für Monat</div>
            <div className="flex flex-wrap gap-2">
              {base.months.map((m) => (
                <div key={m.month} className="glass rounded-xl px-3 py-2 text-xs">
                  <div className="text-muted">{fmtMonthShort(m.month)}</div>
                  <div className="tabular font-semibold">{fmtEur0(m.saved)}</div>
                  <Chip tone={m.ok ? 'good' : 'warn'} className="mt-1">{m.ok ? 'im Plan' : 'offen'}</Chip>
                </div>
              ))}
            </div>
          </div>
          {loan && (
            <div className="rounded-2xl border border-hairline p-4">
              <div className="mb-2 flex items-center gap-2 text-sm font-medium">
                <Car size={15} /> Kredit für den Rest
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                <div>
                  <div className="text-muted text-xs">Kaufpreis</div>
                  <div className="tabular font-semibold">{fmtEur0(loan.price)}</div>
                </div>
                <div>
                  <div className="text-muted text-xs">Anzahlung</div>
                  <div className="tabular font-semibold">{fmtEur0(goal.target)}</div>
                </div>
                <div>
                  <div className="text-muted text-xs">Kredit</div>
                  <div className="tabular font-semibold">{fmtEur0(rest)}</div>
                </div>
                <div>
                  <div className="text-muted text-xs">Rate ({loan.years} J., {String(loan.rate * 100).replace('.', ',')} %)</div>
                  <div className="tabular font-semibold text-accent-glow">{fmtEur(loanRate(rest, loan.years, loan.rate))}/Monat</div>
                </div>
              </div>
              <p className="text-muted mt-2 text-xs">Zinsen gesamt: {fmtEur0(loanRate(rest, loan.years, loan.rate) * loan.years * 12 - rest)}. Kaufpreis im Bearbeiten-Dialog anpassen.</p>
            </div>
          )}
        </div>
      </div>
    </GlassCard>
  )
}

function GoalDialog({ goal, onClose }: { goal: SavingsGoal; onClose: () => void }) {
  const update = useFinance((s) => s.update)
  const data = useFinance((s) => s.data)!
  const [g, setG] = useState(goal)
  const [target, setTarget] = useState(String(goal.target / 100))
  const [start, setStart] = useState(String(goal.startAmount / 100))
  const [price, setPrice] = useState(goal.loan ? String(goal.loan.price / 100) : '')
  const exists = data.goals.some((x) => x.id === goal.id)
  const save = () => {
    const next: SavingsGoal = {
      ...g,
      name: g.name || 'Sparziel',
      target: Math.abs(parseAmount(target) ?? 0),
      startAmount: parseAmount(start) ?? 0,
      loan: price ? { price: Math.abs(parseAmount(price) ?? 0), years: g.loan?.years ?? 2, rate: g.loan?.rate ?? 0.06 } : undefined,
    }
    update((d) => ({ ...d, goals: exists ? d.goals.map((x) => (x.id === g.id ? next : x)) : [...d.goals, next] }))
    onClose()
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={exists ? 'Sparziel bearbeiten' : 'Neues Sparziel'}
      footer={
        <>
          {exists && (
            <Button variant="subtle" className="mr-auto text-rose-400" onClick={() => { update((d) => ({ ...d, goals: d.goals.filter((x) => x.id !== g.id) })); onClose() }}>
              <Trash2 size={14} /> Löschen
            </Button>
          )}
          <Button onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" onClick={save}>Speichern</Button>
        </>
      }
    >
      <div className="space-y-3">
        <Field label="Name">
          <input className="field" value={g.name} onChange={(e) => setG({ ...g, name: e.target.value })} placeholder="z. B. Auto-Anzahlung" />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Zielbetrag (€)">
            <input className="field" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} />
          </Field>
          <Field label="Zieldatum">
            <input className="field" type="date" value={g.date} onChange={(e) => setG({ ...g, date: e.target.value })} />
          </Field>
          <Field label="Schon gespart (€)">
            <input className="field" inputMode="decimal" value={start} onChange={(e) => setStart(e.target.value)} />
          </Field>
          <Field label="Farbe">
            <input className="field h-10 p-1" type="color" value={g.color} onChange={(e) => setG({ ...g, color: e.target.value })} />
          </Field>
        </div>
        <Field label="Empfänger / Text, der als Einzahlung zählt" hint="z. B. „Trade Republic“, „Tagesgeld“ oder IBAN – Abbuchungen damit zählen zum Ziel">
          <input className="field" value={g.match ?? ''} onChange={(e) => setG({ ...g, match: e.target.value || undefined })} />
        </Field>
        <Field label="Oder: Konto, dessen Saldo zählt">
          <select className="field" value={g.accountId ?? ''} onChange={(e) => setG({ ...g, accountId: e.target.value || undefined })}>
            <option value="">—</option>
            {data.accounts.map((a) => (
              <option key={a.id} value={a.id}>{a.name}</option>
            ))}
          </select>
        </Field>
        <Field label="Kaufpreis für Kreditrechner (optional, €)" hint="Rest wird über 2 Jahre zu 6 % gerechnet">
          <input className="field" inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="z. B. 38000" />
        </Field>
      </div>
    </Dialog>
  )
}
