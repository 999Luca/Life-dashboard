import { addDays, addMonths, daysBetween, endOfMonth, monthKey, parseDate, toISO } from '../format'
import { merchantKey } from './rules'
import type {
  Account,
  Category,
  Cents,
  ContractOverride,
  ContractStatus,
  FinanceData,
  ISODate,
  SavingsGoal,
  Transaction,
} from './types'

// ---------- Grundlagen ----------

export const countable = (t: Transaction) => !t.ignored && !t.transfer

export function catMap(cats: Category[]) {
  return new Map(cats.map((c) => [c.id, c]))
}

/** Teile (Splits) oder ganze Buchung als [Kategorie, Betrag]-Paare */
export function parts(t: Transaction): { categoryId: string | null; amount: Cents }[] {
  if (t.splits && t.splits.length > 0) return t.splits
  return [{ categoryId: t.categoryId, amount: t.amount }]
}

export function kindOf(categoryId: string | null, cats: Map<string, Category>, amount: Cents) {
  const c = categoryId ? cats.get(categoryId) : undefined
  if (c) return c.kind
  return amount >= 0 ? 'income' : 'expense'
}

export function inRange(d: ISODate, from: ISODate, to: ISODate) {
  return d >= from && d <= to
}

// ---------- Kontostände ----------

export function accountBalance(account: Account, txs: Transaction[], asOf?: ISODate): Cents {
  const own = txs.filter((t) => t.accountId === account.id && (!asOf || t.date <= asOf))
  if (account.manualBalance && (!asOf || account.manualBalance.date <= asOf)) {
    const after = own.filter((t) => t.date > account.manualBalance!.date)
    // Wenn Buchungen nach dem manuellen Stand einen Bank-Saldo haben, nimm den neuesten
    const withBal = after.filter((t) => t.balance !== undefined)
    if (withBal.length) return latestBalance(withBal)!
    return account.manualBalance.amount + after.reduce((s, t) => s + t.amount, 0)
  }
  const lb = latestBalance(own)
  if (lb !== undefined) {
    // Buchungen nach der letzten mit Saldo addieren
    return lb
  }
  return own.reduce((s, t) => s + t.amount, 0)
}

function latestBalance(txs: Transaction[]): Cents | undefined {
  let best: Transaction | undefined
  for (const t of txs) {
    if (t.balance === undefined) continue
    if (!best || t.date > best.date) best = t
  }
  if (!best) return undefined
  // Gleicher Tag, mehrere Buchungen: Bank-Reihenfolge unbekannt – nimm die mit dem passenden Saldo-Verlauf
  const sameDay = txs.filter((t) => t.date === best!.date && t.balance !== undefined)
  if (sameDay.length > 1) {
    const prevBalances = new Set(sameDay.map((t) => t.balance! - t.amount))
    const last = sameDay.find((t) => !prevBalances.has(t.balance!)) ?? sameDay[0]
    return last.balance
  }
  return best.balance
}

export function liquidAccounts(accounts: Account[]) {
  return accounts.filter((a) => a.kind === 'giro')
}

export function dailyBalances(accounts: Account[], txs: Transaction[], from: ISODate, to: ISODate) {
  const out: { date: ISODate; balance: Cents }[] = []
  const end = accounts.reduce((s, a) => s + accountBalance(a, txs, to), 0)
  const ids = new Set(accounts.map((a) => a.id))
  const byDay = new Map<ISODate, Cents>()
  for (const t of txs) if (ids.has(t.accountId) && t.date > from && t.date <= to) byDay.set(t.date, (byDay.get(t.date) ?? 0) + t.amount)
  let bal = end
  const days = daysBetween(from, to)
  const tmp: { date: ISODate; balance: Cents }[] = []
  for (let i = days; i >= 0; i--) {
    const d = addDays(from, i)
    tmp.push({ date: d, balance: bal })
    bal -= byDay.get(d) ?? 0
  }
  for (let i = tmp.length - 1; i >= 0; i--) out.push(tmp[i])
  return out
}

// ---------- Lohn ----------

export interface Payday {
  last?: ISODate
  next: ISODate
  amount?: Cents
  counterparty?: string
  detected: boolean
}

export function detectPayday(txs: Transaction[], cats: Map<string, Category>, today: ISODate, text?: string): Payday {
  let income = txs.filter((t) => t.amount > 30000 && !t.transfer && !t.ignored && t.date <= today)
  if (text) income = income.filter((t) => `${t.counterparty} ${t.purpose}`.toLowerCase().includes(text.toLowerCase()))
  const lohn = income.filter((t) => t.categoryId === 'lohn' || /lohn|gehalt|bezüge/i.test(t.purpose))
  let pool = lohn
  if (pool.length < 2) {
    const groups = groupBy(income, (t) => merchantKey(t.counterparty))
    let best: Transaction[] = []
    for (const g of groups.values()) {
      const months = new Set(g.map((t) => monthKey(t.date)))
      if (months.size >= 2 && g.reduce((s, t) => s + t.amount, 0) > best.reduce((s, t) => s + t.amount, 0)) best = g
    }
    pool = best
  }
  void cats
  if (pool.length === 0) return { next: endOfMonth(today), detected: false }
  pool.sort((a, b) => a.date.localeCompare(b.date))
  const last = pool[pool.length - 1]
  const days = pool.slice(-6).map((t) => parseDate(t.date).getDate())
  const typical = median(days)
  let next = withDay(addMonths(last.date.slice(0, 8) + '01', 1), typical)
  next = previousWorkday(next)
  // Lohn bereits zu spät? Dann ab morgen erwarten
  if (next <= today) next = addDays(today, 1)
  return { last: last.date, next, amount: last.amount, counterparty: last.counterparty, detected: true }
}

function withDay(monthStart: ISODate, day: number) {
  const d = parseDate(monthStart)
  const lastDay = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
  d.setDate(Math.min(Math.round(day), lastDay))
  return toISO(d)
}

function previousWorkday(d: ISODate) {
  const x = parseDate(d)
  while (x.getDay() === 0 || x.getDay() === 6) x.setDate(x.getDate() - 1)
  return toISO(x)
}

// ---------- Verträge & Abos ----------

export type Rhythm = 'weekly' | 'monthly' | 'quarterly' | 'halfyearly' | 'yearly'

export const RHYTHM_LABEL: Record<Rhythm, string> = {
  weekly: 'wöchentlich',
  monthly: 'monatlich',
  quarterly: 'vierteljährlich',
  halfyearly: 'halbjährlich',
  yearly: 'jährlich',
}

const RHYTHMS: { r: Rhythm; min: number; max: number; months: number; perYear: number }[] = [
  { r: 'weekly', min: 5, max: 9, months: 0, perYear: 52 },
  { r: 'monthly', min: 25, max: 36, months: 1, perYear: 12 },
  { r: 'quarterly', min: 80, max: 100, months: 3, perYear: 4 },
  { r: 'halfyearly', min: 170, max: 195, months: 6, perYear: 2 },
  { r: 'yearly', min: 345, max: 385, months: 12, perYear: 1 },
]

export interface Contract {
  key: string
  name: string
  rhythm: Rhythm
  amount: Cents
  perMonth: Cents
  perYear: Cents
  next: ISODate
  last: ISODate
  first: ISODate
  payments: Transaction[]
  priceChanges: { date: ISODate; from: Cents; to: Cents }[]
  status: ContractStatus
  autoEnded: boolean
  categoryId: string | null
  accountId: string
  override?: ContractOverride
  saving: boolean
}

export function detectRecurring(
  txs: Transaction[],
  cats: Map<string, Category>,
  overrides: ContractOverride[],
  today: ISODate,
  opts: { savings?: boolean } = {},
): Contract[] {
  const out: Contract[] = []
  const pool = txs.filter((t) => {
    if (t.amount >= 0 || t.ignored || t.date > today) return false
    const kind = kindOf(t.categoryId, cats, t.amount)
    if (opts.savings) return kind === 'saving' || (t.transfer && t.counterIban)
    return !t.transfer && kind !== 'saving' && kind !== 'neutral'
  })
  const groups = groupBy(pool, (t) => (opts.savings ? 'S:' : '') + merchantKey(t.counterparty) + '|' + t.accountId)
  for (const [key, list] of groups) {
    list.sort((a, b) => a.date.localeCompare(b.date))
    if (list.length < 2) continue
    // Mehrere Zahlungen am selben Tag/innerhalb 3 Tagen zusammenfassen (z. B. Splits)
    const gaps: number[] = []
    for (let i = 1; i < list.length; i++) gaps.push(daysBetween(list[i - 1].date, list[i].date))
    const g = median(gaps)
    const rh = RHYTHMS.find((x) => g >= x.min && g <= x.max)
    if (!rh) continue
    const minCount = rh.r === 'yearly' || rh.r === 'halfyearly' ? 2 : 3
    // nur der zusammenhängende jüngste Teil zählt
    const amounts = list.map((t) => -t.amount)
    const med = median(amounts.slice(-4))
    const okAmounts = amounts.filter((a) => Math.abs(a - med) <= Math.max(med * 0.3, 200)).length
    const okGaps = gaps.filter((x) => x >= rh.min && x <= rh.max).length
    if (list.length < minCount) continue
    if (okAmounts / amounts.length < 0.7 || okGaps / gaps.length < 0.6) continue
    // Wöchentliche Ausgaben beim Supermarkt sind keine Verträge
    if (rh.r === 'weekly' && okAmounts / amounts.length < 0.95) continue

    const last = list[list.length - 1]
    const first = list[0]
    let next = rh.months ? addMonths(last.date, rh.months) : addDays(last.date, 7)
    const interval = rh.months ? rh.months * 30.4 : 7
    const overdue = daysBetween(next, today)
    const autoEnded = overdue > Math.max(interval * 0.5, 10)
    while (next < today && !autoEnded) next = rh.months ? addMonths(next, rh.months) : addDays(next, 7)
    const priceChanges: Contract['priceChanges'] = []
    for (let i = 1; i < list.length; i++) {
      const a = -list[i - 1].amount
      const b = -list[i].amount
      if (Math.abs(b - a) > Math.max(a * 0.02, 50) && Math.abs(b - a) < a * 0.5) priceChanges.push({ date: list[i].date, from: a, to: b })
    }
    const ckey = key
    const ov = overrides.find((o) => o.key === ckey)
    const amount = -last.amount
    const status: ContractStatus = ov?.status ?? (autoEnded ? 'ended' : 'active')
    out.push({
      key: ckey,
      name: ov?.name ?? prettyName(last.counterparty),
      rhythm: rh.r,
      amount,
      perMonth: Math.round((amount * rh.perYear) / 12),
      perYear: amount * rh.perYear,
      next,
      last: last.date,
      first: first.date,
      payments: list,
      priceChanges,
      status,
      autoEnded,
      categoryId: last.categoryId,
      accountId: last.accountId,
      override: ov,
      saving: !!opts.savings,
    })
  }
  return out.sort((a, b) => b.perMonth - a.perMonth)
}

export function prettyName(s: string) {
  const t = s.replace(/\s+/g, ' ').trim()
  const cut = t.split(/ (?:gmbh|ag|se|sarl|s\.a\.|ltd|inc|europe)\b/i)[0]
  return cut.length > 2 ? cut : t
}

export interface Occurrence {
  date: ISODate
  name: string
  amount: Cents
  kind: 'contract' | 'planned' | 'card' | 'saving' | 'payday'
  ref?: string
}

export function contractOccurrences(c: Contract, from: ISODate, to: ISODate): Occurrence[] {
  if (c.status !== 'active') return []
  const r = RHYTHMS.find((x) => x.r === c.rhythm)!
  const out: Occurrence[] = []
  let d = c.next
  let guard = 0
  while (d <= to && guard++ < 60) {
    if (d > from) out.push({ date: d, name: c.name, amount: c.amount, kind: c.saving ? 'saving' : 'contract', ref: c.key })
    d = r.months ? addMonths(d, r.months) : addDays(d, 7)
  }
  return out
}

// ---------- Frei bis zum Lohn ----------

export interface FreeUntilPayday {
  balance: Cents
  payday: Payday
  until: ISODate
  daysLeft: number
  upcoming: Occurrence[]
  sumContracts: Cents
  sumPlanned: Cents
  sumCard: Cents
  sumSavings: Cents
  free: Cents
  perDay: Cents
  cycleStart: ISODate
}

export function freeUntilPayday(data: FinanceData, txs: Transaction[], contracts: Contract[], savings: Contract[], today: ISODate): FreeUntilPayday {
  const cats = catMap(data.categories)
  const payday = detectPayday(txs, cats, today, data.settings.paydayText)
  const until = payday.next
  const giro = liquidAccounts(data.accounts)
  const giroIds = new Set(giro.map((a) => a.id))
  const balance = giro.reduce((s, a) => s + accountBalance(a, txs, today), 0)
  const end = addDays(until, -1)
  const upcoming: Occurrence[] = []
  for (const c of contracts) if (giroIds.has(c.accountId)) upcoming.push(...contractOccurrences(c, today, end))
  const sumContracts = upcoming.reduce((s, o) => s + o.amount, 0)
  const planned = data.planned.filter((p) => !p.doneBy && p.date <= end)
  const plannedOcc: Occurrence[] = planned.map((p) => ({ date: p.date < today ? today : p.date, name: p.name, amount: p.amount, kind: 'planned', ref: p.id }))
  const cards = data.creditCards.filter((c) => !c.doneBy)
  const cardOcc: Occurrence[] = cards.map((c) => ({ date: c.dueDate < today ? today : c.dueDate, name: 'Kreditkarte', amount: c.amount, kind: 'card', ref: c.id }))
  const savOcc: Occurrence[] = []
  for (const s of savings) if (giroIds.has(s.accountId)) savOcc.push(...contractOccurrences(s, today, end))
  if (!savings.length && data.settings.savingsRate) {
    savOcc.push({ date: end, name: 'Sparrate', amount: data.settings.savingsRate, kind: 'saving' })
  }
  const all = [...upcoming, ...plannedOcc, ...cardOcc, ...savOcc].sort((a, b) => a.date.localeCompare(b.date))
  const sumPlanned = plannedOcc.reduce((s, o) => s + o.amount, 0)
  const sumCard = cardOcc.reduce((s, o) => s + o.amount, 0)
  const sumSavings = savOcc.reduce((s, o) => s + o.amount, 0)
  const free = balance - sumContracts - sumPlanned - sumCard - sumSavings
  const daysLeft = Math.max(1, daysBetween(today, until))
  return {
    balance,
    payday,
    until,
    daysLeft,
    upcoming: all,
    sumContracts,
    sumPlanned,
    sumCard,
    sumSavings,
    free,
    perDay: Math.floor(free / daysLeft),
    cycleStart: payday.last ?? today.slice(0, 8) + '01',
  }
}

// ---------- Tempo ----------

export interface Pace {
  spent: Cents
  perDay: Cents
  usualPerDay: Cents
  pctUsed: number
  pctTime: number
  status: 'ok' | 'more' | 'fast'
  label: string
}

/** Alltagsausgaben = Ausgaben ohne Fixkosten-Kategorien und ohne erkannte Verträge */
export function discretionary(txs: Transaction[], cats: Map<string, Category>, contractTxIds: Set<string>, from: ISODate, to: ISODate) {
  let sum = 0
  for (const t of txs) {
    if (!countable(t) || t.date < from || t.date > to || contractTxIds.has(t.id)) continue
    for (const p of parts(t)) {
      if (p.amount >= 0) continue
      const c = p.categoryId ? cats.get(p.categoryId) : undefined
      if (c && (c.kind !== 'expense' || c.fixed)) continue
      sum += -p.amount
    }
  }
  return sum
}

export function pace(txs: Transaction[], cats: Map<string, Category>, contracts: Contract[], f: FreeUntilPayday, today: ISODate): Pace {
  const ids = new Set(contracts.flatMap((c) => c.payments.map((p) => p.id)))
  const start = f.cycleStart
  const elapsed = Math.max(1, daysBetween(start, today) + 1)
  const spent = discretionary(txs, cats, ids, addDays(start, 1), today)
  const perDay = Math.round(spent / elapsed)
  // üblich: Ø der letzten 90 Tage vor diesem Zyklus
  const prevFrom = addDays(start, -90)
  const prev = discretionary(txs, cats, ids, prevFrom, start)
  const usualPerDay = Math.round(prev / 90)
  const cycleLen = Math.max(elapsed, daysBetween(start, f.until))
  const pctTime = elapsed / cycleLen
  const room = spent + Math.max(0, f.free)
  const pctUsed = room > 0 ? spent / room : 1
  let status: Pace['status'] = 'ok'
  if (pctUsed > pctTime + 0.07) status = 'fast'
  else if (usualPerDay > 0 && perDay > usualPerDay * 1.15) status = 'more'
  const label = status === 'ok' ? 'Im Plan' : status === 'more' ? 'Im Plan, aber mehr als sonst' : 'Schneller als dein Spielraum'
  return { spent, perDay, usualPerDay, pctUsed, pctTime, status, label }
}

// ---------- Prognose ----------

export interface ForecastPoint {
  date: ISODate
  actual?: Cents
  forecast?: Cents
}

export function forecast(data: FinanceData, txs: Transaction[], f: FreeUntilPayday, p: Pace, today: ISODate): ForecastPoint[] {
  const giro = liquidAccounts(data.accounts)
  const start = f.cycleStart
  const actual = dailyBalances(giro, txs, start, today)
  const pts: ForecastPoint[] = actual.map((a) => ({ date: a.date, actual: a.balance }))
  const end = addDays(f.until, -1)
  const daily = p.usualPerDay > 0 ? Math.round((p.perDay + p.usualPerDay) / 2) : p.perDay
  let bal = f.balance
  const byDay = new Map<ISODate, Cents>()
  for (const o of f.upcoming) byDay.set(o.date, (byDay.get(o.date) ?? 0) + o.amount)
  if (pts.length) pts[pts.length - 1].forecast = bal
  for (let d = addDays(today, 1); d <= end; d = addDays(d, 1)) {
    bal -= daily + (byDay.get(d) ?? 0)
    pts.push({ date: d, forecast: bal })
  }
  return pts
}

// ---------- Kategorien / Geldfluss ----------

export interface CatTotal {
  categoryId: string | null
  amount: Cents
  count: number
}

export function categoryTotals(txs: Transaction[], cats: Map<string, Category>, from: ISODate, to: ISODate, kind: 'expense' | 'income' | 'saving' = 'expense') {
  const map = new Map<string | null, CatTotal>()
  for (const t of txs) {
    if (!countable(t) || t.date < from || t.date > to) continue
    for (const p of parts(t)) {
      const k = kindOf(p.categoryId, cats, p.amount)
      if (k !== kind) continue
      const v = kind === 'income' ? p.amount : -p.amount
      const e = map.get(p.categoryId) ?? { categoryId: p.categoryId, amount: 0, count: 0 }
      e.amount += v
      e.count++
      map.set(p.categoryId, e)
    }
  }
  return [...map.values()].filter((x) => x.amount !== 0).sort((a, b) => b.amount - a.amount)
}

export interface FlowSummary {
  income: Cents
  expenses: Cents
  savings: Cents
  net: Cents
  savingsRate: number
}

export function flowSummary(txs: Transaction[], cats: Map<string, Category>, from: ISODate, to: ISODate): FlowSummary {
  const inc = categoryTotals(txs, cats, from, to, 'income').reduce((s, c) => s + c.amount, 0)
  const exp = categoryTotals(txs, cats, from, to, 'expense').reduce((s, c) => s + c.amount, 0)
  const sav = categoryTotals(txs, cats, from, to, 'saving').reduce((s, c) => s + c.amount, 0)
  return { income: inc, expenses: exp, savings: sav, net: inc - exp - sav, savingsRate: inc > 0 ? (sav + Math.max(0, inc - exp - sav)) / inc : 0 }
}

export function monthlySeries(txs: Transaction[], cats: Map<string, Category>, months: string[], pick: (t: Transaction, p: { categoryId: string | null; amount: Cents }) => Cents) {
  const map = new Map(months.map((m) => [m, 0]))
  for (const t of txs) {
    if (!countable(t)) continue
    const m = monthKey(t.date)
    if (!map.has(m)) continue
    for (const p of parts(t)) map.set(m, map.get(m)! + pick(t, p))
  }
  void cats
  return months.map((m) => ({ month: m, value: map.get(m)! }))
}

export function lastMonths(today: ISODate, n: number): string[] {
  const out: string[] = []
  for (let i = n - 1; i >= 0; i--) out.push(monthKey(addMonths(today.slice(0, 8) + '01', -i)))
  return out
}

export function merchantRanking(txs: Transaction[], cats: Map<string, Category>, from: ISODate, to: ISODate) {
  const map = new Map<string, { name: string; amount: Cents; count: number }>()
  let total = 0
  for (const t of txs) {
    if (!countable(t) || t.date < from || t.date > to || t.amount >= 0) continue
    if (kindOf(t.categoryId, cats, t.amount) !== 'expense') continue
    const k = merchantKey(t.counterparty) || t.counterparty
    const e = map.get(k) ?? { name: prettyName(t.counterparty), amount: 0, count: 0 }
    e.amount += -t.amount
    e.count++
    total += -t.amount
    map.set(k, e)
  }
  return [...map.values()].sort((a, b) => b.amount - a.amount).map((m) => ({ ...m, share: total ? m.amount / total : 0 }))
}

export function dailySpend(txs: Transaction[], cats: Map<string, Category>, from: ISODate, to: ISODate) {
  const map = new Map<ISODate, Cents>()
  for (const t of txs) {
    if (!countable(t) || t.date < from || t.date > to) continue
    for (const p of parts(t)) if (p.amount < 0 && kindOf(p.categoryId, cats, p.amount) === 'expense') map.set(t.date, (map.get(t.date) ?? 0) - p.amount)
  }
  return map
}

// ---------- Budgets ----------

export interface BudgetState {
  categoryId: string
  budget: Cents
  spent: Cents
  pct: number
  expectedPct: number
  status: 'ok' | 'fast' | 'over'
  sentence: string
}

export function budgetStates(data: FinanceData, txs: Transaction[], month: string, today: ISODate): BudgetState[] {
  const cats = catMap(data.categories)
  const from = month + '-01'
  const to = endOfMonth(from)
  const totals = new Map(categoryTotals(txs, cats, from, to).map((c) => [c.categoryId, c.amount]))
  const daysInMonth = daysBetween(from, to) + 1
  const isCurrent = today >= from && today <= to
  const day = isCurrent ? daysBetween(from, today) + 1 : today > to ? daysInMonth : 0
  const expectedPct = day / daysInMonth
  const left = daysInMonth - day
  return data.budgets
    .map((b) => {
      const spent = totals.get(b.categoryId) ?? 0
      const pct = b.amount ? spent / b.amount : 0
      const status: BudgetState['status'] = pct > 1 ? 'over' : pct > expectedPct + 0.1 ? 'fast' : 'ok'
      const rest = b.amount - spent
      const sentence =
        rest < 0
          ? `${fmtShort(-rest)} drüber`
          : isCurrent
            ? `noch ${fmtShort(rest)} für ${left} ${left === 1 ? 'Tag' : 'Tage'}`
            : `${fmtShort(rest)} übrig`
      return { categoryId: b.categoryId, budget: b.amount, spent, pct, expectedPct, status, sentence }
    })
    .sort((a, b) => b.pct - b.expectedPct - (a.pct - a.expectedPct))
}

function fmtShort(c: Cents) {
  return `${Math.round(c / 100).toLocaleString('de-DE')} €`
}

export function budgetSuggestions(data: FinanceData, txs: Transaction[], today: ISODate) {
  const cats = catMap(data.categories)
  const months = lastMonths(addMonths(today, -1), 6)
  const from = months[0] + '-01'
  const to = endOfMonth(months[months.length - 1] + '-01')
  return categoryTotals(txs, cats, from, to).map((c) => ({ categoryId: c.categoryId, avg: Math.round(c.amount / 6 / 500) * 500 }))
}

// ---------- Auffälligkeiten ----------

export interface Anomaly {
  kind: 'high' | 'new' | 'price' | 'double'
  title: string
  detail: string
  date: ISODate
  query: string
}

export function anomalies(txs: Transaction[], cats: Map<string, Category>, contracts: Contract[], today: ISODate): Anomaly[] {
  const out: Anomaly[] = []
  const from = addDays(today, -35)
  const exp = txs.filter((t) => countable(t) && t.amount < 0 && kindOf(t.categoryId, cats, t.amount) === 'expense')
  const byMerchant = groupBy(exp, (t) => merchantKey(t.counterparty))
  for (const [, list] of byMerchant) {
    const recent = list.filter((t) => t.date >= from)
    const older = list.filter((t) => t.date < from)
    if (older.length < 3) continue
    const med = median(older.map((t) => -t.amount))
    for (const t of recent) {
      if (-t.amount > med * 2.5 && -t.amount > 3000) {
        out.push({
          kind: 'high',
          title: `Ungewöhnlich hoch bei ${prettyName(t.counterparty)}`,
          detail: `${eurS(-t.amount)} statt üblich ~${eurS(med)}`,
          date: t.date,
          query: `händler:"${prettyName(t.counterparty)}"`,
        })
      }
    }
  }
  for (const c of contracts) {
    if (c.status !== 'active') continue
    if (daysBetween(c.first, today) < 100 && c.rhythm === 'monthly') {
      out.push({ kind: 'new', title: `Neues Abo: ${c.name}`, detail: `${eurS(c.amount)} ${RHYTHM_LABEL[c.rhythm]}`, date: c.first, query: `händler:"${c.name}"` })
    }
    const pc = c.priceChanges[c.priceChanges.length - 1]
    if (pc && pc.date >= from && pc.to > pc.from) {
      out.push({ kind: 'price', title: `Preiserhöhung: ${c.name}`, detail: `${eurS(pc.from)} → ${eurS(pc.to)}`, date: pc.date, query: `händler:"${c.name}"` })
    }
  }
  const recent = exp.filter((t) => t.date >= from).sort((a, b) => a.date.localeCompare(b.date))
  for (let i = 0; i < recent.length; i++) {
    for (let j = i + 1; j < recent.length && daysBetween(recent[i].date, recent[j].date) <= 2; j++) {
      const a = recent[i]
      const b = recent[j]
      if (a.amount === b.amount && merchantKey(a.counterparty) === merchantKey(b.counterparty) && -a.amount >= 500 && a.purpose === b.purpose) {
        out.push({ kind: 'double', title: `Doppelt abgebucht? ${prettyName(a.counterparty)}`, detail: `2× ${eurS(-a.amount)}`, date: b.date, query: `händler:"${prettyName(a.counterparty)}" betrag=${(-a.amount / 100).toFixed(2)}` })
      }
    }
  }
  return out.sort((a, b) => b.date.localeCompare(a.date))
}

function eurS(c: Cents) {
  return (c / 100).toLocaleString('de-DE', { style: 'currency', currency: 'EUR' })
}

// ---------- Automatisch erledigen ----------

/** Geplante Ausgaben und Kreditkarten-Einträge werden erledigt, sobald eine passende Abbuchung kommt. */
export function autoResolve(data: FinanceData, txs: Transaction[]): Pick<FinanceData, 'planned' | 'creditCards'> | null {
  let changed = false
  const used = new Set([...data.planned.map((p) => p.doneBy), ...data.creditCards.map((c) => c.doneBy)].filter(Boolean))
  const planned = data.planned.map((p) => {
    if (p.doneBy) return p
    const name = p.name.toLowerCase()
    const hit = txs.find(
      (t) =>
        !used.has(t.id) &&
        t.amount < 0 &&
        Math.abs(-t.amount - p.amount) <= Math.max(p.amount * 0.15, 500) &&
        Math.abs(daysBetween(p.date, t.date)) <= 10 &&
        (`${t.counterparty} ${t.purpose}`.toLowerCase().includes(name.split(' ')[0]) || Math.abs(-t.amount - p.amount) <= 100),
    )
    if (!hit) return p
    used.add(hit.id)
    changed = true
    return { ...p, doneBy: hit.id, doneAt: hit.date }
  })
  const creditCards = data.creditCards.map((c) => {
    if (c.doneBy) return c
    const hit = txs.find(
      (t) =>
        !used.has(t.id) &&
        t.amount < 0 &&
        /kreditkarte|visa|mastercard|card/i.test(`${t.counterparty} ${t.purpose}`) &&
        Math.abs(daysBetween(c.dueDate, t.date)) <= 10,
    )
    if (!hit) return c
    used.add(hit.id)
    changed = true
    return { ...c, doneBy: hit.id, doneAt: hit.date }
  })
  return changed ? { planned, creditCards } : null
}

// ---------- Sparziele ----------

export interface GoalProgress {
  goal: SavingsGoal
  saved: Cents
  pct: number
  monthlyRate: Cents
  projectedDate?: ISODate
  months: { month: string; saved: Cents; target: Cents; ok: boolean }[]
  requiredMonthly: Cents
  onTrack: boolean
}

export function goalProgress(goal: SavingsGoal, txs: Transaction[], today: ISODate, rateOverride?: Cents): GoalProgress {
  const m = goal.match?.toLowerCase()
  const contrib = txs.filter((t) => {
    if (t.ignored) return false
    if (goal.accountId && t.accountId === goal.accountId) return true
    if (!m) return false
    return t.amount < 0 && `${t.counterparty} ${t.purpose} ${t.counterIban ?? ''}`.toLowerCase().includes(m)
  })
  const val = (t: Transaction) => (goal.accountId && t.accountId === goal.accountId ? t.amount : -t.amount)
  const saved = goal.startAmount + contrib.reduce((s, t) => s + val(t), 0)
  const months6 = lastMonths(today, 6)
  const perMonth = new Map<string, Cents>()
  for (const t of contrib) perMonth.set(monthKey(t.date), (perMonth.get(monthKey(t.date)) ?? 0) + val(t))
  const complete = months6.slice(0, -1)
  const detectedRate = complete.length ? Math.round(median(complete.map((x) => perMonth.get(x) ?? 0))) : 0
  const monthlyRate = rateOverride ?? detectedRate
  const remaining = Math.max(0, goal.target - saved)
  const monthsLeft = Math.max(1, monthsBetween(today, goal.date))
  const requiredMonthly = Math.ceil(remaining / monthsLeft)
  const projectedDate = remaining === 0 ? today : monthlyRate > 0 ? addMonths(today, Math.ceil(remaining / monthlyRate)) : undefined
  const months = months6.map((x) => ({ month: x, saved: perMonth.get(x) ?? 0, target: requiredMonthly, ok: (perMonth.get(x) ?? 0) >= requiredMonthly * 0.95 }))
  return {
    goal,
    saved,
    pct: goal.target ? Math.min(1, saved / goal.target) : 0,
    monthlyRate,
    projectedDate,
    months,
    requiredMonthly,
    onTrack: !!projectedDate && projectedDate <= goal.date,
  }
}

export function monthsBetween(a: ISODate, b: ISODate) {
  const x = parseDate(a)
  const y = parseDate(b)
  return (y.getFullYear() - x.getFullYear()) * 12 + (y.getMonth() - x.getMonth())
}

/** Annuitäten-Rate */
export function loanRate(principal: Cents, years: number, ratePa: number): Cents {
  const n = years * 12
  const i = ratePa / 12
  if (i === 0) return Math.round(principal / n)
  return Math.round((principal * i) / (1 - Math.pow(1 + i, -n)))
}

// ---------- Hilfen ----------

export function groupBy<T>(arr: T[], key: (t: T) => string) {
  const m = new Map<string, T[]>()
  for (const x of arr) {
    const k = key(x)
    const l = m.get(k)
    if (l) l.push(x)
    else m.set(k, [x])
  }
  return m
}

export function median(xs: number[]) {
  if (!xs.length) return 0
  const s = [...xs].sort((a, b) => a - b)
  const mid = s.length >> 1
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2
}
