import { useMemo, useState } from 'react'
import { AlertCircle, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis, Legend } from 'recharts'
import { Button, CardHeader, Chip, GlassCard } from '@/components/ui/Glass'
import { Dialog, Field } from '@/components/ui/Dialog'
import { useFinanceDerived } from '@/hooks/useFinanceDerived'
import { useFinance } from '@/store/finance'
import { accountBalance } from '@/lib/finance/analytics'
import { assetStale, assetValue, etfStates, netWorthSeries, planContributions, projectValue } from '@/lib/finance/wealth'
import { parseAmount } from '@/lib/finance/csv'
import { cx, fmtEur, fmtEur0, fmtMedDate, fmtMonthShort, fmtSigned, uid } from '@/lib/format'
import { fetchQuote } from '@/lib/quotes'
import type { Asset, AssetKind } from '@/lib/finance/types'

const KIND_COLORS: Record<string, string> = { Konten: '#3b82f6', Tagesgeld: '#22d3ee', Depot: '#a855f7', Sonstiges: '#f59e0b', Schulden: '#f87171' }

export default function Wealth() {
  const f = useFinanceDerived()!
  const update = useFinance((s) => s.update)
  const [edit, setEdit] = useState<Asset | null>(null)
  const series = useMemo(() => netWorthSeries(f.data, f.txs, f.today, 12), [f])
  const cur = series[series.length - 1]
  const kinds = Object.keys(KIND_COLORS).filter((k) => series.some((s) => s.byKind[k]))
  const chart = series.map((s) => ({ label: fmtMonthShort(s.month), ...Object.fromEntries(kinds.map((k) => [k, (s.byKind[k] ?? 0) / 100])) }))
  const changes = series.slice(1).map((s, i) => ({ month: s.month, diff: s.total - series[i].total }))
  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-[1fr_1.4fr]">
        <GlassCard hover={false}>
          <div className="text-muted text-sm">Nettovermögen</div>
          <div className="font-display text-5xl font-semibold tabular">{fmtEur0(cur?.total ?? 0)}</div>
          <Chip tone={(changes[changes.length - 1]?.diff ?? 0) >= 0 ? 'good' : 'bad'} className="mt-2">
            {fmtSigned(changes[changes.length - 1]?.diff ?? 0)} seit Monatsende
          </Chip>
          <div className="mt-6">
            <div className="mb-2 text-sm font-medium">Worin es steckt</div>
            <div className="flex h-4 overflow-hidden rounded-full">
              {kinds.map((k) => {
                const v = Math.max(0, cur?.byKind[k] ?? 0)
                const pos = kinds.reduce((s, x) => s + Math.max(0, cur?.byKind[x] ?? 0), 0)
                return <div key={k} style={{ width: `${(v / (pos || 1)) * 100}%`, background: KIND_COLORS[k] }} title={k} />
              })}
            </div>
            <div className="mt-3 space-y-1.5">
              {kinds.map((k) => (
                <div key={k} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2">
                    <span className="size-2 rounded-full" style={{ background: KIND_COLORS[k] }} />
                    {k}
                  </span>
                  <span className="tabular">{fmtEur0(cur?.byKind[k] ?? 0)}</span>
                </div>
              ))}
            </div>
          </div>
        </GlassCard>
        <GlassCard hover={false}>
          <CardHeader title="Verlauf (Monatsende)" subtitle="Veränderung pro Monat ohne neu erfasste Posten ≈ Differenz der Monatsenden" />
          <div className="h-64">
            <ResponsiveContainer>
              <BarChart data={chart} margin={{ top: 6, right: 4, left: 0, bottom: 0 }}>
                <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
                <YAxis hide />
                <Tooltip formatter={(v) => fmtEur0(Number(v) * 100)} contentStyle={{ background: 'var(--glass-strong)', border: '1px solid var(--glass-edge)', borderRadius: 12 }} />
                <Legend iconType="circle" iconSize={8} />
                {kinds.map((k, i) => (
                  <Bar key={k} dataKey={k} stackId="a" fill={KIND_COLORS[k]} radius={i === kinds.length - 1 ? [6, 6, 0, 0] : 0} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto">
            {changes.slice(-6).map((c) => (
              <div key={c.month} className="glass min-w-20 rounded-xl px-2.5 py-1.5 text-center text-xs">
                <div className="text-muted">{fmtMonthShort(c.month)}</div>
                <div className={cx('tabular font-semibold', c.diff >= 0 ? 'text-emerald-400' : 'text-rose-400')}>{fmtSigned(c.diff).replace(/,\d\d/, '')}</div>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>

      <div className="flex items-center justify-between px-1">
        <h2 className="font-display text-lg font-semibold">Konten & Posten</h2>
        <Button size="sm" variant="primary" onClick={() => setEdit({ id: uid(), name: '', kind: 'tagesgeld', values: [] })}>
          <Plus size={14} /> Posten
        </Button>
      </div>
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {f.data.accounts.map((a) => (
          <GlassCard key={a.id} className="p-4">
            <div className="text-muted text-xs">{a.bank ?? 'Konto'} · aus Import</div>
            <div className="font-medium">{a.name}</div>
            <div className="font-display mt-1 text-xl font-semibold tabular">{fmtEur(accountBalance(a, f.txs, f.today))}</div>
          </GlassCard>
        ))}
        {f.data.assets
          .filter((a) => !a.etfs?.length)
          .map((a) => {
            const stale = assetStale(a, f.today)
            const lv = [...a.values].sort((x, y) => y.date.localeCompare(x.date))[0]
            return (
              <GlassCard key={a.id} className="cursor-pointer p-4" onClick={() => setEdit(a)}>
                <div className="text-muted text-xs">
                  {a.kind} · {lv ? `Stand ${fmtMedDate(lv.date)}` : 'kein Stand'}
                  {a.planMatch ? ' + Sparraten' : ''}
                </div>
                <div className="font-medium">{a.name}</div>
                <div className={cx('font-display mt-1 text-xl font-semibold tabular', a.kind === 'kredit' && 'text-rose-400')}>{fmtEur(assetValue(a, f.txs, f.today))}</div>
                {stale && (
                  <Chip tone="warn" className="mt-2">
                    <AlertCircle size={11} /> Stand aktualisieren
                  </Chip>
                )}
              </GlassCard>
            )
          })}
      </div>

      {f.data.assets
        .filter((a) => a.etfs?.length)
        .map((a) => (
          <EtfDepot key={a.id} asset={a} onChange={(next) => update((d) => ({ ...d, assets: d.assets.map((x) => (x.id === a.id ? next : x)) }))} />
        ))}
      {edit && <AssetDialog asset={edit} onClose={() => setEdit(null)} />}
    </div>
  )
}

function EtfDepot({ asset, onChange }: { asset: Asset; onChange: (a: Asset) => void }) {
  const f = useFinanceDerived()!
  const [busy, setBusy] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  const states = etfStates(asset, f.txs, f.today)
  const contrib = planContributions(asset, f.txs, f.today)
  const invested = states.reduce((s, e) => s + e.invested, 0)
  const value = states.reduce((s, e) => s + e.value, 0)
  const monthly = (asset.etfs ?? []).reduce((s, e) => s + e.monthly, 0)
  const refresh = async (isin: string) => {
    setBusy(isin)
    setErr(null)
    try {
      const q = await fetchQuote(isin)
      onChange({ ...asset, etfs: asset.etfs!.map((e) => (e.isin === isin ? { ...e, price: { value: q.price, date: q.date }, name: e.name || q.name || e.name } : e)) })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(null)
    }
  }
  const setShares = (isin: string, shares: string) => onChange({ ...asset, etfs: asset.etfs!.map((e) => (e.isin === isin ? { ...e, shares: shares ? Number(shares.replace(',', '.')) : undefined } : e)) })
  return (
    <GlassCard hover={false}>
      <CardHeader
        title={asset.name}
        subtitle={`Sparplan ${fmtEur0(monthly)}/Monat · ausgeführt um den ${asset.planDay ?? 3}. · ${contrib.months.length} Ausführungen seit ${fmtMedDate(asset.planStart!)}`}
        right={
          <Button size="sm" onClick={() => asset.etfs!.forEach((e) => void refresh(e.isin))} disabled={!!busy}>
            <RefreshCw size={14} className={busy ? 'animate-spin' : ''} /> Kurse abrufen
          </Button>
        }
      />
      {err && <div className="mb-3 rounded-2xl bg-rose-400/10 p-3 text-xs text-rose-400">Kursabruf fehlgeschlagen: {err}</div>}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-2xl bg-white/5 p-3">
          <div className="text-muted text-xs">Eingezahlt</div>
          <div className="tabular font-semibold">{fmtEur0(invested)}</div>
        </div>
        <div className="rounded-2xl bg-white/5 p-3">
          <div className="text-muted text-xs">Wert</div>
          <div className="tabular font-semibold">{fmtEur0(value)}</div>
        </div>
        <div className="rounded-2xl bg-white/5 p-3">
          <div className="text-muted text-xs">Plus/Minus</div>
          <div className={cx('tabular font-semibold', value - invested >= 0 ? 'text-emerald-400' : 'text-rose-400')}>{fmtSigned(value - invested)}</div>
        </div>
      </div>
      <div className="mt-4 overflow-x-auto">
        <table className="w-full min-w-[560px] text-sm">
          <thead className="text-muted text-left text-xs">
            <tr>
              <th className="py-2 font-medium">ETF</th>
              <th className="py-2 font-medium">Rate</th>
              <th className="py-2 font-medium">Anteile</th>
              <th className="py-2 font-medium">Kurs</th>
              <th className="py-2 text-right font-medium">Eingezahlt</th>
              <th className="py-2 text-right font-medium">+/−</th>
            </tr>
          </thead>
          <tbody>
            {asset.etfs!.map((e) => {
              const s = states.find((x) => x.isin === e.isin)!
              return (
                <tr key={e.isin} className="border-t border-hairline">
                  <td className="py-2">
                    <div className="font-medium">{e.name}</div>
                    <div className="text-muted font-mono text-[11px]">{e.isin}</div>
                  </td>
                  <td className="tabular py-2">{fmtEur0(e.monthly)}</td>
                  <td className="py-2">
                    <input className="field w-24 py-1" inputMode="decimal" placeholder="—" defaultValue={e.shares ?? ''} onBlur={(ev) => setShares(e.isin, ev.target.value)} />
                  </td>
                  <td className="tabular py-2 text-xs">
                    {e.price ? `${e.price.value.toLocaleString('de-DE', { minimumFractionDigits: 2 })} €` : '—'}
                    {e.price && <div className="text-muted">{fmtMedDate(e.price.date)}</div>}
                  </td>
                  <td className="tabular py-2 text-right">{fmtEur0(s.invested)}</td>
                  <td className={cx('tabular py-2 text-right', s.gain >= 0 ? 'text-emerald-400' : 'text-rose-400')}>{s.hasPrice ? fmtSigned(s.gain) : <span className="text-muted text-xs">Kurs + Anteile fehlen</span>}</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
      <div className="mt-5">
        <div className="mb-2 text-sm font-medium">Prognose bei {fmtEur0(monthly)}/Monat (6 % p. a., keine Garantie)</div>
        <div className="grid grid-cols-3 gap-3">
          {[2, 5, 10].map((y) => (
            <div key={y} className="glass rounded-2xl p-3">
              <div className="text-muted text-xs">in {y} Jahren</div>
              <div className="font-display text-lg font-semibold tabular">{fmtEur0(projectValue(value, monthly, y))}</div>
              <div className="text-muted text-[11px]">eingezahlt {fmtEur0(invested + monthly * 12 * y)}</div>
            </div>
          ))}
        </div>
        <p className="text-muted mt-2 text-xs">Beim Kursabruf wird nur die ISIN gesendet – Anteile und Werte bleiben verschlüsselt bei dir.</p>
      </div>
    </GlassCard>
  )
}

function AssetDialog({ asset, onClose }: { asset: Asset; onClose: () => void }) {
  const update = useFinance((s) => s.update)
  const data = useFinance((s) => s.data)!
  const [a, setA] = useState(asset)
  const [val, setVal] = useState('')
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10))
  const exists = data.assets.some((x) => x.id === a.id)
  const save = () => {
    const v = parseAmount(val)
    const next = { ...a, name: a.name || 'Posten', values: v !== null ? [...a.values.filter((x) => x.date !== date), { date, value: Math.abs(v) }] : a.values }
    update((d) => ({ ...d, assets: exists ? d.assets.map((x) => (x.id === a.id ? next : x)) : [...d.assets, next] }))
    onClose()
  }
  return (
    <Dialog
      open
      onClose={onClose}
      title={exists ? a.name : 'Neuer Posten'}
      footer={
        <>
          {exists && (
            <Button variant="subtle" className="mr-auto text-rose-400" onClick={() => { update((d) => ({ ...d, assets: d.assets.filter((x) => x.id !== a.id) })); onClose() }}>
              <Trash2 size={14} />
            </Button>
          )}
          <Button onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" onClick={save}>Speichern</Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name">
            <input className="field" value={a.name} onChange={(e) => setA({ ...a, name: e.target.value })} />
          </Field>
          <Field label="Art">
            <select className="field" value={a.kind} onChange={(e) => setA({ ...a, kind: e.target.value as AssetKind })}>
              <option value="tagesgeld">Tagesgeld</option>
              <option value="depot">Depot</option>
              <option value="kredit">Kredit (Schuld)</option>
              <option value="sonstiges">Sonstiges</option>
            </select>
          </Field>
          <Field label="Neuer Stand (€)">
            <input className="field" inputMode="decimal" value={val} onChange={(e) => setVal(e.target.value)} placeholder="z. B. 3200" />
          </Field>
          <Field label="Datum">
            <input className="field" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
        </div>
        <Field label="Sparraten vom Girokonto zählen obendrauf (Text im Empfänger/Zweck)" hint="z. B. „Tagesgeld“ oder „ING-DiBa“">
          <input className="field" value={a.planMatch ?? ''} onChange={(e) => setA({ ...a, planMatch: e.target.value || undefined })} />
        </Field>
        {a.values.length > 0 && (
          <div>
            <div className="text-muted mb-1 text-xs font-medium">Stände</div>
            {[...a.values].sort((x, y) => y.date.localeCompare(x.date)).map((v) => (
              <div key={v.date} className="flex justify-between text-sm">
                <span className="text-muted">{fmtMedDate(v.date)}</span>
                <span className="tabular">{fmtEur(v.value)}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </Dialog>
  )
}
