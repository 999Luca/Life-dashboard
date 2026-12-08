import { useMemo, useRef, useState } from 'react'
import { CheckCircle2, FileSpreadsheet, Upload, X } from 'lucide-react'
import { Button, CardHeader, Chip, GlassCard } from '@/components/ui/Glass'
import { Field } from '@/components/ui/Dialog'
import { readCsvFile, useImportQueue, type PendingFile } from '@/store/importQueue'
import { useFinance } from '@/store/finance'
import { FIELD_LABELS, parseCsvText, rowsToTransactions, parseAmount, type ColumnMapping, type MappedField } from '@/lib/finance/csv'
import { normIban } from '@/lib/finance/rules'
import { cx, fmtEur, fmtMedDate, uid } from '@/lib/format'
import type { AccountKind, Transaction } from '@/lib/finance/types'

export default function Import() {
  const { files, add, remove } = useImportQueue()
  const input = useRef<HTMLInputElement>(null)
  const data = useFinance((s) => s.data)!
  const [err, setErr] = useState<string | null>(null)
  const pick = async (list: FileList | null) => {
    if (!list?.length) return
    setErr(null)
    const ok: PendingFile[] = []
    const errors: string[] = []
    for (const f of [...list]) {
      try {
        ok.push({ id: uid(), name: f.name, text: await readCsvFile(f) })
      } catch (e) {
        errors.push((e as Error).message)
      }
    }
    if (ok.length) add(ok)
    if (errors.length) setErr(errors.join(' '))
    if (input.current) input.current.value = ''
  }
  return (
    <div className="space-y-5">
      <GlassCard
        hover={false}
        className="flex cursor-pointer flex-col items-center gap-3 border-2 border-dashed border-blue-400/40 py-10 text-center"
        onClick={() => input.current?.click()}
      >
        <div className="grid size-14 place-items-center rounded-2xl bg-accent/20 text-accent-glow">
          <Upload />
        </div>
        <div className="font-display text-lg font-semibold">CSV hierher ziehen oder auswählen</div>
        <div className="text-muted max-w-md text-sm">
          VR-Banking-App: Umsätze → Export als CSV. ING: Umsätze → Export. Mehrere Dateien auf einmal sind ok – Duplikate erkenne ich automatisch. Keine Bankanbindung, keine Drittanbieter.
        </div>
        <input ref={input} type="file" multiple hidden onChange={(e) => void pick(e.target.files)} />
      </GlassCard>
      {err && <div className="rounded-2xl bg-rose-500/10 p-3 text-sm text-rose-700 dark:text-rose-200">{err}</div>}
      {files.map((f) => (
        <FileImport key={f.id} file={f} onDone={() => remove(f.id)} />
      ))}
      {!files.length && data.imports.length > 0 && (
        <GlassCard hover={false}>
          <CardHeader title="Bisherige Importe" subtitle="Rückgängig machen unter Finanzen → Einstellungen" />
          <div className="space-y-1.5 text-sm">
            {data.imports.slice(-5).reverse().map((i) => (
              <div key={i.id} className="flex justify-between gap-3">
                <span className="truncate">{i.fileName}</span>
                <span className="text-muted shrink-0 text-xs">
                  {fmtMedDate(i.from)} – {fmtMedDate(i.to)} · {i.added} neu
                </span>
              </div>
            ))}
          </div>
        </GlassCard>
      )}
    </div>
  )
}

function FileImport({ file, onDone }: { file: PendingFile; onDone: () => void }) {
  const data = useFinance((s) => s.data)!
  const update = useFinance((s) => s.update)
  const parsed = useMemo(() => parseCsvText(file.text, data.settings.formats as { headers: string[]; mapping: ColumnMapping }[]), [file.text, data.settings.formats])
  const [mapping, setMapping] = useState<ColumnMapping>(parsed.mapping)
  const [showMap, setShowMap] = useState(!parsed.complete)
  const matchAcc = data.accounts.find((a) => parsed.ownIban && normIban(a.iban) === normIban(parsed.ownIban))
  const [accountId, setAccountId] = useState<string>(matchAcc?.id ?? (data.accounts.length === 1 && !parsed.ownIban ? data.accounts[0].id : 'new'))
  const [newName, setNewName] = useState(parsed.format === 'ING' ? 'ING Girokonto' : 'Girokonto')
  const [newKind, setNewKind] = useState<AccountKind>('giro')
  const [manualBal, setManualBal] = useState('')
  const [done, setDone] = useState<null | { added: number }>(null)

  const complete = mapping.date !== undefined && mapping.amount !== undefined
  const preview = useMemo(() => {
    if (!complete) return null
    const accId = accountId === 'new' ? '__new' : accountId
    const { txs, errors } = rowsToTransactions(parsed, mapping, accId)
    const existing = new Set(data.transactions.filter((t) => t.accountId === accId).map((t) => t.hash))
    const fresh = txs.filter((t) => !existing.has(t.hash))
    const dates = txs.map((t) => t.date).sort()
    return { txs, fresh, dup: txs.length - fresh.length, errors, from: dates[0], to: dates[dates.length - 1], hasBalance: txs.some((t) => t.balance !== undefined) }
  }, [parsed, mapping, accountId, complete, data.transactions])

  const doImport = () => {
    if (!preview) return
    const importId = uid()
    update((d) => {
      let accounts = d.accounts
      let accId = accountId
      if (accountId === 'new') {
        accId = uid()
        accounts = [...accounts, { id: accId, name: newName, kind: newKind, iban: parsed.ownIban, bank: parsed.format, color: '#3b82f6' }]
      }
      const txs: Transaction[] = preview.fresh.map((t) => ({ ...t, accountId: accId, hash: t.hash.replace('__new', accId), id: uid(), importId, categoryId: null, tags: [] }))
      const bal = parseAmount(manualBal)
      if (!preview.hasBalance && bal !== null) accounts = accounts.map((a) => (a.id === accId ? { ...a, manualBalance: { amount: bal, date: preview.to } } : a))
      const formats = parsed.format === 'Unbekannt' || showMap ? [...(d.settings.formats ?? []).filter((x) => x.headers.join('|') !== parsed.headers.join('|')), { headers: parsed.headers, mapping }] : d.settings.formats
      return {
        ...d,
        accounts,
        transactions: [...d.transactions, ...txs],
        imports: [...d.imports, { id: importId, fileName: file.name, format: parsed.format, accountId: accId, from: preview.from, to: preview.to, added: txs.length, duplicates: preview.dup, at: new Date().toISOString() }],
        settings: { ...d.settings, formats },
      }
    })
    setDone({ added: preview.fresh.length })
    setTimeout(onDone, 2200)
  }

  return (
    <GlassCard hover={false}>
      <CardHeader
        icon={<FileSpreadsheet size={16} />}
        title={file.name}
        subtitle={
          <>
            Format: <b>{parsed.format}</b> · {parsed.rows.length} Zeilen{parsed.ownIban ? ` · IBAN ${parsed.ownIban}` : ''}
          </>
        }
        right={
          <button onClick={onDone} className="text-muted">
            <X size={16} />
          </button>
        }
      />
      {done ? (
        <div className="flex items-center gap-2 text-emerald-400">
          <CheckCircle2 /> {done.added} Buchungen importiert. Regeln wurden angewendet.
        </div>
      ) : (
        <div className="space-y-4">
          {!parsed.complete && (
            <div className="rounded-2xl bg-amber-400/10 p-3 text-sm text-amber-700 dark:text-amber-200">
              Unbekanntes Format – sag mir bitte, welche Spalte was ist. Ich merke mir die Zuordnung für das nächste Mal.
            </div>
          )}
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Konto">
              <select className="field" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                {data.accounts.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
                <option value="new">+ Neues Konto</option>
              </select>
            </Field>
            {accountId === 'new' && (
              <>
                <Field label="Name">
                  <input className="field" value={newName} onChange={(e) => setNewName(e.target.value)} />
                </Field>
                <Field label="Art">
                  <select className="field" value={newKind} onChange={(e) => setNewKind(e.target.value as AccountKind)}>
                    <option value="giro">Girokonto</option>
                    <option value="spar">Spar/Tagesgeld</option>
                    <option value="paypal">PayPal</option>
                    <option value="bar">Bargeld</option>
                    <option value="depot">Depot</option>
                  </select>
                </Field>
              </>
            )}
          </div>

          <button className="text-xs text-accent-glow" onClick={() => setShowMap(!showMap)}>
            {showMap ? 'Spaltenzuordnung ausblenden' : 'Spaltenzuordnung anpassen'}
          </button>
          {showMap && (
            <div className="grid gap-2 sm:grid-cols-3">
              {(Object.keys(FIELD_LABELS) as MappedField[])
                .filter((k) => k !== 'ownIban')
                .map((k) => (
                  <Field key={k} label={FIELD_LABELS[k] + (k === 'date' || k === 'amount' ? ' *' : '')}>
                    <select className={cx('field py-1.5 text-sm', (k === 'date' || k === 'amount') && mapping[k] === undefined && 'border-amber-400')} value={mapping[k] ?? ''} onChange={(e) => setMapping({ ...mapping, [k]: e.target.value === '' ? undefined : Number(e.target.value) })}>
                      <option value="">—</option>
                      {parsed.headers.map((h, i) => (
                        <option key={i} value={i}>
                          {h || `Spalte ${i + 1}`} {parsed.rows[0]?.[i] ? `(${parsed.rows[0][i].slice(0, 18)})` : ''}
                        </option>
                      ))}
                    </select>
                  </Field>
                ))}
            </div>
          )}

          {preview && (
            <div className="rounded-3xl bg-white/5 p-4">
              <div className="mb-3 text-sm font-medium">Import-Bilanz</div>
              <div className="grid grid-cols-3 gap-3 text-center">
                <div>
                  <div className="font-display text-2xl font-semibold text-emerald-400">{preview.fresh.length}</div>
                  <div className="text-muted text-xs">neu</div>
                </div>
                <div>
                  <div className="font-display text-2xl font-semibold">{preview.dup}</div>
                  <div className="text-muted text-xs">schon vorhanden</div>
                </div>
                <div>
                  <div className="text-sm font-semibold">{preview.from ? `${fmtMedDate(preview.from)} – ${fmtMedDate(preview.to)}` : '—'}</div>
                  <div className="text-muted text-xs">Zeitraum</div>
                </div>
              </div>
              {preview.errors > 0 && <Chip tone="warn" className="mt-3">{preview.errors} Zeilen ohne gültiges Datum/Betrag übersprungen</Chip>}
              <div className="mt-4">
                {preview.hasBalance ? (
                  <div className="text-muted text-xs">Kontostand wird aus der Spalte „Saldo“ übernommen.</div>
                ) : (
                  <Field label={`Kontostand am ${preview.to ? fmtMedDate(preview.to) : '…'} (kein Saldo in der Datei)`}>
                    <input className="field" inputMode="decimal" placeholder="z. B. 1.234,56" value={manualBal} onChange={(e) => setManualBal(e.target.value)} />
                  </Field>
                )}
              </div>
              <div className="mt-4 max-h-48 space-y-1 overflow-y-auto">
                {preview.fresh.slice(0, 8).map((t, i) => (
                  <div key={i} className="flex justify-between gap-3 text-xs">
                    <span className="text-muted w-20 shrink-0">{fmtMedDate(t.date)}</span>
                    <span className="flex-1 truncate">{t.counterparty}</span>
                    <span className="tabular">{fmtEur(t.amount)}</span>
                  </div>
                ))}
                {preview.fresh.length > 8 && <div className="text-muted text-xs">… und {preview.fresh.length - 8} weitere</div>}
              </div>
            </div>
          )}
          <div className="flex justify-end gap-2">
            <Button onClick={onDone}>Verwerfen</Button>
            <Button variant="primary" disabled={!preview || !preview.fresh.length} onClick={doImport}>
              {preview?.fresh.length ? `${preview.fresh.length} Buchungen importieren` : 'Nichts Neues'}
            </Button>
          </div>
        </div>
      )}
    </GlassCard>
  )
}
