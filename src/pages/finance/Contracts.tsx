import { useState } from 'react'
import { BellRing, CircleSlash, PauseCircle, Repeat, TrendingUp } from 'lucide-react'
import { Button, CardHeader, Chip, GlassCard, Empty } from '@/components/ui/Glass'
import { Dialog, Field } from '@/components/ui/Dialog'
import { useFinanceDerived } from '@/hooks/useFinanceDerived'
import { useFinance } from '@/store/finance'
import { contractOccurrences, RHYTHM_LABEL, type Contract } from '@/lib/finance/analytics'
import { addDays, cx, fmtDayMonth, fmtEur, fmtEur0, fmtMedDate } from '@/lib/format'
import type { ContractOverride, ContractStatus } from '@/lib/finance/types'

export default function Contracts() {
  const f = useFinanceDerived()!
  const [open, setOpen] = useState<Contract | null>(null)
  const active = f.allContracts.filter((c) => c.status === 'active')
  const ended = f.allContracts.filter((c) => c.status === 'ended' || c.status === 'paused')
  const none = f.allContracts.filter((c) => c.status === 'none')
  const perMonth = active.reduce((s, c) => s + c.perMonth, 0)
  const next30 = active.flatMap((c) => contractOccurrences(c, addDays(f.today, -1), addDays(f.today, 30))).sort((a, b) => a.date.localeCompare(b.date))
  const sum30 = next30.reduce((s, o) => s + o.amount, 0)
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-3">
        <GlassCard className="p-4">
          <div className="text-muted text-xs">pro Monat</div>
          <div className="font-display text-2xl font-semibold tabular">{fmtEur0(perMonth)}</div>
        </GlassCard>
        <GlassCard delay={0.04} className="p-4">
          <div className="text-muted text-xs">pro Jahr</div>
          <div className="font-display text-2xl font-semibold tabular">{fmtEur0(perMonth * 12)}</div>
        </GlassCard>
        <GlassCard delay={0.08} className="p-4">
          <div className="text-muted text-xs">laufende Verträge</div>
          <div className="font-display text-2xl font-semibold tabular">{active.length}</div>
        </GlassCard>
      </div>

      <GlassCard hover={false}>
        <CardHeader title="Nächste 30 Tage" subtitle={`${next30.length} Abbuchungen · ${fmtEur0(sum30)}`} />
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-1">
          {next30.map((o, i) => (
            <div key={i} className="glass min-w-32 rounded-2xl p-3">
              <div className="text-muted text-[11px]">{fmtDayMonth(o.date)}</div>
              <div className="truncate text-sm font-medium">{o.name}</div>
              <div className="tabular text-sm">{fmtEur(o.amount)}</div>
            </div>
          ))}
          {!next30.length && <div className="text-muted text-sm">Keine Abbuchungen in den nächsten 30 Tagen.</div>}
        </div>
      </GlassCard>

      {!f.allContracts.length && (
        <GlassCard hover={false}>
          <Empty icon={<Repeat />} title="Noch keine Verträge erkannt" text="Ab der 3. Zahlung (jährlich ab der 2.) erkenne ich wiederkehrende Abbuchungen automatisch." />
        </GlassCard>
      )}
      <ContractList list={active} onOpen={setOpen} />
      {ended.length > 0 && (
        <>
          <h3 className="text-muted px-1 text-sm font-medium">Beendet / pausiert</h3>
          <ContractList list={ended} onOpen={setOpen} muted />
        </>
      )}
      {none.length > 0 && (
        <>
          <h3 className="text-muted px-1 text-sm font-medium">Kein Vertrag</h3>
          <ContractList list={none} onOpen={setOpen} muted />
        </>
      )}
      {open && <ContractDialog c={open} onClose={() => setOpen(null)} />}
    </div>
  )
}

function ContractList({ list, onOpen, muted }: { list: Contract[]; onOpen: (c: Contract) => void; muted?: boolean }) {
  const f = useFinanceDerived()!
  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
      {list.map((c, i) => {
        const cat = c.categoryId ? f.cats.get(c.categoryId) : undefined
        const pc = c.priceChanges[c.priceChanges.length - 1]
        return (
          <GlassCard key={c.key} delay={i * 0.02} onClick={() => onOpen(c)} className={cx('cursor-pointer p-4', muted && 'opacity-60')}>
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate font-medium">{c.name}</div>
                <div className="text-muted text-xs">
                  {RHYTHM_LABEL[c.rhythm]} · {cat?.name ?? 'ohne Kategorie'}
                </div>
              </div>
              <div className="text-right">
                <div className="tabular font-semibold">{fmtEur(c.amount)}</div>
                <div className="text-muted tabular text-[11px]">{fmtEur(c.perMonth)}/Monat</div>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {c.status === 'active' && <Chip tone="accent">nächste {fmtDayMonth(c.next)}</Chip>}
              {pc && (
                <Chip tone={pc.to > pc.from ? 'warn' : 'good'}>
                  <TrendingUp size={11} /> {fmtEur(pc.from)} → {fmtEur(pc.to)}
                </Chip>
              )}
              {c.override?.endDate && (
                <Chip tone="warn">
                  <BellRing size={11} /> Laufzeit bis {fmtDayMonth(c.override.endDate)}
                </Chip>
              )}
              {c.autoEnded && c.status === 'ended' && <Chip>keine Zahlung mehr seit {fmtDayMonth(c.last)}</Chip>}
            </div>
          </GlassCard>
        )
      })}
    </div>
  )
}

function ContractDialog({ c, onClose }: { c: Contract; onClose: () => void }) {
  const update = useFinance((s) => s.update)
  const [ov, setOv] = useState<ContractOverride>(c.override ?? { key: c.key, status: c.status })
  const save = (patch?: Partial<ContractOverride>) => {
    const next = { ...ov, ...patch }
    update((d) => ({ ...d, contracts: [...d.contracts.filter((x) => x.key !== c.key), next] }))
    onClose()
  }
  const setStatus = (s: ContractStatus) => save({ status: s })
  return (
    <Dialog open onClose={onClose} title={c.name} wide footer={<><Button onClick={onClose}>Abbrechen</Button><Button variant="primary" onClick={() => save()}>Speichern</Button></>}>
      <div className="space-y-5">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat l="Betrag" v={fmtEur(c.amount)} />
          <Stat l="Rhythmus" v={RHYTHM_LABEL[c.rhythm]} />
          <Stat l="pro Monat" v={fmtEur(c.perMonth)} />
          <Stat l="pro Jahr" v={fmtEur(c.perYear)} />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Name">
            <input className="field" value={ov.name ?? c.name} onChange={(e) => setOv({ ...ov, name: e.target.value })} />
          </Field>
          <Field label="Nächste Abbuchung">
            <input className="field" disabled value={fmtMedDate(c.next)} />
          </Field>
        </div>
        <div className="rounded-2xl border border-hairline p-4">
          <div className="mb-3 flex items-center gap-2 text-sm font-medium">
            <BellRing size={15} /> Kündigung
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Laufzeitende">
              <input className="field" type="date" value={ov.endDate ?? ''} onChange={(e) => setOv({ ...ov, endDate: e.target.value || undefined })} />
            </Field>
            <Field label="Kündigungsfrist (Tage)">
              <input className="field" type="number" min={0} value={ov.noticeDays ?? ''} onChange={(e) => setOv({ ...ov, noticeDays: e.target.value ? Number(e.target.value) : undefined })} />
            </Field>
            <Field label="Erinnern">
              <select className="field" value={ov.remindDays ?? 14} onChange={(e) => setOv({ ...ov, remindDays: Number(e.target.value) as 7 })}>
                <option value={7}>7 Tage vorher</option>
                <option value={14}>14 Tage vorher</option>
                <option value={30}>30 Tage vorher</option>
              </select>
            </Field>
          </div>
          <p className="text-muted mt-2 text-xs">Die Warnung erscheint ganz oben auf der Startseite.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {c.status !== 'active' && <Button size="sm" onClick={() => setStatus('active')}>Als laufend markieren</Button>}
          {c.status !== 'paused' && <Button size="sm" onClick={() => setStatus('paused')}><PauseCircle size={14} /> Pausiert</Button>}
          {c.status !== 'ended' && <Button size="sm" onClick={() => setStatus('ended')}>Beendet</Button>}
          {c.status !== 'none' && <Button size="sm" onClick={() => setStatus('none')}><CircleSlash size={14} /> Kein Vertrag</Button>}
        </div>
        {c.priceChanges.length > 0 && (
          <div>
            <div className="mb-2 text-sm font-medium">Preisänderungen</div>
            {c.priceChanges.map((p, i) => (
              <div key={i} className="text-muted flex justify-between text-sm">
                <span>{fmtMedDate(p.date)}</span>
                <span className="tabular">{fmtEur(p.from)} → <b className={p.to > p.from ? 'text-amber-400' : 'text-emerald-400'}>{fmtEur(p.to)}</b></span>
              </div>
            ))}
          </div>
        )}
        <div>
          <div className="mb-2 text-sm font-medium">Alle Zahlungen ({c.payments.length})</div>
          <div className="max-h-56 space-y-1 overflow-y-auto">
            {[...c.payments].reverse().map((p) => (
              <div key={p.id} className="flex justify-between text-sm">
                <span className="text-muted">{fmtMedDate(p.date)}</span>
                <span className="tabular">{fmtEur(-p.amount)}</span>
              </div>
            ))}
          </div>
        </div>
        <p className="text-muted text-xs">Automatisch erkannt: gleicher Händler, fester Rhythmus, ähnlicher Betrag – ab der 3. Zahlung (jährlich ab der 2.).</p>
      </div>
    </Dialog>
  )
}


function Stat({ l, v }: { l: string; v: string }) {
  return (
    <div className="rounded-2xl bg-white/5 p-3">
      <div className="text-muted text-[11px]">{l}</div>
      <div className="tabular text-sm font-semibold">{v}</div>
    </div>
  )
}
