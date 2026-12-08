import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Plus, Scissors, Trash2, Wand2 } from 'lucide-react'
import { Dialog, Field } from '@/components/ui/Dialog'
import { Button, Chip } from '@/components/ui/Glass'
import { CategoryPicker } from '@/components/widgets/CategoryPicker'
import { useFinance } from '@/store/finance'
import { cx, fmtEur, fmtLongDate, uid } from '@/lib/format'
import { parseAmount } from '@/lib/finance/csv'
import { prettyName } from '@/lib/finance/analytics'
import type { Split, Transaction } from '@/lib/finance/types'

export function TransactionDialog({ id, onClose }: { id: string | null; onClose: () => void }) {
  const data = useFinance((s) => s.data)!
  const update = useFinance((s) => s.update)
  const nav = useNavigate()
  const tx = data.transactions.find((t) => t.id === id)
  const [note, setNote] = useState('')
  const [tagInput, setTagInput] = useState('')
  const [splits, setSplits] = useState<{ amount: string; categoryId: string | null }[] | null>(null)
  const [showRaw, setShowRaw] = useState(false)
  useEffect(() => {
    setNote(tx?.note ?? '')
    setSplits(tx?.splits ? tx.splits.map((s) => ({ amount: (Math.abs(s.amount) / 100).toFixed(2).replace('.', ','), categoryId: s.categoryId })) : null)
    setShowRaw(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id])
  if (!tx) return <Dialog open={false} onClose={onClose} title="">{null}</Dialog>

  const patch = (p: Partial<Transaction>) => update((d) => ({ ...d, transactions: d.transactions.map((t) => (t.id === tx.id ? { ...t, ...p } : t)) }))
  const account = data.accounts.find((a) => a.id === tx.accountId)
  const sign = tx.amount < 0 ? -1 : 1
  const splitSum = splits?.reduce((s, x) => s + Math.abs(parseAmount(x.amount) ?? 0), 0) ?? 0
  const splitOk = splits ? splitSum === Math.abs(tx.amount) : true

  const saveSplits = () => {
    if (!splits) return patch({ splits: undefined })
    if (!splitOk) return
    const s: Split[] = splits.map((x) => ({ amount: sign * Math.abs(parseAmount(x.amount) ?? 0), categoryId: x.categoryId }))
    patch({ splits: s, manualCategory: true })
  }

  const createRule = () => {
    const name = prettyName(tx.counterparty)
    update((d) => ({
      ...d,
      rules: [
        { id: uid(), name, enabled: true, conditions: [{ field: 'counterparty', op: 'contains', value: name.toLowerCase() }], actions: tx.categoryId ? [{ type: 'category', value: tx.categoryId }] : [] },
        ...d.rules,
      ],
    }))
    onClose()
    nav('/finanzen/regeln')
  }

  return (
    <Dialog
      open={!!id}
      onClose={() => {
        if (note !== (tx.note ?? '')) patch({ note: note || undefined })
        onClose()
      }}
      title={tx.counterparty}
      wide
    >
      <div className="space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className={cx('font-display text-3xl font-semibold tabular', tx.amount > 0 && 'text-emerald-400', tx.ignored && 'line-through opacity-50')}>{fmtEur(tx.amount)}</div>
            <div className="text-muted text-sm">
              {fmtLongDate(tx.date)} · {account?.name}
            </div>
          </div>
          <div className="flex gap-1.5">
            {tx.ignored && <Chip tone="warn">ignoriert</Chip>}
            {tx.transfer && <Chip tone="accent">Umbuchung</Chip>}
          </div>
        </div>
        <div className="text-muted rounded-2xl bg-white/5 p-3 text-sm">{tx.purpose || '—'}</div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Kategorie">
            <CategoryPicker value={tx.categoryId} categories={data.categories} onChange={(c) => patch({ categoryId: c, manualCategory: c !== null, splits: undefined })} />
          </Field>
          <Field label="Tags">
            <div className="flex flex-wrap items-center gap-1.5">
              {tx.tags.map((t) => (
                <button key={t} onClick={() => patch({ tags: tx.tags.filter((x) => x !== t) })} className="rounded-full bg-white/10 px-2 py-0.5 text-xs hover:bg-rose-400/20">
                  #{t} ×
                </button>
              ))}
              <form onSubmit={(e) => { e.preventDefault(); if (tagInput && !tx.tags.includes(tagInput)) patch({ tags: [...tx.tags, tagInput] }); setTagInput('') }}>
                <input className="w-28 bg-transparent text-xs outline-none" placeholder="+ Tag" value={tagInput} onChange={(e) => setTagInput(e.target.value)} />
              </form>
            </div>
          </Field>
        </div>
        <Field label="Notiz">
          <textarea className="field min-h-16" value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => patch({ note: note || undefined })} />
        </Field>

        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-blue-500" checked={!!tx.ignored} onChange={(e) => patch({ ignored: e.target.checked })} /> Ignorieren (zählt nirgends)
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="accent-blue-500" checked={!!tx.transfer} onChange={(e) => patch({ transfer: e.target.checked, categoryId: e.target.checked ? 'umbuchung' : null, manualCategory: true })} /> Umbuchung zwischen eigenen Konten
          </label>
        </div>

        {/* Aufteilen */}
        <div className="rounded-2xl border border-hairline p-3">
          <div className="flex items-center justify-between">
            <span className="flex items-center gap-2 text-sm font-medium">
              <Scissors size={14} /> Aufteilen
            </span>
            {!splits ? (
              <Button size="sm" onClick={() => setSplits([{ amount: (Math.abs(tx.amount) / 100).toFixed(2).replace('.', ','), categoryId: tx.categoryId }, { amount: '0,00', categoryId: null }])}>
                In Teile aufteilen
              </Button>
            ) : (
              <Button size="sm" variant="subtle" onClick={() => { setSplits(null); patch({ splits: undefined }) }}>
                Aufteilung entfernen
              </Button>
            )}
          </div>
          {splits && (
            <div className="mt-3 space-y-2">
              {splits.map((s, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input className="field w-28 py-1.5" inputMode="decimal" value={s.amount} onChange={(e) => setSplits(splits.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)))} />
                  <CategoryPicker value={s.categoryId} categories={data.categories} onChange={(c) => setSplits(splits.map((x, j) => (j === i ? { ...x, categoryId: c } : x)))} />
                  <button className="text-muted ml-auto" onClick={() => setSplits(splits.filter((_, j) => j !== i))}>
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              <div className="flex items-center justify-between">
                <Button size="sm" variant="subtle" onClick={() => setSplits([...splits, { amount: '0,00', categoryId: null }])}>
                  <Plus size={14} /> Teil
                </Button>
                <span className={cx('text-xs', splitOk ? 'text-emerald-400' : 'text-rose-400')}>
                  {fmtEur(splitSum)} von {fmtEur(Math.abs(tx.amount))} {splitOk ? '✓' : `(Differenz ${fmtEur(Math.abs(tx.amount) - splitSum)})`}
                </span>
              </div>
              <Button size="sm" variant="primary" disabled={!splitOk} onClick={saveSplits}>
                Aufteilung speichern
              </Button>
            </div>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <Button size="sm" onClick={createRule}>
            <Wand2 size={14} /> Regel daraus erstellen
          </Button>
          <Button size="sm" variant="subtle" onClick={() => setShowRaw(!showRaw)}>
            Rohdaten der Bank {showRaw ? 'ausblenden' : 'anzeigen'}
          </Button>
        </div>
        {showRaw && (
          <div className="overflow-x-auto rounded-2xl bg-black/20 p-3 font-mono text-[11px]">
            {tx.raw ? (
              Object.entries(tx.raw).map(([k, v]) => (
                <div key={k} className="flex gap-3">
                  <span className="text-muted w-48 shrink-0">{k}</span>
                  <span>{v}</span>
                </div>
              ))
            ) : (
              <span className="text-muted">Keine Rohdaten (Beispieldaten)</span>
            )}
          </div>
        )}
      </div>
    </Dialog>
  )
}
