import { describe, expect, it } from 'vitest'
import { parseAmount, parseCsvText, parseGermanDate, rowsToTransactions } from '@/lib/finance/csv'
import { buildDemoFinance } from '@/demo/finance'
import { anomalies, catMap, detectPayday, detectRecurring, freeUntilPayday, pace, loanRate, budgetStates } from '@/lib/finance/analytics'
import { buildFilter, tokenize } from '@/lib/finance/search'
import { planContributions, netWorthSeries } from '@/lib/finance/wealth'

const TODAY = '2026-12-08'

describe('CSV', () => {
  it('Beträge und Datum', () => {
    expect(parseAmount('-1.234,56')).toBe(-123456)
    expect(parseAmount('12,3')).toBe(1230)
    expect(parseAmount('45,00 €')).toBe(4500)
    expect(parseAmount('7,50-')).toBe(-750)
    expect(parseGermanDate('08.12.2026')).toBe('2026-12-08')
    expect(parseGermanDate('1.2.26')).toBe('2026-02-01')
  })
  it('VR-Banking Format', () => {
    const csv = [
      'Bezeichnung Auftragskonto;IBAN Auftragskonto;BIC Auftragskonto;Bankname Auftragskonto;Buchungstag;Valutadatum;Name Zahlungsbeteiligter;IBAN Zahlungsbeteiligter;BIC (SWIFT-Code) Zahlungsbeteiligter;Buchungstext;Verwendungszweck;Betrag;Waehrung;Saldo nach Buchung;Bemerkung;Kategorie;Steuerrelevant;Glaeubiger ID;Mandatsreferenz',
      'Girokonto;DE02720693290000123456;GENODEF1;VR-Bank;05.12.2026;05.12.2026;Netflix International B.V.;NL00XXX;;Lastschrift;Netflix Abo;-13,99;EUR;1.234,56;;;;;',
      'Girokonto;DE02720693290000123456;GENODEF1;VR-Bank;04.12.2026;04.12.2026;REWE Markt GmbH;;;Kartenzahlung;girocard;-23,40;EUR;1.248,55;;;;;',
    ].join('\n')
    const p = parseCsvText(csv)
    expect(p.format).toBe('VR-Banking')
    expect(p.complete).toBe(true)
    expect(p.ownIban).toBe('DE02720693290000123456')
    const { txs } = rowsToTransactions(p, p.mapping, 'a')
    expect(txs).toHaveLength(2)
    expect(txs[0]).toMatchObject({ date: '2026-12-05', amount: -1399, counterparty: 'Netflix International B.V.', balance: 123456 })
  })
  it('ING Format mit Metadaten', () => {
    const csv = [
      'Umsatzanzeige;Datei erstellt am: 08.12.2026',
      'IBAN;DE89 5001 0517 0000 0000 00',
      'Kontoname;Girokonto',
      '',
      'Buchung;Wertstellungsdatum;Auftraggeber/Empfänger;Buchungstext;Verwendungszweck;Saldo;Währung;Betrag;Währung',
      '03.12.2026;03.12.2026;Spotify AB;Lastschrift;Premium;500,00;EUR;-11,99;EUR',
    ].join('\n')
    const p = parseCsvText(csv)
    expect(p.format).toBe('ING')
    expect(p.ownIban).toBe('DE89500105170000000000')
    const { txs } = rowsToTransactions(p, p.mapping, 'a')
    expect(txs[0]).toMatchObject({ amount: -1199, counterparty: 'Spotify AB', balance: 50000 })
  })
  it('identische Zeilen bekommen unterschiedliche Hashes', () => {
    const csv = 'Buchungstag;Name Zahlungsbeteiligter;Verwendungszweck;Betrag\n01.12.2026;Aral;x;-10,00\n01.12.2026;Aral;x;-10,00'
    const p = parseCsvText(csv)
    const { txs } = rowsToTransactions(p, p.mapping, 'a')
    expect(new Set(txs.map((t) => t.hash)).size).toBe(2)
  })
})

describe('Analyse mit Beispieldaten', () => {
  const data = buildDemoFinance(TODAY)
  const cats = catMap(data.categories)
  const txs = data.transactions
  it('erkennt den Lohn', () => {
    const p = detectPayday(txs, cats, TODAY)
    expect(p.detected).toBe(true)
    expect(p.last).toBe('2026-11-27')
    expect(p.next).toBe('2026-12-25' > '2026-12-27' ? '' : '2026-12-25')
  })
  it('erkennt Verträge', () => {
    const c = detectRecurring(txs, cats, data.contracts, TODAY)
    const names = c.map((x) => x.name)
    expect(names.some((n) => n.startsWith('Netflix'))).toBe(true)
    expect(names.some((n) => n.startsWith('Spotify'))).toBe(true)
    expect(names.some((n) => n.startsWith('HUK'))).toBe(true)
    expect(names.some((n) => /rewe|aral/i.test(n))).toBe(false)
    const nf = c.find((x) => x.name.startsWith('Netflix'))!
    expect(nf.priceChanges.length).toBeGreaterThan(0)
    const huk = c.find((x) => x.name.startsWith('HUK'))!
    expect(huk.rhythm).toBe('quarterly')
  })
  it('Frei bis zum Lohn ist plausibel', () => {
    const contracts = detectRecurring(txs, cats, data.contracts, TODAY)
    const savings = detectRecurring(txs, cats, data.contracts, TODAY, { savings: true })
    const f = freeUntilPayday(data, txs, contracts, savings, TODAY)
    expect(f.balance).toBeGreaterThan(0)
    expect(f.upcoming.some((o) => o.name.startsWith('Netflix'))).toBe(true)
    expect(f.free).toBeLessThan(f.balance)
    const p = pace(txs, cats, contracts, f, TODAY)
    expect(p.spent).toBeGreaterThan(0)
    expect(['ok', 'more', 'fast']).toContain(p.status)
  })
  it('findet Auffälligkeiten', () => {
    const contracts = detectRecurring(txs, cats, data.contracts, TODAY)
    const a = anomalies(txs, cats, contracts, TODAY)
    expect(a.some((x) => x.kind === 'double')).toBe(true)
    expect(a.some((x) => x.kind === 'high')).toBe(true)
    expect(a.some((x) => x.kind === 'price')).toBe(true)
  })
  it('Budgets', () => {
    const b = budgetStates(data, txs, '2026-12', TODAY)
    expect(b).toHaveLength(6)
  })
  it('Sparplan zählt ab dem 3.', () => {
    const ing = data.assets[0]
    expect(planContributions(ing, txs, '2026-12-08').invested).toBe(45000)
    expect(planContributions(ing, [], '2026-12-02').invested).toBe(0)
    expect(planContributions(ing, [], '2027-01-03').invested).toBe(90000)
  })
  it('Nettovermögen', () => {
    const s = netWorthSeries(data, txs, TODAY, 6)
    expect(s).toHaveLength(6)
    expect(s[5].total).toBeGreaterThan(0)
  })
})

describe('Suche', () => {
  it('Tokens', () => {
    expect(tokenize('händler:"Netflix Int" betrag>10 rewe')).toEqual([
      { neg: false, key: 'händler', op: ':', value: 'Netflix Int' },
      { neg: false, key: 'betrag', op: '>', value: '10' },
      { neg: false, key: undefined, op: undefined, value: 'rewe' },
    ])
  })
  it('Filter', () => {
    const data = buildDemoFinance(TODAY)
    const f = buildFilter('händler:netflix betrag>13', data.categories, data.accounts)
    const hits = data.transactions.filter(f)
    expect(hits.length).toBeGreaterThan(0)
    expect(hits.every((t) => t.counterparty.startsWith('Netflix') && t.amount === -1399)).toBe(true)
    const u = data.transactions.filter(buildFilter('ist:unkategorisiert', data.categories, data.accounts))
    expect(u.length).toBeGreaterThan(0)
  })
})

describe('Kredit', () => {
  it('Annuität 23.000 € / 2 Jahre / 6 %', () => {
    expect(Math.round(loanRate(2300000, 2, 0.06) / 100)).toBe(1019)
  })
})
