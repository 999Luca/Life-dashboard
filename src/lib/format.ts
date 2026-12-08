import type { Cents, ISODate } from './finance/types'

const eur = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR' })
const eur0 = new Intl.NumberFormat('de-DE', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 })
const num = new Intl.NumberFormat('de-DE')

export const fmtEur = (c: Cents) => eur.format(c / 100)
export const fmtEur0 = (c: Cents) => eur0.format(Math.round(c / 100))
export const fmtSigned = (c: Cents) => (c > 0 ? '+' : '') + eur.format(c / 100)
export const fmtNum = (n: number) => num.format(n)
export const fmtPct = (x: number, digits = 0) => `${(x * 100).toFixed(digits).replace('.', ',')} %`

export function parseDate(d: ISODate): Date {
  const [y, m, day] = d.split('-').map(Number)
  return new Date(y, m - 1, day)
}
export function toISO(d: Date): ISODate {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
export function todayISO(): ISODate {
  return toISO(new Date())
}
export function addDays(d: ISODate, n: number): ISODate {
  const x = parseDate(d)
  x.setDate(x.getDate() + n)
  return toISO(x)
}
export function addMonths(d: ISODate, n: number): ISODate {
  const x = parseDate(d)
  const day = x.getDate()
  x.setDate(1)
  x.setMonth(x.getMonth() + n)
  const last = new Date(x.getFullYear(), x.getMonth() + 1, 0).getDate()
  x.setDate(Math.min(day, last))
  return toISO(x)
}
export function daysBetween(a: ISODate, b: ISODate): number {
  return Math.round((parseDate(b).getTime() - parseDate(a).getTime()) / 86400000)
}
export function monthKey(d: ISODate) {
  return d.slice(0, 7)
}
export function startOfMonth(d: ISODate): ISODate {
  return d.slice(0, 8) + '01'
}
export function endOfMonth(d: ISODate): ISODate {
  const x = parseDate(d)
  return toISO(new Date(x.getFullYear(), x.getMonth() + 1, 0))
}

const dShort = new Intl.DateTimeFormat('de-DE', { day: '2-digit', month: '2-digit' })
const dLong = new Intl.DateTimeFormat('de-DE', { weekday: 'long', day: 'numeric', month: 'long' })
const dMed = new Intl.DateTimeFormat('de-DE', { day: 'numeric', month: 'short', year: 'numeric' })
const mLong = new Intl.DateTimeFormat('de-DE', { month: 'long', year: 'numeric' })
const mShort = new Intl.DateTimeFormat('de-DE', { month: 'short' })
const wd = new Intl.DateTimeFormat('de-DE', { weekday: 'short' })

export const fmtDayMonth = (d: ISODate) => dShort.format(parseDate(d))
export const fmtLongDate = (d: ISODate) => dLong.format(parseDate(d))
export const fmtMedDate = (d: ISODate) => dMed.format(parseDate(d))
export const fmtMonth = (d: ISODate) => mLong.format(parseDate(d.length === 7 ? d + '-01' : d))
export const fmtMonthShort = (d: ISODate) => mShort.format(parseDate(d.length === 7 ? d + '-01' : d)).replace('.', '')
export const fmtWeekday = (d: ISODate) => wd.format(parseDate(d)).replace('.', '')

/** „heute“, „gestern“, „vor 3 Tagen“, „vom 06.12.“ */
export function fmtDataAge(d: ISODate, today = todayISO()): string {
  const n = daysBetween(d, today)
  if (n <= 0) return 'Daten von heute'
  if (n === 1) return 'Daten von gestern'
  return `Daten vom ${fmtDayMonth(d)}`
}

export function relTime(iso: string | undefined): string {
  if (!iso) return 'nie'
  const diff = (Date.now() - new Date(iso).getTime()) / 1000
  if (diff < 90) return 'gerade eben'
  if (diff < 3600) return `vor ${Math.round(diff / 60)} Min.`
  if (diff < 86400) return `vor ${Math.round(diff / 3600)} Std.`
  return `Stand ${fmtDayMonth(iso.slice(0, 10))}`
}

export function cx(...c: (string | false | null | undefined)[]) {
  return c.filter(Boolean).join(' ')
}

export function uid(): string {
  return crypto.randomUUID()
}
