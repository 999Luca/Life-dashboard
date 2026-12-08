import { useRef, useState } from 'react'
import { Download, KeyRound, Merge, Plus, RotateCcw, Trash2, Upload } from 'lucide-react'
import { Button, CardHeader, Chip, GlassCard } from '@/components/ui/Glass'
import { Dialog, Field } from '@/components/ui/Dialog'
import { Icon, ICON_NAMES } from '@/components/ui/Icon'
import { useFinance } from '@/store/finance'
import { fmtMedDate, uid } from '@/lib/format'
import type { Category, CategoryKind } from '@/lib/finance/types'

const KIND_LABEL: Record<CategoryKind, string> = { expense: 'Ausgabe', income: 'Einnahme', saving: 'Sparen', neutral: 'Neutral' }

export default function FinanceSettings() {
  const s = useFinance()
  const data = s.data!
  const [cat, setCat] = useState<Category | null>(null)
  const [merge, setMerge] = useState<Category | null>(null)
  const [confirmWipe, setConfirmWipe] = useState(false)
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState<string | null>(null)
  const restoreRef = useRef<HTMLInputElement>(null)
  const [restorePw, setRestorePw] = useState('')
  const [restoreFile, setRestoreFile] = useState<File | null>(null)

  const counts = new Map<string, number>()
  for (const t of data.transactions) if (t.categoryId) counts.set(t.categoryId, (counts.get(t.categoryId) ?? 0) + 1)

  const download = async () => {
    const blob = await s.exportBackup()
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `glassy-sicherung-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <GlassCard hover={false} className="lg:row-span-2">
        <CardHeader title="Kategorien" subtitle="Name, Farbe, Art, Fixkosten" right={<Button size="sm" onClick={() => setCat({ id: uid(), name: '', color: '#3b82f6', icon: 'CircleDashed', kind: 'expense' })}><Plus size={14} /></Button>} />
        <div className="space-y-1">
          {data.categories.map((c) => (
            <div key={c.id} className="flex items-center gap-2 rounded-xl px-2 py-1.5 hover:bg-white/5">
              <span className="grid size-7 place-items-center rounded-lg" style={{ background: `${c.color}26`, color: c.color }}>
                <Icon name={c.icon} size={14} />
              </span>
              <button className="flex-1 truncate text-left text-sm" onClick={() => setCat(c)}>
                {c.name}
              </button>
              <Chip>{KIND_LABEL[c.kind]}</Chip>
              {c.fixed && <Chip tone="accent">fix</Chip>}
              <span className="text-muted w-10 text-right text-xs tabular">{counts.get(c.id) ?? 0}</span>
              <button title="Zusammenführen" onClick={() => setMerge(c)} className="text-muted grid size-7 place-items-center rounded-full hover:bg-white/10">
                <Merge size={13} />
              </button>
            </div>
          ))}
        </div>
      </GlassCard>

      <GlassCard hover={false}>
        <CardHeader title="Konten" />
        <div className="space-y-2">
          {data.accounts.map((a) => (
            <div key={a.id} className="flex items-center gap-2">
              <input className="field flex-1 py-1.5" defaultValue={a.name} onBlur={(e) => s.update((d) => ({ ...d, accounts: d.accounts.map((x) => (x.id === a.id ? { ...x, name: e.target.value } : x)) }))} />
              <select className="field w-28 py-1.5" value={a.kind} onChange={(e) => s.update((d) => ({ ...d, accounts: d.accounts.map((x) => (x.id === a.id ? { ...x, kind: e.target.value as typeof a.kind } : x)) }))}>
                <option value="giro">Giro</option>
                <option value="spar">Tagesgeld</option>
                <option value="depot">Depot</option>
                <option value="paypal">PayPal</option>
                <option value="bar">Bargeld</option>
                <option value="kredit">Kredit</option>
              </select>
              <input className="field w-48 py-1.5 font-mono text-xs" placeholder="IBAN" defaultValue={a.iban} onBlur={(e) => s.update((d) => ({ ...d, accounts: d.accounts.map((x) => (x.id === a.id ? { ...x, iban: e.target.value.replace(/\s/g, '') || undefined } : x)) }))} />
              <button
                className="text-muted"
                title="Konto + Buchungen löschen"
                onClick={() => confirm(`${a.name} mit allen Buchungen löschen?`) && s.update((d) => ({ ...d, accounts: d.accounts.filter((x) => x.id !== a.id), transactions: d.transactions.filter((t) => t.accountId !== a.id) }))}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          {!data.accounts.length && <div className="text-muted text-sm">Konten entstehen beim CSV-Import.</div>}
        </div>
        <p className="text-muted mt-2 text-xs">Überweisungen an IBANs deiner Konten werden automatisch als Umbuchung erkannt.</p>
      </GlassCard>

      <GlassCard hover={false}>
        <CardHeader title="Importe" subtitle="jeder Import einzeln rückgängig" />
        <div className="max-h-64 space-y-1.5 overflow-y-auto">
          {[...data.imports].reverse().map((i) => (
            <div key={i.id} className="flex items-center gap-2 text-sm">
              <div className="min-w-0 flex-1">
                <div className="truncate">{i.fileName}</div>
                <div className="text-muted text-xs">
                  {fmtMedDate(i.from)} – {fmtMedDate(i.to)} · {i.added} neu, {i.duplicates} doppelt
                </div>
              </div>
              <Button size="sm" variant="subtle" onClick={() => s.update((d) => ({ ...d, transactions: d.transactions.filter((t) => t.importId !== i.id), imports: d.imports.filter((x) => x.id !== i.id) }))}>
                <RotateCcw size={13} /> Rückgängig
              </Button>
            </div>
          ))}
          {!data.imports.length && <div className="text-muted text-sm">Noch keine Importe.</div>}
        </div>
      </GlassCard>

      <GlassCard hover={false}>
        <CardHeader title="Lohn & Sparrate" />
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Lohn erkennen an (optional)" hint="Text im Absender/Zweck, z. B. „Palm“">
            <input className="field" defaultValue={data.settings.paydayText} onBlur={(e) => s.update((d) => ({ ...d, settings: { ...d.settings, paydayText: e.target.value || undefined } }))} />
          </Field>
          <Field label="Sparrate, falls nicht erkannt (€)">
            <input className="field" inputMode="decimal" defaultValue={data.settings.savingsRate ? data.settings.savingsRate / 100 : ''} onBlur={(e) => s.update((d) => ({ ...d, settings: { ...d.settings, savingsRate: e.target.value ? Math.round(Number(e.target.value.replace(',', '.')) * 100) : undefined } }))} />
          </Field>
        </div>
      </GlassCard>

      <GlassCard hover={false}>
        <CardHeader title="Sicherheit & Sicherung" icon={<KeyRound size={15} />} />
        <div className="space-y-4">
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => void download()}>
              <Download size={14} /> Sicherung speichern
            </Button>
            <Button size="sm" onClick={() => restoreRef.current?.click()}>
              <Upload size={14} /> Sicherung einspielen
            </Button>
            <input ref={restoreRef} type="file" accept=".json" hidden onChange={(e) => setRestoreFile(e.target.files?.[0] ?? null)} />
          </div>
          {restoreFile && (
            <form
              className="flex gap-2"
              onSubmit={async (e) => {
                e.preventDefault()
                try {
                  await s.importBackup(restoreFile, restorePw)
                  setMsg('Sicherung eingespielt.')
                  setRestoreFile(null)
                } catch (err) {
                  setMsg((err as Error).message)
                }
              }}
            >
              <input className="field" type="password" placeholder={`Passwort der Sicherung ${restoreFile.name}`} value={restorePw} onChange={(e) => setRestorePw(e.target.value)} />
              <Button variant="primary" size="sm">Einspielen</Button>
            </form>
          )}
          <form
            className="flex gap-2"
            onSubmit={async (e) => {
              e.preventDefault()
              if (pw.length < 8) return setMsg('Mindestens 8 Zeichen.')
              await s.changePassword(pw)
              setPw('')
              setMsg('Passwort geändert.')
            }}
          >
            <input className="field" type="password" autoComplete="new-password" placeholder="Neues Passwort" value={pw} onChange={(e) => setPw(e.target.value)} />
            <Button size="sm">Ändern</Button>
          </form>
          <Field label="Automatisch sperren nach">
            <select className="field" value={data.settings.lockMinutes} onChange={(e) => s.update((d) => ({ ...d, settings: { ...d.settings, lockMinutes: Number(e.target.value) } }))}>
              <option value={5}>5 Min.</option>
              <option value={15}>15 Min.</option>
              <option value={60}>60 Min.</option>
              <option value={0}>nie (nicht empfohlen)</option>
            </select>
          </Field>
          {msg && <div className="text-sm text-accent-glow">{msg}</div>}
          <p className="text-muted text-xs">AES-256-GCM, Schlüssel per Argon2id aus deinem Passwort. Supabase speichert nur Chiffretext. Passwort vergessen = Daten weg → Sicherung aufbewahren.</p>
        </div>
      </GlassCard>

      <GlassCard hover={false}>
        <CardHeader title="Daten" />
        <div className="flex flex-wrap gap-2">
          {data.settings.demo ? (
            <Button size="sm" onClick={s.clearDemo}>Beispieldaten entfernen</Button>
          ) : (
            <Button size="sm" onClick={s.loadDemo}>Beispieldaten laden</Button>
          )}
          <Button size="sm" variant="danger" onClick={() => setConfirmWipe(true)}>
            <Trash2 size={14} /> Alles löschen
          </Button>
        </div>
      </GlassCard>

      {cat && <CategoryDialog cat={cat} onClose={() => setCat(null)} />}
      {merge && (
        <Dialog open onClose={() => setMerge(null)} title={`„${merge.name}“ zusammenführen mit …`}>
          <div className="space-y-1">
            {data.categories
              .filter((c) => c.id !== merge.id)
              .map((c) => (
                <button
                  key={c.id}
                  className="flex w-full items-center gap-2 rounded-xl px-2 py-2 text-left text-sm hover:bg-white/10"
                  onClick={() => {
                    s.update((d) => ({
                      ...d,
                      categories: d.categories.filter((x) => x.id !== merge.id),
                      transactions: d.transactions.map((t) => ({ ...t, categoryId: t.categoryId === merge.id ? c.id : t.categoryId, splits: t.splits?.map((sp) => (sp.categoryId === merge.id ? { ...sp, categoryId: c.id } : sp)) })),
                      rules: d.rules.map((r) => ({ ...r, actions: r.actions.map((a) => (a.type === 'category' && a.value === merge.id ? { ...a, value: c.id } : a)) })),
                      budgets: d.budgets.filter((b) => b.categoryId !== merge.id),
                    }))
                    setMerge(null)
                  }}
                >
                  <Icon name={c.icon} size={14} style={{ color: c.color }} /> {c.name}
                </button>
              ))}
          </div>
        </Dialog>
      )}
      <Dialog open={confirmWipe} onClose={() => setConfirmWipe(false)} title="Wirklich alles löschen?" footer={<><Button onClick={() => setConfirmWipe(false)}>Abbrechen</Button><Button variant="danger" onClick={() => { void s.wipe(); setConfirmWipe(false) }}>Endgültig löschen</Button></>}>
        <p className="text-sm">Alle Finanzdaten, der Tresor und die Sicherung in Supabase werden gelöscht. Das lässt sich nicht rückgängig machen – außer mit einer gespeicherten Sicherungsdatei.</p>
      </Dialog>
    </div>
  )
}

function CategoryDialog({ cat, onClose }: { cat: Category; onClose: () => void }) {
  const update = useFinance((s) => s.update)
  const data = useFinance((s) => s.data)!
  const [c, setC] = useState(cat)
  const exists = data.categories.some((x) => x.id === c.id)
  return (
    <Dialog
      open
      onClose={onClose}
      title={exists ? 'Kategorie' : 'Neue Kategorie'}
      footer={
        <>
          {exists && (
            <Button variant="subtle" className="mr-auto text-rose-400" onClick={() => { update((d) => ({ ...d, categories: d.categories.filter((x) => x.id !== c.id), transactions: d.transactions.map((t) => (t.categoryId === c.id ? { ...t, categoryId: null, manualCategory: false } : t)), budgets: d.budgets.filter((b) => b.categoryId !== c.id) })); onClose() }}>
              <Trash2 size={14} /> Löschen
            </Button>
          )}
          <Button onClick={onClose}>Abbrechen</Button>
          <Button variant="primary" onClick={() => { update((d) => ({ ...d, categories: exists ? d.categories.map((x) => (x.id === c.id ? c : x)) : [...d.categories, { ...c, name: c.name || 'Neu' }] })); onClose() }}>Speichern</Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="grid grid-cols-[1fr_80px] gap-3">
          <Field label="Name">
            <input className="field" value={c.name} onChange={(e) => setC({ ...c, name: e.target.value })} />
          </Field>
          <Field label="Farbe">
            <input className="field h-10 p-1" type="color" value={c.color} onChange={(e) => setC({ ...c, color: e.target.value })} />
          </Field>
        </div>
        <Field label="Art">
          <select className="field" value={c.kind} onChange={(e) => setC({ ...c, kind: e.target.value as CategoryKind })}>
            {Object.entries(KIND_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" className="accent-blue-500" checked={!!c.fixed} onChange={(e) => setC({ ...c, fixed: e.target.checked })} /> Fixkosten (zählt nicht zum Alltag)
        </label>
        <Field label="Icon">
          <div className="flex flex-wrap gap-1">
            {ICON_NAMES.map((n) => (
              <button key={n} onClick={() => setC({ ...c, icon: n })} className={`grid size-8 place-items-center rounded-lg ${c.icon === n ? 'bg-accent text-white' : 'hover:bg-white/10'}`}>
                <Icon name={n} size={15} />
              </button>
            ))}
          </div>
        </Field>
      </div>
    </Dialog>
  )
}
