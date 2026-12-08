import Papa from 'papaparse'
import type { Cents, ISODate, Transaction } from './types'

export type MappedField =
  | 'date'
  | 'valueDate'
  | 'counterparty'
  | 'iban'
  | 'purpose'
  | 'bookingText'
  | 'amount'
  | 'balance'
  | 'debitCredit'
  | 'ownIban'

export type ColumnMapping = Partial<Record<MappedField, number>>

export const FIELD_LABELS: Record<MappedField, string> = {
  date: 'Buchungstag',
  valueDate: 'Valuta',
  counterparty: 'Name Zahlungsbeteiligter',
  iban: 'IBAN Zahlungsbeteiligter',
  purpose: 'Verwendungszweck',
  bookingText: 'Buchungstext',
  amount: 'Betrag',
  balance: 'Saldo nach Buchung',
  debitCredit: 'Soll/Haben (S/H)',
  ownIban: 'Eigene IBAN',
}

const ALIASES: Record<MappedField, string[]> = {
  date: ['buchungstag', 'buchung', 'buchungsdatum', 'datum', 'date', 'booking date'],
  valueDate: ['valutadatum', 'valuta', 'wertstellung', 'wertstellungsdatum', 'value date'],
  counterparty: [
    'name zahlungsbeteiligter',
    'auftraggeber/empfänger',
    'auftraggeber / begünstigter',
    'empfänger/zahlungspflichtiger',
    'zahlungsempfänger',
    'beguenstigter/zahlungspflichtiger',
    'begünstigter/zahlungspflichtiger',
    'name',
    'empfänger',
    'payee',
  ],
  iban: ['iban zahlungsbeteiligter', 'kontonummer/iban', 'iban', 'gegenkonto'],
  purpose: ['verwendungszweck', 'vorgang/verwendungszweck', 'purpose', 'beschreibung', 'description'],
  bookingText: ['buchungstext', 'umsatzart', 'vorgang'],
  amount: ['betrag', 'umsatz', 'betrag (eur)', 'amount', 'betrag in eur'],
  balance: ['saldo nach buchung', 'saldo', 'kontostand', 'balance'],
  debitCredit: ['soll/haben', 's/h'],
  ownIban: ['iban auftragskonto', 'auftragskonto'],
}

export interface ParsedCsv {
  format: string
  headerRow: number
  headers: string[]
  rows: string[][]
  mapping: ColumnMapping
  /** IBAN des eigenen Kontos, falls in Metadaten/Spalte gefunden */
  ownIban?: string
  complete: boolean
}

const norm = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').replace(/^﻿/, '').trim()

export function detectMapping(headers: string[]): ColumnMapping {
  const m: ColumnMapping = {}
  const h = headers.map(norm)
  const used = new Set<number>()
  // exakte Treffer zuerst, dann "enthält"
  for (const pass of ['exact', 'contains'] as const) {
    for (const field of Object.keys(ALIASES) as MappedField[]) {
      if (m[field] !== undefined) continue
      for (const alias of ALIASES[field]) {
        const idx = h.findIndex(
          (x, i) => !used.has(i) && (pass === 'exact' ? x === alias : x.includes(alias) && alias.length > 4),
        )
        if (idx >= 0) {
          m[field] = idx
          used.add(idx)
          break
        }
      }
    }
  }
  return m
}

export function parseCsvText(text: string, saved?: { headers: string[]; mapping: ColumnMapping }[]): ParsedCsv {
  const delimiter = guessDelimiter(text)
  const res = Papa.parse<string[]>(text.replace(/^﻿/, ''), { delimiter, skipEmptyLines: 'greedy' })
  const all = res.data.filter((r) => r.some((c) => c.trim() !== ''))
  // Header-Zeile finden: erste Zeile mit Datum- und Betrag-Spalte
  let headerRow = 0
  let best = -1
  for (let i = 0; i < Math.min(all.length, 40); i++) {
    const m = detectMapping(all[i])
    const score = (m.date !== undefined ? 2 : 0) + (m.amount !== undefined ? 2 : 0) + Object.keys(m).length * 0.1
    if (score > best) {
      best = score
      headerRow = i
    }
  }
  const headers = all[headerRow] ?? []
  const rows = all.slice(headerRow + 1).filter((r) => r.length >= Math.min(3, headers.length))
  let mapping = detectMapping(headers)
  const known = saved?.find((s) => s.headers.join('|') === headers.join('|'))
  if (known) mapping = known.mapping

  let ownIban: string | undefined
  for (const r of all.slice(0, headerRow)) {
    const j = r.findIndex((c) => /^iban$/i.test(c.trim()))
    if (j >= 0 && r[j + 1]) ownIban = r[j + 1].replace(/\s/g, '')
    const k = r.find((c) => /^[A-Z]{2}\d{2}[\dA-Z ]{12,}$/.test(c.trim()))
    if (!ownIban && k) ownIban = k.replace(/\s/g, '')
  }
  if (!ownIban && mapping.ownIban !== undefined && rows[0]) ownIban = rows[0][mapping.ownIban]?.replace(/\s/g, '')

  const hn = headers.map(norm).join('|')
  const format = hn.includes('name zahlungsbeteiligter')
    ? 'VR-Banking'
    : hn.includes('auftraggeber/empfänger') && hn.includes('wertstellungsdatum')
      ? 'ING'
      : hn.includes('umsatz') && hn.includes('soll/haben')
        ? 'VR (alt)'
        : known
          ? 'Gespeichertes Format'
          : 'Unbekannt'

  return {
    format,
    headerRow,
    headers,
    rows,
    mapping,
    ownIban,
    complete: mapping.date !== undefined && mapping.amount !== undefined,
  }
}

function guessDelimiter(text: string): string {
  const sample = text.slice(0, 4000)
  const counts = [';', ',', '\t'].map((d) => [d, sample.split(d).length] as const)
  counts.sort((a, b) => b[1] - a[1])
  return counts[0][0]
}

export function parseAmount(s: string | undefined): Cents | null {
  if (s == null) return null
  let t = s.replace(/[€\s ]|EUR/g, '').trim()
  if (!t) return null
  let neg = false
  if (t.endsWith('-')) {
    neg = true
    t = t.slice(0, -1)
  }
  if (t.startsWith('(') && t.endsWith(')')) {
    neg = true
    t = t.slice(1, -1)
  }
  if (/,\d{1,2}$/.test(t)) t = t.replace(/\./g, '').replace(',', '.')
  else if (/\.\d{1,2}$/.test(t)) t = t.replace(/,/g, '')
  else t = t.replace(/[.,]/g, '')
  const n = Number(t)
  if (!Number.isFinite(n)) return null
  return Math.round((neg ? -n : n) * 100)
}

export function parseGermanDate(s: string | undefined): ISODate | null {
  if (!s) return null
  const t = s.trim()
  let m = t.match(/^(\d{1,2})\.(\d{1,2})\.(\d{2,4})$/)
  if (m) {
    let y = Number(m[3])
    if (y < 100) y += 2000
    return `${y}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  }
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (m) return `${m[1]}-${m[2]}-${m[3]}`
  m = t.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`
  return null
}

export function txHash(accountId: string, date: string, amount: number, counterparty: string, purpose: string) {
  const n = (s: string) => s.toLowerCase().replace(/\s+/g, ' ').trim()
  return `${accountId}|${date}|${amount}|${n(counterparty).slice(0, 40)}|${n(purpose).slice(0, 80)}`
}

export interface RowsToTxResult {
  txs: Omit<Transaction, 'id' | 'importId' | 'categoryId' | 'tags'>[]
  errors: number
}

export function rowsToTransactions(parsed: ParsedCsv, mapping: ColumnMapping, accountId: string): RowsToTxResult {
  const out: RowsToTxResult['txs'] = []
  let errors = 0
  const seen = new Map<string, number>()
  for (const row of parsed.rows) {
    const get = (f: MappedField) => (mapping[f] !== undefined ? (row[mapping[f]!] ?? '').trim() : '')
    const date = parseGermanDate(get('date'))
    let amount = parseAmount(get('amount'))
    if (!date || amount === null) {
      errors++
      continue
    }
    const dc = get('debitCredit').toUpperCase()
    if (dc === 'S' && amount > 0) amount = -amount
    const counterparty = get('counterparty') || get('bookingText') || 'Unbekannt'
    const purpose = get('purpose')
    const raw: Record<string, string> = {}
    parsed.headers.forEach((h, i) => {
      if (row[i]) raw[h || `Spalte ${i + 1}`] = row[i]
    })
    const base = txHash(accountId, date, amount, counterparty, purpose)
    const occ = (seen.get(base) ?? 0) + 1
    seen.set(base, occ)
    out.push({
      accountId,
      date,
      valueDate: parseGermanDate(get('valueDate')) ?? undefined,
      amount,
      balance: parseAmount(get('balance')) ?? undefined,
      counterparty,
      counterIban: get('iban').replace(/\s/g, '') || undefined,
      purpose,
      bookingText: get('bookingText') || undefined,
      raw,
      hash: occ > 1 ? `${base}#${occ}` : base,
    })
  }
  return { txs: out, errors }
}
