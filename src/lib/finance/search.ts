import type { Account, Category, Transaction } from './types'

export interface SearchToken {
  key?: string
  op?: ':' | '>' | '<' | '='
  value: string
  neg?: boolean
}

export const SEARCH_HELP: { syntax: string; desc: string }[] = [
  { syntax: 'händler:"Netflix"', desc: 'Händler/Empfänger enthält' },
  { syntax: 'kategorie:Lebensmittel', desc: 'Kategorie (Name)' },
  { syntax: 'ist:unkategorisiert', desc: 'auch: ignoriert, umbuchung, einnahme, ausgabe, aufgeteilt' },
  { syntax: 'betrag>50', desc: 'Betrag größer/kleiner/gleich (betrag<10, betrag=9,99)' },
  { syntax: 'tag:urlaub', desc: 'Buchungen mit Tag' },
  { syntax: 'konto:Giro', desc: 'nur ein Konto' },
  { syntax: 'zweck:miete', desc: 'Verwendungszweck enthält' },
  { syntax: '-händler:amazon', desc: 'Minus davor schließt aus' },
]

export function tokenize(q: string): SearchToken[] {
  const out: SearchToken[] = []
  const re = /(-)?(?:([a-zäöü]+)([:><=]))?(?:"([^"]*)"|(\S+))/gi
  let m: RegExpExecArray | null
  while ((m = re.exec(q))) {
    const value = (m[4] ?? m[5] ?? '').trim()
    if (!value && !m[2]) continue
    out.push({ neg: !!m[1], key: m[2]?.toLowerCase(), op: m[3] as SearchToken['op'], value })
  }
  return out
}

export function buildFilter(q: string, cats: Category[], accounts: Account[]) {
  const tokens = tokenize(q)
  if (!tokens.length) return () => true
  const catByName = (v: string) => cats.filter((c) => c.name.toLowerCase().includes(v.toLowerCase())).map((c) => c.id)
  const preds = tokens.map((tk) => {
    const v = tk.value.toLowerCase()
    let p: (t: Transaction) => boolean
    switch (tk.key) {
      case 'händler':
      case 'haendler':
      case 'h':
        p = (t) => t.counterparty.toLowerCase().includes(v)
        break
      case 'zweck':
        p = (t) => t.purpose.toLowerCase().includes(v)
        break
      case 'kategorie':
      case 'kat': {
        const ids = new Set(catByName(v))
        p = (t) => (t.splits?.length ? t.splits.some((s) => s.categoryId && ids.has(s.categoryId)) : !!t.categoryId && ids.has(t.categoryId))
        break
      }
      case 'tag':
        p = (t) => t.tags.some((x) => x.toLowerCase().includes(v))
        break
      case 'konto': {
        const ids = new Set(accounts.filter((a) => a.name.toLowerCase().includes(v)).map((a) => a.id))
        p = (t) => ids.has(t.accountId)
        break
      }
      case 'ist':
        p = (t) => {
          switch (v) {
            case 'unkategorisiert':
              return !t.categoryId && !t.splits?.length && !t.ignored && !t.transfer
            case 'ignoriert':
              return !!t.ignored
            case 'umbuchung':
              return !!t.transfer
            case 'einnahme':
              return t.amount > 0
            case 'ausgabe':
              return t.amount < 0
            case 'aufgeteilt':
              return !!t.splits?.length
            default:
              return true
          }
        }
        break
      case 'betrag': {
        const n = Math.round(Number(tk.value.replace(',', '.')) * 100)
        p = (t) => {
          const a = Math.abs(t.amount)
          if (tk.op === '>') return a > n
          if (tk.op === '<') return a < n
          return a === n
        }
        break
      }
      case 'datum':
        p = (t) => t.date.startsWith(tk.value)
        break
      default: {
        const full = tk.key ? `${tk.key}${tk.op}${tk.value}`.toLowerCase() : v
        p = (t) => `${t.counterparty} ${t.purpose} ${t.note ?? ''} ${(t.amount / 100).toFixed(2).replace('.', ',')}`.toLowerCase().includes(full)
      }
    }
    return tk.neg ? (t: Transaction) => !p(t) : p
  })
  return (t: Transaction) => preds.every((p) => p(t))
}
