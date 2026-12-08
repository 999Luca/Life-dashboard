import { addMonths, endOfMonth, fmtMedDate, fmtMonth, todayISO } from './format'
import type { ISODate } from './finance/types'

export type PeriodKind = 'month' | 'quarter' | 'year' | 'custom'

export interface Period {
  kind: PeriodKind
  from: ISODate
  to: ISODate
  key: string
  label: string
}

export function parsePeriod(key: string | null | undefined, today = todayISO()): Period {
  const k = key ?? today.slice(0, 7)
  let m = k.match(/^(\d{4})-(\d{2})$/)
  if (m) {
    const from = `${k}-01`
    return { kind: 'month', from, to: endOfMonth(from), key: k, label: fmtMonth(from) }
  }
  m = k.match(/^(\d{4})-Q([1-4])$/)
  if (m) {
    const q = Number(m[2])
    const from = `${m[1]}-${String((q - 1) * 3 + 1).padStart(2, '0')}-01`
    return { kind: 'quarter', from, to: endOfMonth(addMonths(from, 2)), key: k, label: `Q${q} ${m[1]}` }
  }
  m = k.match(/^(\d{4})$/)
  if (m) return { kind: 'year', from: `${k}-01-01`, to: `${k}-12-31`, key: k, label: k }
  m = k.match(/^(\d{4}-\d{2}-\d{2})_(\d{4}-\d{2}-\d{2})$/)
  if (m) return { kind: 'custom', from: m[1], to: m[2], key: k, label: `${fmtMedDate(m[1])} – ${fmtMedDate(m[2])}` }
  return parsePeriod(today.slice(0, 7), today)
}

export function shiftPeriod(p: Period, dir: -1 | 1): string {
  if (p.kind === 'month') return addMonths(p.from, dir).slice(0, 7)
  if (p.kind === 'quarter') {
    const d = addMonths(p.from, dir * 3)
    return `${d.slice(0, 4)}-Q${Math.floor((Number(d.slice(5, 7)) - 1) / 3) + 1}`
  }
  if (p.kind === 'year') return String(Number(p.key) + dir)
  const len = (new Date(p.to).getTime() - new Date(p.from).getTime()) / 864e5 + 1
  const f = new Date(p.from)
  f.setDate(f.getDate() + dir * len)
  const t = new Date(p.to)
  t.setDate(t.getDate() + dir * len)
  return `${f.toISOString().slice(0, 10)}_${t.toISOString().slice(0, 10)}`
}

export function periodOfKind(kind: PeriodKind, anchor: ISODate): string {
  if (kind === 'month') return anchor.slice(0, 7)
  if (kind === 'quarter') return `${anchor.slice(0, 4)}-Q${Math.floor((Number(anchor.slice(5, 7)) - 1) / 3) + 1}`
  if (kind === 'year') return anchor.slice(0, 4)
  return `${anchor.slice(0, 8)}01_${anchor}`
}
