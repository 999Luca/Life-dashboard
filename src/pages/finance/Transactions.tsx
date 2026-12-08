import { useEffect, useMemo, useRef, useState } from 'react'
import { useWindowVirtualizer } from '@tanstack/react-virtual'
import { ArrowDownUp, CheckSquare, HelpCircle, ListChecks, Search, Square, Tag, X } from 'lucide-react'
import { Button, Chip, GlassCard, Empty } from '@/components/ui/Glass'
import { CategoryPicker } from '@/components/widgets/CategoryPicker'
import { TransactionDialog } from './TransactionDialog'
import { useFinance } from '@/store/finance'
import { useFinanceDerived } from '@/hooks/useFinanceDerived'
import { usePeriod, useQueryParam } from '@/hooks/usePeriod'
import { buildFilter, SEARCH_HELP } from '@/lib/finance/search'
import { cx, fmtEur, fmtLongDate, fmtSigned } from '@/lib/format'
import type { Transaction } from '@/lib/finance/types'
import { Icon } from '@/components/ui/Icon'

type Sort = 'date' | 'amount' | 'merchant'

export default function Transactions() {
  const f = useFinanceDerived()!
  const update = useFinance((s) => s.update)
  const { period } = usePeriod()
  const [q, setQ] = useQueryParam('q')
  const [mode, setMode] = useQueryParam('mode')
  const [allTime, setAllTime] = useQueryParam('alle')
  const [sort, setSort] = useState<Sort>('date')
  const [help, setHelp] = useState(false)
  const [sel, setSel] = useState<Set<string>>(new Set())
  const [open, setOpen] = useState<string | null>(null)
  const [draft, setDraft] = useState(q)
  useEffect(() => {
    setDraft(q)
  }, [q])
  useEffect(() => {
    const t = setTimeout(() => draft !== q && setQ(draft), 250)
    return () => clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft])

  const { data, cats } = f
  const filtered = useMemo(() => {
    const fn = buildFilter(q, data.categories, data.accounts)
    // Suche/ist:… gilt über alle Zeiträume, sonst gewählter Zeitraum
    const useAll = allTime === '1' || /ist:|händler:|betrag/.test(q)
    const list = data.transactions.filter((t) => (useAll || (t.date >= period.from && t.date <= period.to)) && fn(t))
    if (sort === 'amount') return list.sort((a, b) => a.amount - b.amount)
    if (sort === 'merchant') return list.sort((a, b) => a.counterparty.localeCompare(b.counterparty))
    return list.sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id))
  }, [data, q, period, sort, allTime])

  type RowItem = { type: 'day'; date: string; sum: number } | { type: 'tx'; tx: Transaction }
  const rows = useMemo<RowItem[]>(() => {
    if (sort !== 'date') return filtered.map((tx) => ({ type: 'tx', tx }))
    const out: RowItem[] = []
    let cur = ''
    for (const tx of filtered) {
      if (tx.date !== cur) {
        cur = tx.date
        out.push({ type: 'day', date: cur, sum: 0 })
      }
      const h = out.findLast((r) => r.type === 'day') as { sum: number }
      if (!tx.ignored && !tx.transfer) h.sum += tx.amount
      out.push({ type: 'tx', tx })
    }
    return out
  }, [filtered, sort])

  const listRef = useRef<HTMLDivElement>(null)
  const virt = useWindowVirtualizer({
    count: rows.length,
    estimateSize: (i) => (rows[i].type === 'day' ? 40 : 64),
    overscan: 12,
    scrollMargin: listRef.current?.offsetTop ?? 0,
  })

  const setCategory = (ids: string[], categoryId: string | null) =>
    update((d) => ({ ...d, transactions: d.transactions.map((t) => (ids.includes(t.id) ? { ...t, categoryId, manualCategory: categoryId !== null, splits: undefined } : t)) }))
  const addTag = (ids: string[], tag: string) =>
    update((d) => ({ ...d, transactions: d.transactions.map((t) => (ids.includes(t.id) && !t.tags.includes(tag) ? { ...t, tags: [...t.tags, tag] } : t)) }))

  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })

  const total = filtered.filter((t) => !t.ignored && !t.transfer).reduce((s, t) => s + t.amount, 0)
  const selected = [...sel]

  if (mode === 'triage') return <Triage onExit={() => setMode('')} />

  return (
    <div className="space-y-4">
      <GlassCard hover={false} className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-60 flex-1">
            <Search size={16} className="text-muted absolute left-3 top-1/2 -translate-y-1/2" />
            <input className="field pl-9" placeholder='Suchen … z. B. händler:"Netflix" betrag>10' value={draft} onChange={(e) => setDraft(e.target.value)} />
            {draft && (
              <button onClick={() => setDraft('')} className="text-muted absolute right-3 top-1/2 -translate-y-1/2">
                <X size={14} />
              </button>
            )}
          </div>
          <Button size="sm" variant="subtle" onClick={() => setHelp(!help)}>
            <HelpCircle size={14} /> Syntax
          </Button>
          <div className="glass flex items-center rounded-full p-1 text-xs">
            <ArrowDownUp size={13} className="text-muted mx-1.5" />
            {(['date', 'amount', 'merchant'] as Sort[]).map((s) => (
              <button key={s} onClick={() => setSort(s)} className={cx('rounded-full px-2.5 py-1', sort === s ? 'bg-accent text-white' : 'text-muted')}>
                {s === 'date' ? 'Datum' : s === 'amount' ? 'Betrag' : 'Händler'}
              </button>
            ))}
          </div>
          <Button size="sm" onClick={() => setMode('triage')} disabled={!f.uncategorized}>
            <ListChecks size={14} /> Abarbeiten {f.uncategorized ? `(${f.uncategorized})` : ''}
          </Button>
        </div>
        {help && (
          <div className="grid gap-1.5 rounded-2xl bg-white/5 p-3 text-xs sm:grid-cols-2">
            {SEARCH_HELP.map((h) => (
              <button key={h.syntax} onClick={() => setDraft((d) => (d ? d + ' ' : '') + h.syntax)} className="flex gap-2 text-left hover:text-accent-glow">
                <code className="shrink-0 rounded bg-white/10 px-1.5">{h.syntax}</code>
                <span className="text-muted">{h.desc}</span>
              </button>
            ))}
          </div>
        )}
        <div className="text-muted flex flex-wrap items-center gap-3 text-xs">
          <span>
            {filtered.length} Buchungen · Summe <b className="tabular text-[var(--text)]">{fmtSigned(total)}</b>
          </span>
          <label className="flex items-center gap-1.5">
            <input type="checkbox" className="accent-blue-500" checked={allTime === '1'} onChange={(e) => setAllTime(e.target.checked ? '1' : '')} /> alle Zeiträume
          </label>
          <button className="ml-auto hover:text-[var(--text)]" onClick={() => setSel(sel.size === filtered.length ? new Set() : new Set(filtered.map((t) => t.id)))}>
            {sel.size === filtered.length && sel.size ? 'Auswahl aufheben' : 'Alle auswählen'}
          </button>
        </div>
      </GlassCard>

      {selected.length > 0 && <BulkBar count={selected.length} onCategory={(c) => { setCategory(selected, c); setSel(new Set()) }} onTag={(t) => addTag(selected, t)} onClear={() => setSel(new Set())} categories={data.categories} />}

      {!filtered.length ? (
        <GlassCard hover={false}>
          <Empty icon={<Search />} title="Keine Buchungen gefunden" text="Anderer Zeitraum oder andere Suche?" />
        </GlassCard>
      ) : (
        <div ref={listRef} className="glass relative rounded-[var(--radius-glass)]" style={{ height: virt.getTotalSize() + 8 }}>
          {virt.getVirtualItems().map((vi) => {
            const r = rows[vi.index]
            return (
              <div key={vi.key} data-index={vi.index} ref={virt.measureElement} className="absolute inset-x-0 px-2 sm:px-3" style={{ transform: `translateY(${vi.start - virt.options.scrollMargin}px)` }}>
                {r.type === 'day' ? (
                  <div className="text-muted flex items-center justify-between px-2 pb-1 pt-4 text-xs font-medium">
                    <span>{fmtLongDate(r.date)}</span>
                    <span className="tabular">{fmtSigned(r.sum)}</span>
                  </div>
                ) : (
                  <TxRow tx={r.tx} selected={sel.has(r.tx.id)} onSelect={() => toggle(r.tx.id)} onOpen={() => setOpen(r.tx.id)} onCategory={(c) => setCategory([r.tx.id], c)} categories={data.categories} catMap={cats} />
                )}
              </div>
            )
          })}
        </div>
      )}
      <TransactionDialog id={open} onClose={() => setOpen(null)} />
    </div>
  )
}

function TxRow({ tx, selected, onSelect, onOpen, onCategory, categories, catMap }: { tx: Transaction; selected: boolean; onSelect: () => void; onOpen: () => void; onCategory: (c: string | null) => void; categories: import('@/lib/finance/types').Category[]; catMap: Map<string, import('@/lib/finance/types').Category> }) {
  return (
    <div onClick={onOpen} className={cx('group flex cursor-pointer items-center gap-2 rounded-2xl px-2 py-2.5 transition hover:bg-white/5 sm:gap-3', selected && 'bg-accent/10')}>
      <button onClick={(e) => { e.stopPropagation(); onSelect() }} className="text-muted shrink-0" aria-label="Auswählen">
        {selected ? <CheckSquare size={17} className="text-accent" /> : <Square size={17} className="opacity-40 group-hover:opacity-100" />}
      </button>
      <div className={cx('min-w-0 flex-1', tx.ignored && 'line-through opacity-50')}>
        <div className="truncate text-sm font-medium">{tx.counterparty}</div>
        <div className="text-muted truncate text-xs">
          {tx.purpose || tx.bookingText}
          {tx.tags.map((t) => (
            <span key={t} className="ml-1.5 rounded bg-white/10 px-1">#{t}</span>
          ))}
        </div>
      </div>
      <div className="hidden shrink-0 sm:block" onClick={(e) => e.stopPropagation()}>
        {tx.splits?.length ? (
          <Chip>
            {tx.splits.slice(0, 3).map((s, i) => <Icon key={i} name={catMap.get(s.categoryId ?? '')?.icon ?? 'CircleDashed'} size={11} style={{ color: catMap.get(s.categoryId ?? '')?.color }} />)} aufgeteilt
          </Chip>
        ) : tx.transfer ? (
          <Chip>Umbuchung</Chip>
        ) : (
          <CategoryPicker value={tx.categoryId} categories={categories} onChange={onCategory} />
        )}
      </div>
      <div className="sm:hidden" onClick={(e) => e.stopPropagation()}>
        {!tx.transfer && !tx.splits?.length && <CategoryPicker compact value={tx.categoryId} categories={categories} onChange={onCategory} />}
      </div>
      <div className={cx('tabular w-24 shrink-0 text-right text-sm font-semibold', tx.amount > 0 && 'text-emerald-500 dark:text-emerald-400', tx.ignored && 'line-through opacity-50')}>{fmtSigned(tx.amount)}</div>
    </div>
  )
}

function BulkBar({ count, onCategory, onTag, onClear, categories }: { count: number; onCategory: (c: string | null) => void; onTag: (t: string) => void; onClear: () => void; categories: import('@/lib/finance/types').Category[] }) {
  const [tag, setTag] = useState('')
  return (
    <div className="glass-strong sticky top-20 z-20 flex flex-wrap items-center gap-2 rounded-full px-4 py-2">
      <span className="text-sm font-medium">{count} ausgewählt</span>
      <CategoryPicker value={null} categories={categories} onChange={onCategory} />
      <form onSubmit={(e) => { e.preventDefault(); if (tag) { onTag(tag); setTag('') } }} className="flex items-center gap-1">
        <Tag size={14} className="text-muted" />
        <input value={tag} onChange={(e) => setTag(e.target.value)} placeholder="Tag hinzufügen" className="w-32 bg-transparent text-sm outline-none" />
      </form>
      <button onClick={onClear} className="text-muted ml-auto text-xs">
        Abbrechen
      </button>
    </div>
  )
}

/** Abarbeiten-Modus: unkategorisierte Buchungen per Tastatur einordnen */
function Triage({ onExit }: { onExit: () => void }) {
  const f = useFinanceDerived()!
  const update = useFinance((s) => s.update)
  const queue = useMemo(() => f.txs.filter((t) => !t.categoryId && !t.splits?.length && !t.ignored && !t.transfer).sort((a, b) => b.date.localeCompare(a.date)), [f.txs])
  const [skip, setSkip] = useState<Set<string>>(new Set())
  const list = queue.filter((t) => !skip.has(t.id))
  const tx = list[0]
  const quick = f.data.categories.filter((c) => c.kind !== 'neutral').slice(0, 9)
  const assign = (cid: string) => tx && update((d) => ({ ...d, transactions: d.transactions.map((t) => (t.id === tx.id ? { ...t, categoryId: cid, manualCategory: true } : t)) }))
  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if (!tx || (e.target as HTMLElement).tagName === 'INPUT') return
      const n = Number(e.key)
      if (n >= 1 && n <= quick.length) assign(quick[n - 1].id)
      if (e.key === 'i') update((d) => ({ ...d, transactions: d.transactions.map((t) => (t.id === tx.id ? { ...t, ignored: true } : t)) }))
      if (e.key === 'u') update((d) => ({ ...d, transactions: d.transactions.map((t) => (t.id === tx.id ? { ...t, transfer: true } : t)) }))
      if (e.key === 'ArrowRight' || e.key === 's') setSkip((s) => new Set(s).add(tx.id))
      if (e.key === 'Escape') onExit()
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  })
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <div className="flex items-center justify-between">
        <Chip tone="accent">{list.length} offen</Chip>
        <Button size="sm" onClick={onExit}>
          Fertig
        </Button>
      </div>
      {!tx ? (
        <GlassCard hover={false}>
          <Empty title="Alles eingeordnet 🎉" text="Keine Buchung ohne Kategorie mehr." action={<Button onClick={onExit}>Zurück zur Liste</Button>} />
        </GlassCard>
      ) : (
        <GlassCard hover={false} key={tx.id} className="p-6">
          <div className="text-muted text-xs">{fmtLongDate(tx.date)}</div>
          <div className="font-display mt-1 text-2xl font-semibold">{tx.counterparty}</div>
          <div className="text-muted mt-1 text-sm">{tx.purpose}</div>
          <div className={cx('font-display mt-3 text-3xl font-semibold tabular', tx.amount > 0 && 'text-emerald-400')}>{fmtEur(tx.amount)}</div>
          <div className="mt-6 grid grid-cols-3 gap-2">
            {quick.map((c, i) => (
              <button key={c.id} onClick={() => assign(c.id)} className="glass flex items-center gap-2 rounded-2xl px-3 py-2.5 text-left text-xs hover:bg-white/15">
                <kbd className="text-muted rounded bg-white/10 px-1.5">{i + 1}</kbd>
                <Icon name={c.icon} size={14} style={{ color: c.color }} />
                <span className="truncate">{c.name}</span>
              </button>
            ))}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <CategoryPicker value={null} categories={f.data.categories} onChange={(c) => c && assign(c)} />
            <span className="text-muted ml-auto text-[11px]">1–9 Kategorie · i ignorieren · u Umbuchung · → überspringen · Esc fertig</span>
          </div>
        </GlassCard>
      )}
    </div>
  )
}
