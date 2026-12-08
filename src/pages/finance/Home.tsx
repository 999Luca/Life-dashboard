import { useMemo, useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { DndContext, closestCenter, PointerSensor, KeyboardSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, rectSortingStrategy, useSortable, sortableKeyboardCoordinates } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { AlertTriangle, CalendarPlus, CheckCircle2, CreditCard, Eye, EyeOff, GripVertical, LayoutDashboard, RotateCcw, Sparkles, Tags, TrendingUp, Plus } from 'lucide-react'
import { Bar, Button, CardHeader, Chip, GlassCard, SourceBadge } from '@/components/ui/Glass'
import { Dialog, Field } from '@/components/ui/Dialog'
import { Icon } from '@/components/ui/Icon'
import { CycleBar, KIND_COLOR } from '@/components/charts/CycleBar'
import { ForecastChart } from '@/components/charts/Forecast'
import { Ring } from '@/components/charts/Mini'
import { useFinanceDerived, type FinanceDerived } from '@/hooks/useFinanceDerived'
import { useFinance } from '@/store/finance'
import { budgetStates, categoryTotals, goalProgress, type Occurrence } from '@/lib/finance/analytics'
import { netWorthSeries } from '@/lib/finance/wealth'
import { addDays, cx, fmtDataAge, fmtDayMonth, fmtEur, fmtEur0, fmtPct, fmtSigned, todayISO, uid, daysBetween } from '@/lib/format'
import { parseAmount } from '@/lib/finance/csv'

const TILES = ['demnaechst', 'kurve', 'kategorien', 'auffaelligkeiten', 'letzte', 'budgets'] as const
type TileId = (typeof TILES)[number]
const TILE_LABEL: Record<TileId, string> = {
  demnaechst: 'Demnächst',
  kurve: 'Kontostand-Kurve',
  kategorien: 'Wofür das Geld ging',
  auffaelligkeiten: 'Auffälligkeiten',
  letzte: 'Letzte Buchungen',
  budgets: 'Budgets',
}

export default function FinanceHome() {
  const f = useFinanceDerived()
  const update = useFinance((s) => s.update)
  const [customize, setCustomize] = useState(false)
  const [dlg, setDlg] = useState<'card' | 'planned' | null>(null)
  if (!f) return null
  const { data } = f
  if (!data.transactions.length) return <EmptyFinance />

  const order = ((data.settings.tileOrder as TileId[] | undefined) ?? [...TILES]).filter((t) => TILES.includes(t))
  for (const t of TILES) if (!order.includes(t)) order.push(t)
  const hidden = new Set(data.settings.hiddenTiles ?? [])
  const setOrder = (o: TileId[]) => update((d) => ({ ...d, settings: { ...d.settings, tileOrder: o } }))
  const toggleHidden = (id: TileId) =>
    update((d) => {
      const h = new Set(d.settings.hiddenTiles ?? [])
      if (h.has(id)) h.delete(id)
      else h.add(id)
      return { ...d, settings: { ...d.settings, hiddenTiles: [...h] } }
    })

  return (
    <div className="space-y-5">
      {f.warnings.map((w) => (
        <GlassCard key={w.contract.key} hover={false} className="flex items-center gap-3 border-amber-400/40 bg-amber-400/10 p-4">
          <AlertTriangle className="shrink-0 text-amber-400" size={20} />
          <div className="flex-1 text-sm">
            <b>{w.contract.name}</b>: {w.days >= 0 ? `noch ${w.days} Tage bis zur Kündigungsfrist (${fmtDayMonth(w.deadline)})` : `Kündigungsfrist am ${fmtDayMonth(w.deadline)} verpasst`}
            {w.contract.override?.endDate && <span className="text-muted"> · Laufzeitende {fmtDayMonth(w.contract.override.endDate)}</span>}
          </div>
          <Link to="/finanzen/vertraege" className="text-xs font-medium text-accent-glow">
            Ansehen
          </Link>
        </GlassCard>
      ))}

      <div className="grid gap-5 xl:grid-cols-[1.4fr_1fr]">
        <Hero f={f} onCard={() => setDlg('card')} onPlanned={() => setDlg('planned')} />
        <div className="grid content-start gap-4 sm:grid-cols-3 xl:grid-cols-1">
          <NetWorthWidget f={f} />
          <GoalWidget f={f} />
          <SortWidget count={f.uncategorized} />
        </div>
      </div>

      <div className="flex items-center justify-between px-1">
        <h2 className="font-display text-lg font-semibold">Deine Kacheln</h2>
        <div className="flex gap-2">
          {customize && (
            <Button size="sm" onClick={() => update((d) => ({ ...d, settings: { ...d.settings, tileOrder: undefined, hiddenTiles: [] } }))}>
              <RotateCcw size={14} /> Layout zurücksetzen
            </Button>
          )}
          <Button size="sm" variant={customize ? 'primary' : 'ghost'} onClick={() => setCustomize(!customize)}>
            <LayoutDashboard size={14} /> {customize ? 'Fertig' : 'Startseite anpassen'}
          </Button>
        </div>
      </div>
      <TileGrid order={order} setOrder={setOrder} hidden={hidden} customize={customize} toggleHidden={toggleHidden} f={f} />

      <CreditCardDialog open={dlg === 'card'} onClose={() => setDlg(null)} until={f.free.until} />
      <PlannedDialog open={dlg === 'planned'} onClose={() => setDlg(null)} />
    </div>
  )
}

function EmptyFinance() {
  const loadDemo = useFinance((s) => s.loadDemo)
  const nav = useNavigate()
  return (
    <GlassCard hover={false} className="mx-auto max-w-xl p-8 text-center">
      <div className="mx-auto mb-3 grid size-14 place-items-center rounded-2xl bg-accent/20 text-accent-glow">
        <Sparkles />
      </div>
      <h2 className="font-display text-xl font-semibold">Noch keine Kontodaten</h2>
      <p className="text-muted mx-auto mt-1 max-w-sm text-sm">
        Exportiere in der VR-Banking-App unter Umsätze → Teilen/Export eine CSV und zieh sie einfach irgendwo auf diese Seite.
      </p>
      <div className="mt-5 flex justify-center gap-2">
        <Button variant="primary" onClick={() => nav('/finanzen/import')}>
          CSV importieren
        </Button>
        <Button onClick={loadDemo}>Beispieldaten laden</Button>
      </div>
    </GlassCard>
  )
}

function Hero({ f, onCard, onPlanned }: { f: FinanceDerived; onCard: () => void; onPlanned: () => void }) {
  const { free, pace, today } = f
  const neg = free.free < 0
  const stale = f.lastDate ? daysBetween(f.lastDate, today) > 3 : false
  const paceTone = pace.status === 'ok' ? 'good' : pace.status === 'more' ? 'warn' : 'bad'
  return (
    <GlassCard hover={false} className="relative overflow-hidden p-6">
      <div className="pointer-events-none absolute -right-24 -top-24 size-72 rounded-full bg-blue-500/25 blur-3xl" />
      <div className="relative">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="text-muted text-sm">{free.payday.detected ? `Frei bis zum Lohn am ${fmtDayMonth(free.until)}` : 'Frei bis Monatsende'}</div>
            <div className={cx('font-display mt-1 text-5xl font-semibold tracking-tight tabular sm:text-6xl', neg && 'text-rose-400')}>{fmtEur0(free.free)}</div>
            <div className="mt-2 text-sm">
              {neg ? (
                <span className="text-rose-400">
                  Es fehlen {fmtEur0(-free.free)} bis {fmtDayMonth(free.until)}
                </span>
              ) : (
                <>
                  <b className="tabular">{fmtEur(free.perDay)}</b> <span className="text-muted">pro Tag · noch {free.daysLeft} Tage</span>
                </>
              )}
            </div>
          </div>
          <div className="flex flex-col items-end gap-1.5">
            <SourceBadge source="Kontoauszug" at={f.lastDate ? fmtDataAge(f.lastDate, today) : undefined} />
            {stale && <Chip tone="warn">Daten älter als 3 Tage – neue CSV?</Chip>}
          </div>
        </div>

        <div className="mt-6">
          <CycleBar start={free.cycleStart} end={free.until} today={today} items={free.upcoming} />
        </div>

        {/* Tempo */}
        <div className="mt-6 grid gap-4 rounded-3xl bg-white/5 p-4 sm:grid-cols-[auto_1fr]">
          <div>
            <Chip tone={paceTone} className="text-xs">
              {pace.label}
            </Chip>
            <div className="text-muted mt-2 text-xs">Alltag seit Lohn</div>
            <div className="font-display text-xl font-semibold tabular">{fmtEur0(pace.spent)}</div>
            <div className="text-muted text-xs">
              Ø {fmtEur0(pace.perDay)}/Tag · üblich {fmtEur0(pace.usualPerDay)}
            </div>
          </div>
          <div className="space-y-3 self-center">
            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-muted">Spielraum verbraucht</span>
                <span className="tabular font-medium">{fmtPct(pace.pctUsed)}</span>
              </div>
              <Bar value={pace.pctUsed} color={paceTone === 'bad' ? '#f87171' : paceTone === 'warn' ? '#fbbf24' : '#3b82f6'} marker={pace.pctTime} />
            </div>
            <div>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-muted">Zeit vergangen</span>
                <span className="tabular font-medium">{fmtPct(pace.pctTime)}</span>
              </div>
              <Bar value={pace.pctTime} color="var(--text-muted)" />
            </div>
          </div>
        </div>

        {/* Legende */}
        <div className="mt-5">
          <div className="mb-2 text-sm font-medium">Was bis zum Lohn noch abgeht</div>
          <div className="space-y-1.5 text-sm">
            <Row label="Kontostand" value={fmtEur(free.balance)} bold />
            {free.upcoming.map((o, i) => (
              <Row key={i} dot={KIND_COLOR[o.kind]} label={`${o.name} · ${fmtDayMonth(o.date)}`} value={`− ${fmtEur(o.amount)}`} />
            ))}
            {!free.upcoming.length && <div className="text-muted text-xs">Keine erwarteten Abbuchungen mehr bis zum Lohn.</div>}
            <div className="border-t border-hairline pt-1.5">
              <Row label="Frei" value={fmtEur(free.free)} bold />
            </div>
          </div>
        </div>
        <div className="mt-5 flex flex-wrap gap-2">
          <Button size="sm" onClick={onCard}>
            <CreditCard size={14} /> Kreditkarte eintragen
          </Button>
          <Button size="sm" onClick={onPlanned}>
            <CalendarPlus size={14} /> Geplante Ausgabe
          </Button>
        </div>
      </div>
    </GlassCard>
  )
}

function Row({ label, value, bold, dot }: { label: string; value: string; bold?: boolean; dot?: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={cx('flex min-w-0 items-center gap-2', !bold && 'text-muted')}>
        {dot && <span className="size-2 shrink-0 rounded-full" style={{ background: dot }} />}
        <span className="truncate">{label}</span>
      </span>
      <span className={cx('tabular shrink-0', bold && 'font-semibold')}>{value}</span>
    </div>
  )
}

function NetWorthWidget({ f }: { f: FinanceDerived }) {
  const series = useMemo(() => netWorthSeries(f.data, f.txs, f.today, 2), [f])
  const cur = series[1]?.total ?? 0
  const prev = series[0]?.total ?? 0
  const diff = cur - prev
  return (
    <GlassCard delay={0.05} className="p-4">
      <Link to="/finanzen/vermoegen" className="block">
        <div className="text-muted flex items-center gap-1.5 text-xs">
          <TrendingUp size={13} /> Nettovermögen
        </div>
        <div className="font-display mt-1 text-2xl font-semibold tabular">{fmtEur0(cur)}</div>
        <Chip tone={diff >= 0 ? 'good' : 'bad'} className="mt-1">
          {fmtSigned(diff).replace(/,\d\d/, '')} seit Monatsende
        </Chip>
      </Link>
    </GlassCard>
  )
}

function GoalWidget({ f }: { f: FinanceDerived }) {
  const g = f.data.goals[0]
  if (!g)
    return (
      <GlassCard delay={0.1} className="p-4">
        <Link to="/finanzen/sparziele" className="text-muted flex h-full items-center gap-2 text-sm">
          <Plus size={16} /> Sparziel anlegen
        </Link>
      </GlassCard>
    )
  const p = goalProgress(g, f.txs, f.today)
  return (
    <GlassCard delay={0.1} className="p-4">
      <Link to="/finanzen/sparziele" className="flex items-center gap-3">
        <Ring value={p.pct} size={52} stroke={6} color={g.color}>
          {Math.round(p.pct * 100)}%
        </Ring>
        <div className="min-w-0">
          <div className="text-muted truncate text-xs">{g.name}</div>
          <div className="font-display text-lg font-semibold tabular">{fmtEur0(p.saved)}</div>
          <div className="text-muted text-[11px]">von {fmtEur0(g.target)}</div>
        </div>
      </Link>
    </GlassCard>
  )
}

function SortWidget({ count }: { count: number }) {
  return (
    <GlassCard delay={0.15} className="p-4">
      <Link to="/finanzen/buchungen?q=ist:unkategorisiert&mode=triage" className="flex items-center gap-3">
        <div className={cx('grid size-12 place-items-center rounded-2xl', count ? 'bg-amber-400/20 text-amber-400' : 'bg-emerald-400/20 text-emerald-400')}>
          {count ? <Tags size={20} /> : <CheckCircle2 size={20} />}
        </div>
        <div>
          <div className="text-muted text-xs">Einordnen</div>
          <div className="font-display text-lg font-semibold">{count ? `${count} ohne Kategorie` : 'Alles eingeordnet'}</div>
          {count > 0 && <div className="text-[11px] text-accent-glow">Jetzt abarbeiten →</div>}
        </div>
      </Link>
    </GlassCard>
  )
}

// ---------- Kacheln ----------

function TileGrid({ order, setOrder, hidden, customize, toggleHidden, f }: { order: TileId[]; setOrder: (o: TileId[]) => void; hidden: Set<string>; customize: boolean; toggleHidden: (id: TileId) => void; f: FinanceDerived }) {
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 6 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }))
  const onEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return
    setOrder(arrayMove(order, order.indexOf(e.active.id as TileId), order.indexOf(e.over.id as TileId)))
  }
  const visible = customize ? order : order.filter((t) => !hidden.has(t))
  return (
    <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onEnd}>
      <SortableContext items={visible} strategy={rectSortingStrategy}>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((id) => (
            <SortableTile key={id} id={id} customize={customize} hidden={hidden.has(id)} onToggle={() => toggleHidden(id)}>
              <TileContent id={id} f={f} />
            </SortableTile>
          ))}
        </div>
      </SortableContext>
    </DndContext>
  )
}

function SortableTile({ id, children, customize, hidden, onToggle }: { id: TileId; children: React.ReactNode; customize: boolean; hidden: boolean; onToggle: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: !customize })
  const wide = id === 'kurve'
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, zIndex: isDragging ? 20 : undefined }} className={cx(wide && 'md:col-span-2', hidden && 'opacity-40')}>
      <GlassCard hover={!customize} className={cx('h-full', customize && 'ring-1 ring-accent/40')}>
        {customize && (
          <div className="mb-3 flex items-center justify-between">
            <button {...attributes} {...listeners} className="text-muted flex cursor-grab items-center gap-1 text-xs active:cursor-grabbing">
              <GripVertical size={14} /> {TILE_LABEL[id]}
            </button>
            <button onClick={onToggle} className="text-muted grid size-7 place-items-center rounded-full hover:bg-white/10" title={hidden ? 'Einblenden' : 'Ausblenden'}>
              {hidden ? <EyeOff size={14} /> : <Eye size={14} />}
            </button>
          </div>
        )}
        {children}
      </GlassCard>
    </div>
  )
}

function TileContent({ id, f }: { id: TileId; f: FinanceDerived }) {
  switch (id) {
    case 'demnaechst':
      return <Upcoming f={f} />
    case 'kurve':
      return <Curve f={f} />
    case 'kategorien':
      return <WhereMoneyWent f={f} />
    case 'auffaelligkeiten':
      return <Anomalies f={f} />
    case 'letzte':
      return <Recent f={f} />
    case 'budgets':
      return <BudgetsTile f={f} />
  }
}

function Upcoming({ f }: { f: FinanceDerived }) {
  const items: Occurrence[] = [...f.free.upcoming]
  if (f.free.payday.detected) items.push({ date: f.free.until, name: 'Lohn (erwartet)', amount: f.free.payday.amount ?? 0, kind: 'payday' })
  const done = [
    ...f.data.planned.filter((p) => p.doneBy).map((p) => ({ name: p.name, date: p.doneAt!, amount: p.amount })),
    ...f.data.creditCards.filter((c) => c.doneBy).map((c) => ({ name: 'Kreditkarte', date: c.doneAt!, amount: c.amount })),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, 3)
  return (
    <>
      <CardHeader title="Demnächst" subtitle="Verträge, geplante Ausgaben, Lohn" />
      <div className="space-y-2">
        {items.slice(0, 7).map((o, i) => (
          <div key={i} className="flex items-center gap-3 text-sm">
            <div className="tabular w-11 text-xs text-muted">{fmtDayMonth(o.date)}</div>
            <span className="size-2 rounded-full" style={{ background: KIND_COLOR[o.kind] }} />
            <span className="flex-1 truncate">{o.name}</span>
            <span className={cx('tabular font-medium', o.kind === 'payday' && 'text-emerald-400')}>
              {o.kind === 'payday' ? '+' : '−'}
              {fmtEur0(o.amount)}
            </span>
          </div>
        ))}
      </div>
      {done.length > 0 && (
        <div className="mt-4 border-t border-hairline pt-3">
          <div className="text-muted mb-1.5 text-[11px] font-medium uppercase tracking-wide">Kürzlich erledigt</div>
          {done.map((d, i) => (
            <div key={i} className="text-muted flex items-center gap-2 text-xs">
              <CheckCircle2 size={12} className="text-emerald-400" /> {d.name} · {fmtDayMonth(d.date)} <span className="tabular ml-auto">{fmtEur0(d.amount)}</span>
            </div>
          ))}
        </div>
      )}
    </>
  )
}

function Curve({ f }: { f: FinanceDerived }) {
  const last = f.forecast[f.forecast.length - 1]
  const v = last?.forecast ?? last?.actual ?? 0
  return (
    <>
      <CardHeader title={`Am ${fmtDayMonth(last?.date ?? f.today)} voraussichtlich ${fmtEur0(v)}`} subtitle="Kontostand seit Lohn · gestrichelt = Prognose bis zum Tag vor dem Lohn" />
      <ForecastChart points={f.forecast} />
    </>
  )
}

function WhereMoneyWent({ f }: { f: FinanceDerived }) {
  const from = f.free.cycleStart
  const totals = categoryTotals(f.txs, f.cats, addDays(from, 1), f.today)
  const sum = totals.reduce((s, t) => s + t.amount, 0)
  const fixed = totals.filter((t) => t.categoryId && f.cats.get(t.categoryId)?.fixed).reduce((s, t) => s + t.amount, 0)
  const max = totals[0]?.amount ?? 1
  return (
    <>
      <CardHeader title="Wofür das Geld ging" subtitle={`seit Lohn am ${fmtDayMonth(from)} · ${fmtEur0(sum)}`} />
      <div className="mb-4 flex h-2 overflow-hidden rounded-full">
        <div className="bg-blue-500" style={{ width: `${(1 - fixed / (sum || 1)) * 100}%` }} />
        <div className="bg-slate-400/50" style={{ width: `${(fixed / (sum || 1)) * 100}%` }} />
      </div>
      <div className="text-muted -mt-2 mb-3 flex justify-between text-[11px]">
        <span>Alltag {fmtEur0(sum - fixed)}</span>
        <span>Feste Abbuchungen {fmtEur0(fixed)}</span>
      </div>
      <div className="space-y-2.5">
        {totals.slice(0, 6).map((t) => {
          const c = t.categoryId ? f.cats.get(t.categoryId) : undefined
          return (
            <Link key={t.categoryId ?? 'none'} to={`/finanzen/buchungen?q=${encodeURIComponent(c ? `kategorie:"${c.name}"` : 'ist:unkategorisiert')}`} className="block">
              <div className="mb-1 flex items-center gap-2 text-sm">
                <Icon name={c?.icon ?? 'CircleDashed'} size={14} style={{ color: c?.color }} />
                <span className="flex-1 truncate">{c?.name ?? 'Ohne Kategorie'}</span>
                <span className="tabular font-medium">{fmtEur0(t.amount)}</span>
              </div>
              <Bar value={t.amount} max={max} color={c?.color ?? '#94a3b8'} />
            </Link>
          )
        })}
      </div>
    </>
  )
}

function Anomalies({ f }: { f: FinanceDerived }) {
  const icon = { high: '⚡', new: '✨', price: '📈', double: '⧉' }
  return (
    <>
      <CardHeader title="Auffälligkeiten" subtitle="letzte 5 Wochen" />
      {!f.anomalies.length ? (
        <div className="text-muted py-4 text-sm">Nichts Auffälliges – sauber.</div>
      ) : (
        <div className="space-y-2">
          {f.anomalies.slice(0, 5).map((a, i) => (
            <Link key={i} to={`/finanzen/buchungen?q=${encodeURIComponent(a.query)}`} className="flex items-start gap-3 rounded-2xl p-2 hover:bg-white/5">
              <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-white/10 text-sm">{icon[a.kind]}</span>
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium">{a.title}</div>
                <div className="text-muted text-xs">
                  {a.detail} · {fmtDayMonth(a.date)}
                </div>
              </div>
            </Link>
          ))}
        </div>
      )}
    </>
  )
}

function Recent({ f }: { f: FinanceDerived }) {
  const list = [...f.txs].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 6)
  return (
    <>
      <CardHeader title="Letzte Buchungen" right={<Link to="/finanzen/buchungen" className="text-xs text-accent-glow">Alle</Link>} />
      <div className="space-y-2">
        {list.map((t) => {
          const c = t.categoryId ? f.cats.get(t.categoryId) : undefined
          return (
            <div key={t.id} className={cx('flex items-center gap-3 text-sm', t.ignored && 'line-through opacity-50')}>
              <span className="grid size-8 shrink-0 place-items-center rounded-xl" style={{ background: `${c?.color ?? '#94a3b8'}22`, color: c?.color ?? '#94a3b8' }}>
                <Icon name={c?.icon ?? 'CircleDashed'} size={14} />
              </span>
              <div className="min-w-0 flex-1">
                <div className="truncate">{t.counterparty}</div>
                <div className="text-muted text-xs">{fmtDayMonth(t.date)} · {c?.name ?? 'ohne Kategorie'}</div>
              </div>
              <span className={cx('tabular font-medium', t.amount > 0 && 'text-emerald-400')}>{fmtSigned(t.amount)}</span>
            </div>
          )
        })}
      </div>
    </>
  )
}

function BudgetsTile({ f }: { f: FinanceDerived }) {
  const states = budgetStates(f.data, f.txs, f.today.slice(0, 7), f.today).slice(0, 4)
  return (
    <>
      <CardHeader title="Budgets" subtitle="die 4 kritischsten" right={<Link to="/finanzen/budgets" className="text-xs text-accent-glow">Alle</Link>} />
      {!states.length ? (
        <div className="text-muted text-sm">
          Noch keine Budgets. <Link className="text-accent-glow" to="/finanzen/budgets">Anlegen</Link>
        </div>
      ) : (
        <div className="space-y-3">
          {states.map((b) => {
            const c = f.cats.get(b.categoryId)
            return (
              <div key={b.categoryId}>
                <div className="mb-1 flex justify-between text-sm">
                  <span>{c?.name}</span>
                  <span className={cx('text-xs', b.status === 'over' ? 'text-rose-400' : b.status === 'fast' ? 'text-amber-400' : 'text-muted')}>{b.sentence}</span>
                </div>
                <Bar value={b.spent} max={b.budget} marker={b.expectedPct} color={b.status === 'over' ? '#f87171' : b.status === 'fast' ? '#fbbf24' : c?.color} />
              </div>
            )
          })}
        </div>
      )}
    </>
  )
}

// ---------- Dialoge ----------

function CreditCardDialog({ open, onClose, until }: { open: boolean; onClose: () => void; until: string }) {
  const update = useFinance((s) => s.update)
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(() => addDays(todayISO(), 10))
  const save = () => {
    const c = parseAmount(amount)
    if (!c) return
    update((d) => ({ ...d, creditCards: [...d.creditCards.filter((x) => x.doneBy), { id: uid(), amount: Math.abs(c), dueDate: date }] }))
    onClose()
    setAmount('')
  }
  return (
    <Dialog open={open} onClose={onClose} title="Kreditkarte eintragen" footer={<><Button onClick={onClose}>Abbrechen</Button><Button variant="primary" onClick={save}>Speichern</Button></>}>
      <div className="space-y-3">
        <Field label="Offener Betrag bis zur nächsten Abrechnung">
          <input className="field" inputMode="decimal" placeholder="z. B. 184,90" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
        </Field>
        <Field label="Abbuchung am" hint={`Wird automatisch erledigt, sobald die Kreditkarten-Abbuchung im Kontoauszug auftaucht. Nächster Lohn: ${fmtDayMonth(until)}`}>
          <input className="field" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
      </div>
    </Dialog>
  )
}

function PlannedDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const update = useFinance((s) => s.update)
  const [name, setName] = useState('')
  const [amount, setAmount] = useState('')
  const [date, setDate] = useState(() => addDays(todayISO(), 7))
  const save = () => {
    const c = parseAmount(amount)
    if (!c || !name) return
    update((d) => ({ ...d, planned: [...d.planned, { id: uid(), name, amount: Math.abs(c), date }] }))
    onClose()
    setName('')
    setAmount('')
  }
  return (
    <Dialog open={open} onClose={onClose} title="Geplante Ausgabe" footer={<><Button onClick={onClose}>Abbrechen</Button><Button variant="primary" onClick={save}>Speichern</Button></>}>
      <div className="space-y-3">
        <Field label="Wofür?">
          <input className="field" placeholder="z. B. Reifenwechsel" value={name} onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Betrag">
            <input className="field" inputMode="decimal" placeholder="80" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </Field>
          <Field label="Ungefähr am">
            <input className="field" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <p className="text-muted text-xs">Wird automatisch erledigt, sobald eine passende Abbuchung kommt (±10 Tage, ähnlicher Betrag).</p>
      </div>
    </Dialog>
  )
}

