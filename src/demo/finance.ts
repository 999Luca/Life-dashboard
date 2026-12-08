import { addDays, addMonths, parseDate, toISO } from '@/lib/format'
import { emptyFinance } from '@/lib/finance/defaults'
import { applyRules } from '@/lib/finance/rules'
import { txHash } from '@/lib/finance/csv'
import type { FinanceData, ISODate, Transaction } from '@/lib/finance/types'

/** Deterministischer Zufall, damit Beispieldaten stabil bleiben */
function rng(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const DEMO_GIRO_IBAN = 'DE02 7206 9329 0000 1234 56'

export function buildDemoFinance(today: ISODate): FinanceData {
  const r = rng(1702)
  const pick = <T,>(a: T[]) => a[Math.floor(r() * a.length)]
  const between = (a: number, b: number) => Math.round((a + r() * (b - a)) * 100)
  const data = emptyFinance()
  data.settings.demo = true
  const giro = { id: 'acc-giro', name: 'Girokonto', kind: 'giro' as const, iban: DEMO_GIRO_IBAN.replace(/\s/g, ''), bank: 'VR-Bank (Beispiel)', color: '#3b82f6' }
  data.accounts = [giro]

  const start = addMonths(today.slice(0, 8) + '01', -15)
  const raw: Omit<Transaction, 'id' | 'hash' | 'tags' | 'categoryId'>[] = []
  const add = (date: ISODate, amount: number, counterparty: string, purpose: string, bookingText = 'Lastschrift') => {
    if (date > today || date < start) return
    raw.push({ accountId: giro.id, date, amount, counterparty, purpose, bookingText })
  }
  const prevWorkday = (d: ISODate) => {
    const x = parseDate(d)
    while (x.getDay() === 0 || x.getDay() === 6) x.setDate(x.getDate() - 1)
    return toISO(x)
  }

  for (let m = start; m <= today; m = addMonths(m, 1)) {
    const y = m.slice(0, 4)
    const mo = Number(m.slice(5, 7))
    const d = (day: number) => m.slice(0, 8) + String(day).padStart(2, '0')
    // Lohn am 27. (vorheriger Werktag)
    const bonus = mo === 11 ? 115000 : 0
    add(prevWorkday(d(27)), 228400 + Math.round(r() * 3000) + bonus, 'Papierfabrik Palm GmbH & Co. KG', `LOHN/GEHALT ${String(mo).padStart(2, '0')}/${y}`, 'Gehalt/Rente')
    add(d(1), -20000, 'Eltern Kostgeld', 'Kostgeld Dauerauftrag', 'Dauerauftrag')
    add(d(1), -30000, 'VR Tagesgeld', 'Sparrate Tagesgeld', 'Dauerauftrag')
    add(d(2), -2499, 'FitX Deutschland GmbH', 'Mitgliedsbeitrag FitX', 'Lastschrift')
    add(d(5), -1500, 'congstar GmbH', 'Mobilfunk Rechnung', 'Lastschrift')
    const netflix = m >= addMonths(today.slice(0, 8) + '01', -1) ? -1399 : -1299
    add(d(12), netflix, 'Netflix International B.V.', 'Netflix Abo', 'Lastschrift')
    add(d(18), -1199, 'Spotify AB', 'Spotify Premium', 'Lastschrift')
    if ([1, 4, 7, 10].includes(mo)) add(d(1), -14230, 'HUK-Coburg Versicherung', 'Beitrag KFZ-Versicherung', 'Lastschrift')
    if (mo === 3) add(d(15), -9600, 'Bundeskasse Kfz-Steuer', 'Kraftfahrzeugsteuer', 'Lastschrift')
    if (mo === 6) add(d(9), -8990, 'Amazon Prime', 'Prime Mitgliedschaft jährlich', 'Lastschrift')
    if (mo === 2) add(d(20), -6000, 'DJK Nordhausen-Zipplingen e.V.', 'Mitgliedsbeitrag', 'Lastschrift')
    if (mo === 9) add(d(14), -2399, 'Apple Services', 'Hevy Pro Jahresabo', 'Lastschrift')
    if (m >= '2026-12-01') add(d(2), -45000, 'ING-DiBa AG', 'Sparplan Depot', 'Lastschrift')
    if (mo === 12) add(d(10), -6500, 'Amazon EU S.a.r.l.', 'Weihnachtsgeschenke', 'Lastschrift')
  }

  // Alltag
  for (let day = start; day <= today; day = addDays(day, 1)) {
    const wd = parseDate(day).getDay()
    if (r() < 0.28) add(day, -between(8, 48), pick(['REWE Markt GmbH', 'Lidl Dienstleistung', 'Kaufland Ellwangen', 'ALDI SÜD', 'EDEKA Scheuermann']), 'Kartenzahlung girocard', 'Kartenzahlung')
    if (r() < 0.17) add(day, -between(52, 78), pick(['ARAL Station Aalen', 'Shell Ellwangen', 'JET Tankstelle Nördlingen']), 'Kartenzahlung girocard', 'Kartenzahlung')
    if (r() < 0.2) add(day, -between(5, 17), pick(["McDonald's Aalen", 'Döner Haus Unterschneidheim', 'Bäckerei Mack', 'Subway Aalen']), 'Kartenzahlung girocard', 'Kartenzahlung')
    if ((wd === 5 || wd === 6) && r() < 0.35) add(day, -between(15, 55), pick(['Cineplex Aalen', 'Bar Rossi Ellwangen', 'Bowling Center Nördlingen']), 'Kartenzahlung', 'Kartenzahlung')
    if (r() < 0.05) add(day, -between(15, 85), pick(['Amazon EU S.a.r.l.', 'Zalando SE', 'Decathlon']), 'Bestellung', 'Lastschrift')
    if (r() < 0.035) add(day, -between(10, 25), 'Riot Games Ltd', 'RP Kauf', 'Lastschrift')
    if (r() < 0.02) add(day, -between(6, 30), 'Apotheke am Markt', 'Kartenzahlung', 'Kartenzahlung')
    if (r() < 0.025) add(day, -between(10, 40), 'PayPal Europe S.a.r.l.', `PP.${Math.floor(r() * 9000 + 1000)} Einkauf`, 'Lastschrift')
    if (r() < 0.012) add(day, between(10, 60), pick(['Max K.', 'Tim S.', 'Jonas B.']), 'Geld zurück', 'Gutschrift')
  }
  // Auffälligkeiten für die Demo
  add(addDays(today, -6), -18900, 'Amazon EU S.a.r.l.', 'Bestellung Monitor', 'Lastschrift')
  add(addDays(today, -3), -6420, 'ARAL Station Aalen', 'Kartenzahlung girocard', 'Kartenzahlung')
  add(addDays(today, -3), -6420, 'ARAL Station Aalen', 'Kartenzahlung girocard', 'Kartenzahlung')
  add(addDays(today, -9), -2490, 'Unbekannt Überweisung', 'Rechnung 4711', 'Überweisung')

  raw.sort((a, b) => a.date.localeCompare(b.date))
  let bal = 124000
  const seen = new Map<string, number>()
  const txs: Transaction[] = raw.map((t, i) => {
    bal += t.amount
    const base = txHash(t.accountId, t.date, t.amount, t.counterparty, t.purpose)
    const occ = (seen.get(base) ?? 0) + 1
    seen.set(base, occ)
    return { ...t, id: `demo-${i}`, balance: bal, tags: [], categoryId: null, hash: occ > 1 ? `${base}#${occ}` : base, importId: 'demo' }
  })

  data.rules = [
    ...data.rules,
    { id: 'rule-kostgeld', name: 'Kostgeld', enabled: true, conditions: [{ field: 'counterparty', op: 'contains', value: 'kostgeld' }], actions: [{ type: 'category', value: 'wohnen' }] },
    { id: 'rule-tagesgeld', name: 'Sparrate', enabled: true, conditions: [{ field: 'counterparty', op: 'contains', value: 'tagesgeld' }], actions: [{ type: 'category', value: 'sparen' }] },
    { id: 'rule-fitx', name: 'Gym', enabled: true, conditions: [{ field: 'counterparty', op: 'regex', value: 'fitx|djk|apple services' }], actions: [{ type: 'category', value: 'sport' }] },
    { id: 'rule-handy', name: 'Handy', enabled: true, conditions: [{ field: 'counterparty', op: 'contains', value: 'congstar' }], actions: [{ type: 'category', value: 'handy' }] },
    { id: 'rule-amazon', name: 'Online-Shopping', enabled: true, conditions: [{ field: 'counterparty', op: 'regex', value: 'amazon eu|zalando|decathlon' }], actions: [{ type: 'category', value: 'shopping' }] },
    { id: 'rule-prime', name: 'Prime', enabled: true, conditions: [{ field: 'counterparty', op: 'equals', value: 'amazon prime' }], actions: [{ type: 'category', value: 'abos' }] },
    { id: 'rule-freizeit', name: 'Ausgehen', enabled: true, conditions: [{ field: 'counterparty', op: 'regex', value: 'cineplex|bar |bowling' }], actions: [{ type: 'category', value: 'freizeit' }] },
    { id: 'rule-bäcker', name: 'Bäcker', enabled: true, conditions: [{ field: 'counterparty', op: 'regex', value: 'bäckerei|baeckerei' }], actions: [{ type: 'category', value: 'essen' }] },
    { id: 'rule-apotheke', name: 'Apotheke', enabled: true, conditions: [{ field: 'counterparty', op: 'contains', value: 'apotheke' }], actions: [{ type: 'category', value: 'gesundheit' }] },
    { id: 'rule-steuer', name: 'Kfz-Steuer', enabled: true, conditions: [{ field: 'counterparty', op: 'contains', value: 'bundeskasse' }], actions: [{ type: 'category', value: 'tanken' }] },
  ]
  // Prime vor Amazon-Shopping einsortieren
  const prime = data.rules.findIndex((x) => x.id === 'rule-prime')
  const [pr] = data.rules.splice(prime, 1)
  data.rules.unshift(pr)
  data.transactions = applyRules(txs, data.rules, data.accounts)

  data.budgets = [
    { categoryId: 'lebensmittel', amount: 25000 },
    { categoryId: 'tanken', amount: 30000 },
    { categoryId: 'essen', amount: 12000 },
    { categoryId: 'shopping', amount: 10000 },
    { categoryId: 'freizeit', amount: 10000 },
    { categoryId: 'gaming', amount: 3000 },
  ]
  data.contracts = [
    { key: 'netflix international b v|acc-giro', status: 'active', endDate: addDays(today, 20), noticeDays: 0, remindDays: 30 },
  ]
  data.planned = [{ id: 'plan-1', name: 'Weihnachtsgeschenke', amount: 15000, date: addDays(today, 10) }]
  data.creditCards = []
  data.goals = [
    {
      id: 'goal-auto',
      name: 'Auto-Anzahlung G20',
      target: 1500000,
      date: '2028-06-30',
      match: 'tagesgeld',
      startAmount: 250000,
      color: '#3b82f6',
      loan: { price: 3800000, years: 2, rate: 0.06 },
    },
    {
      id: 'goal-tr',
      name: 'Trade Republic Depot',
      target: 1200000,
      date: '2027-12-31',
      match: 'trade republic',
      startAmount: 0,
      color: '#a855f7',
    },
  ]
  data.assets = [
    {
      id: 'asset-ing',
      name: 'ING Depot (ETF-Sparplan)',
      kind: 'depot',
      values: [],
      planMatch: 'ing-diba',
      planStart: '2026-12-01',
      planDay: 3,
      etfs: [
        { isin: 'IE00B4L5Y983', name: 'MSCI World (ISIN prüfen)', monthly: 30000 },
        { isin: 'IE00BKM4GZ66', name: 'Emerging Markets (ISIN prüfen)', monthly: 5000 },
        { isin: 'IE00B3WJKG14', name: 'iShares S&P 500 Information Technology', monthly: 10000 },
      ],
    },
    {
      id: 'asset-tg',
      name: 'Tagesgeld',
      kind: 'tagesgeld',
      values: [{ date: start, value: 250000 }],
      planMatch: 'tagesgeld',
    },
  ]
  data.imports = [{ id: 'demo', fileName: 'Beispieldaten', format: 'Demo', accountId: giro.id, from: start, to: today, added: txs.length, duplicates: 0, at: new Date().toISOString() }]
  return data
}
