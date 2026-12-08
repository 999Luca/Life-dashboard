import { addMonths, daysBetween, endOfMonth, monthKey, parseDate } from '../format'
import { accountBalance, lastMonths } from './analytics'
import type { Asset, Cents, FinanceData, ISODate, Transaction } from './types'

/** Eingezahlte Sparplan-Summe: zählt ab dem planDay als ausgeführt oder sobald die Abbuchung auftaucht. */
export function planContributions(asset: Asset, txs: Transaction[], asOf: ISODate) {
  if (!asset.etfs?.length || !asset.planStart) return { invested: 0, months: [] as string[] }
  const monthly = asset.etfs.reduce((s, e) => s + e.monthly, 0)
  const m = asset.planMatch?.toLowerCase()
  const hitMonths = new Set(
    txs
      .filter((t) => m && t.amount < 0 && `${t.counterparty} ${t.purpose}`.toLowerCase().includes(m) && t.date <= asOf)
      .map((t) => monthKey(t.date)),
  )
  const months: string[] = []
  for (let d = asset.planStart.slice(0, 7) + '-01'; d <= asOf; d = addMonths(d, 1)) {
    const mk = monthKey(d)
    const execDay = mk + '-' + String(asset.planDay ?? 3).padStart(2, '0')
    if (hitMonths.has(mk) || execDay <= asOf) months.push(mk)
  }
  return { invested: months.length * monthly, months }
}

export interface EtfState {
  isin: string
  name: string
  invested: Cents
  value: Cents
  gain: Cents
  hasPrice: boolean
}

export function etfStates(asset: Asset, txs: Transaction[], asOf: ISODate): EtfState[] {
  const { months } = planContributions(asset, txs, asOf)
  return (asset.etfs ?? []).map((e) => {
    const invested = e.monthly * months.length
    const hasPrice = !!(e.price && e.shares)
    const value = hasPrice ? Math.round(e.shares! * e.price!.value * 100) : invested
    return { isin: e.isin, name: e.name, invested, value, gain: value - invested, hasPrice }
  })
}

export function assetValue(asset: Asset, txs: Transaction[], asOf: ISODate): Cents {
  if (asset.etfs?.length) {
    const s = etfStates(asset, txs, asOf)
    const base = s.reduce((x, e) => x + e.value, 0)
    // manuelle Stände (z. B. Altbestand) obendrauf
    const manual = latestValue(asset, asOf)
    return base + (manual?.value ?? 0)
  }
  const lv = latestValue(asset, asOf)
  if (!lv) return 0
  let v = lv.value
  if (asset.planMatch) {
    const m = asset.planMatch.toLowerCase()
    for (const t of txs) if (t.date > lv.date && t.date <= asOf && t.amount < 0 && `${t.counterparty} ${t.purpose}`.toLowerCase().includes(m)) v += -t.amount
  }
  return asset.kind === 'kredit' ? -Math.abs(v) : v
}

function latestValue(asset: Asset, asOf: ISODate) {
  let best: Asset['values'][0] | undefined
  for (const v of asset.values) if (v.date <= asOf && (!best || v.date > best.date)) best = v
  return best
}

export function assetStale(asset: Asset, today: ISODate) {
  if (asset.etfs?.length) return false
  const lv = latestValue(asset, today)
  return !lv || daysBetween(lv.date, today) > 45
}

export interface NetWorthPoint {
  month: string
  total: Cents
  byKind: Record<string, Cents>
}

export function netWorthSeries(data: FinanceData, txs: Transaction[], today: ISODate, n = 12): NetWorthPoint[] {
  return lastMonths(today, n).map((m) => {
    const asOf = m === monthKey(today) ? today : endOfMonth(m + '-01')
    const byKind: Record<string, Cents> = {}
    const firstTx = txs.reduce<string | undefined>((min, t) => (!min || t.date < min ? t.date : min), undefined)
    for (const a of data.accounts) {
      const hasData = firstTx && firstTx <= asOf
      if (!hasData) continue
      const v = accountBalance(a, txs, asOf)
      const k = a.kind === 'giro' || a.kind === 'paypal' || a.kind === 'bar' ? 'Konten' : a.kind === 'spar' ? 'Tagesgeld' : a.kind === 'kredit' ? 'Schulden' : 'Depot'
      byKind[k] = (byKind[k] ?? 0) + (a.kind === 'kredit' ? -Math.abs(v) : v)
    }
    for (const as of data.assets) {
      const v = assetValue(as, txs, asOf)
      if (!v) continue
      const k = as.kind === 'depot' ? 'Depot' : as.kind === 'tagesgeld' ? 'Tagesgeld' : as.kind === 'kredit' ? 'Schulden' : 'Sonstiges'
      byKind[k] = (byKind[k] ?? 0) + v
    }
    const total = Object.values(byKind).reduce((s, v) => s + v, 0)
    return { month: m, total, byKind }
  })
}

/** Prognose mit monatlicher Einzahlung und Rendite p.a. */
export function projectValue(start: Cents, monthly: Cents, years: number, ratePa = 0.06): Cents {
  const i = Math.pow(1 + ratePa, 1 / 12) - 1
  let v = start
  for (let k = 0; k < years * 12; k++) v = v * (1 + i) + monthly
  return Math.round(v)
}

export function isMonthEnd(d: ISODate) {
  const x = parseDate(d)
  return new Date(x.getFullYear(), x.getMonth(), x.getDate() + 1).getDate() === 1
}
