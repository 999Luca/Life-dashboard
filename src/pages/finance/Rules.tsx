import { useMemo, useState } from 'react'
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors, type DragEndEvent } from '@dnd-kit/core'
import { SortableContext, arrayMove, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical, Pencil, Plus, Trash2 } from 'lucide-react'
import { Button, Chip, GlassCard } from '@/components/ui/Glass'
import { Dialog, Field } from '@/components/ui/Dialog'
import { useFinance } from '@/store/finance'
import { ruleHitCount } from '@/lib/finance/rules'
import { cx, uid } from '@/lib/format'
import type { Rule, RuleAction, RuleCondition } from '@/lib/finance/types'

const FIELD: Record<RuleCondition['field'], string> = { counterparty: 'Händler', purpose: 'Verwendungszweck', amount: 'Betrag', account: 'Konto', iban: 'IBAN', any: 'Irgendwo' }
const OP: Record<RuleCondition['op'], string> = { contains: 'enthält', equals: 'ist gleich', startsWith: 'beginnt mit', gt: 'größer als', lt: 'kleiner als', regex: 'passt auf (Regex)' }
const ACT: Record<RuleAction['type'], string> = { category: 'Kategorie setzen', tag: 'Tag hinzufügen', ignore: 'Ignorieren', transfer: 'Als Umbuchung' }

export default function Rules() {
  const data = useFinance((s) => s.data)!
  const update = useFinance((s) => s.update)
  const [edit, setEdit] = useState<Rule | null>(null)
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }))
  const hits = useMemo(() => new Map(data.rules.map((r) => [r.id, ruleHitCount(data.transactions, r, data.accounts)])), [data])
  const onEnd = (e: DragEndEvent) => {
    if (!e.over || e.active.id === e.over.id) return
    const ids = data.rules.map((r) => r.id)
    update((d) => ({ ...d, rules: arrayMove(d.rules, ids.indexOf(e.active.id as string), ids.indexOf(e.over!.id as string)) }))
  }
  const save = (r: Rule) => {
    update((d) => ({ ...d, rules: d.rules.some((x) => x.id === r.id) ? d.rules.map((x) => (x.id === r.id ? r : x)) : [r, ...d.rules] }))
    setEdit(null)
  }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-muted text-sm">Reihenfolge zählt: die erste passende Regel setzt die Kategorie. Regeln wirken auch rückwirkend auf alle Buchungen.</p>
        <Button variant="primary" size="sm" onClick={() => setEdit({ id: uid(), name: '', enabled: true, conditions: [{ field: 'counterparty', op: 'contains', value: '' }], actions: [{ type: 'category', value: 'sonstiges' }] })}>
          <Plus size={14} /> Neue Regel
        </Button>
      </div>
      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onEnd}>
        <SortableContext items={data.rules.map((r) => r.id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-2">
            {data.rules.map((r, i) => (
              <RuleRow key={r.id} rule={r} index={i} hits={hits.get(r.id) ?? 0} catName={(id) => data.categories.find((c) => c.id === id)?.name ?? id} onEdit={() => setEdit(r)} onToggle={() => save({ ...r, enabled: !r.enabled })} onDelete={() => update((d) => ({ ...d, rules: d.rules.filter((x) => x.id !== r.id) }))} />
            ))}
          </div>
        </SortableContext>
      </DndContext>
      {edit && <RuleEditor rule={edit} onClose={() => setEdit(null)} onSave={save} />}
    </div>
  )
}

function RuleRow({ rule, index, hits, catName, onEdit, onToggle, onDelete }: { rule: Rule; index: number; hits: number; catName: (id: string) => string; onEdit: () => void; onToggle: () => void; onDelete: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: rule.id })
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }}>
      <GlassCard hover={false} className={cx('flex items-center gap-3 p-3', !rule.enabled && 'opacity-50')}>
        <button {...attributes} {...listeners} className="text-muted cursor-grab" aria-label="Verschieben">
          <GripVertical size={16} />
        </button>
        <span className="text-muted tabular w-5 text-xs">{index + 1}</span>
        <div className="min-w-0 flex-1">
          <div className="text-sm font-medium">{rule.name || 'Ohne Namen'}</div>
          <div className="text-muted truncate text-xs">
            Wenn {rule.conditions.map((c) => `${FIELD[c.field]} ${OP[c.op]} „${c.value}“`).join(' und ')} → {rule.actions.map((a) => (a.type === 'category' ? catName(a.value ?? '') : a.type === 'tag' ? `#${a.value}` : ACT[a.type])).join(', ')}
          </div>
        </div>
        <Chip tone={hits ? 'accent' : 'neutral'}>{hits} Treffer</Chip>
        <label className="relative inline-flex cursor-pointer items-center">
          <input type="checkbox" className="peer sr-only" checked={rule.enabled} onChange={onToggle} />
          <span className="h-5 w-9 rounded-full bg-hairline transition peer-checked:bg-accent" />
          <span className="absolute left-0.5 size-4 rounded-full bg-white transition peer-checked:translate-x-4" />
        </label>
        <button onClick={onEdit} className="text-muted grid size-8 place-items-center rounded-full hover:bg-white/10">
          <Pencil size={14} />
        </button>
        <button onClick={onDelete} className="text-muted grid size-8 place-items-center rounded-full hover:bg-rose-400/20">
          <Trash2 size={14} />
        </button>
      </GlassCard>
    </div>
  )
}

function RuleEditor({ rule, onClose, onSave }: { rule: Rule; onClose: () => void; onSave: (r: Rule) => void }) {
  const data = useFinance((s) => s.data)!
  const [r, setR] = useState(rule)
  const preview = ruleHitCount(data.transactions, r, data.accounts)
  const setCond = (i: number, p: Partial<RuleCondition>) => setR({ ...r, conditions: r.conditions.map((c, j) => (j === i ? { ...c, ...p } : c)) })
  const setAct = (i: number, p: Partial<RuleAction>) => setR({ ...r, actions: r.actions.map((c, j) => (j === i ? { ...c, ...p } : c)) })
  return (
    <Dialog open onClose={onClose} title="Regel" wide footer={<><span className="text-muted mr-auto self-center text-xs">Trifft aktuell {preview} Buchungen</span><Button onClick={onClose}>Abbrechen</Button><Button variant="primary" onClick={() => onSave({ ...r, name: r.name || r.conditions[0]?.value || 'Regel' })}>Speichern</Button></>}>
      <div className="space-y-4">
        <Field label="Name">
          <input className="field" value={r.name} onChange={(e) => setR({ ...r, name: e.target.value })} placeholder="z. B. Tanken" />
        </Field>
        <div>
          <div className="text-muted mb-1.5 text-xs font-medium">Wenn (alle Bedingungen)</div>
          <div className="space-y-2">
            {r.conditions.map((c, i) => (
              <div key={i} className="flex flex-wrap gap-2">
                <select className="field w-auto" value={c.field} onChange={(e) => setCond(i, { field: e.target.value as RuleCondition['field'] })}>
                  {Object.entries(FIELD).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <select className="field w-auto" value={c.op} onChange={(e) => setCond(i, { op: e.target.value as RuleCondition['op'] })}>
                  {Object.entries(OP).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                <input className="field min-w-40 flex-1" value={c.value} onChange={(e) => setCond(i, { value: e.target.value })} />
                <button className="text-muted" onClick={() => setR({ ...r, conditions: r.conditions.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>
              </div>
            ))}
            <Button size="sm" variant="subtle" onClick={() => setR({ ...r, conditions: [...r.conditions, { field: 'purpose', op: 'contains', value: '' }] })}>
              <Plus size={14} /> Bedingung
            </Button>
          </div>
        </div>
        <div>
          <div className="text-muted mb-1.5 text-xs font-medium">Dann</div>
          <div className="space-y-2">
            {r.actions.map((a, i) => (
              <div key={i} className="flex flex-wrap gap-2">
                <select className="field w-auto" value={a.type} onChange={(e) => setAct(i, { type: e.target.value as RuleAction['type'] })}>
                  {Object.entries(ACT).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
                {a.type === 'category' && (
                  <select className="field w-auto flex-1" value={a.value} onChange={(e) => setAct(i, { value: e.target.value })}>
                    {data.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                )}
                {a.type === 'tag' && <input className="field flex-1" value={a.value ?? ''} onChange={(e) => setAct(i, { value: e.target.value })} placeholder="Tag" />}
                <button className="text-muted" onClick={() => setR({ ...r, actions: r.actions.filter((_, j) => j !== i) })}><Trash2 size={14} /></button>
              </div>
            ))}
            <Button size="sm" variant="subtle" onClick={() => setR({ ...r, actions: [...r.actions, { type: 'tag', value: '' }] })}>
              <Plus size={14} /> Aktion
            </Button>
          </div>
        </div>
      </div>
    </Dialog>
  )
}
