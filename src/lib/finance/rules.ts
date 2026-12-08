import type { Account, Rule, RuleCondition, Transaction } from './types'

function fieldValue(tx: Transaction, field: RuleCondition['field'], accounts: Account[]): string {
  switch (field) {
    case 'counterparty':
      return tx.counterparty
    case 'purpose':
      return tx.purpose
    case 'amount':
      return String(tx.amount / 100)
    case 'account':
      return accounts.find((a) => a.id === tx.accountId)?.name ?? ''
    case 'iban':
      return tx.counterIban ?? ''
    case 'any':
      return `${tx.counterparty} ${tx.purpose} ${tx.bookingText ?? ''}`
  }
}

export function matchCondition(tx: Transaction, c: RuleCondition, accounts: Account[]): boolean {
  if (c.field === 'amount') {
    const v = Math.abs(tx.amount) / 100
    const n = Number(c.value.replace(',', '.'))
    if (c.op === 'gt') return v > n
    if (c.op === 'lt') return v < n
    if (c.op === 'equals') return Math.abs(v - n) < 0.005
  }
  const hay = fieldValue(tx, c.field, accounts).toLowerCase()
  const needle = c.value.toLowerCase()
  switch (c.op) {
    case 'contains':
      return hay.includes(needle)
    case 'equals':
      return hay.trim() === needle.trim()
    case 'startsWith':
      return hay.startsWith(needle)
    case 'regex':
      try {
        return new RegExp(c.value, 'i').test(hay)
      } catch {
        return false
      }
    case 'gt':
      return Number(hay) > Number(needle)
    case 'lt':
      return Number(hay) < Number(needle)
  }
}

export function ruleMatches(tx: Transaction, rule: Rule, accounts: Account[]) {
  return rule.enabled && rule.conditions.length > 0 && rule.conditions.every((c) => matchCondition(tx, c, accounts))
}

/** Wendet Regeln (in Reihenfolge, erste Kategorie gewinnt) und Umbuchungs-Erkennung an. */
export function applyRules(txs: Transaction[], rules: Rule[], accounts: Account[]): Transaction[] {
  const ownIbans = new Set(accounts.map((a) => normIban(a.iban)).filter(Boolean))
  return txs.map((tx) => {
    // Regeln wirken rückwirkend: nur von Hand gesetzte Kategorien bleiben stehen
    let next: Transaction = tx.manualCategory || tx.splits?.length ? tx : { ...tx, categoryId: null }
    const isOwn = tx.counterIban && ownIbans.has(normIban(tx.counterIban))
    if (isOwn && !tx.manualCategory) next = { ...next, transfer: true }
    if (next.transfer && !next.categoryId) next = { ...next, categoryId: 'umbuchung' }
    let catSet = !!next.manualCategory || !!next.splits?.length || (next.transfer && next.categoryId != null)
    for (const rule of rules) {
      if (!ruleMatches(next, rule, accounts)) continue
      for (const a of rule.actions) {
        if (a.type === 'category' && !catSet && a.value) {
          next = { ...next, categoryId: a.value }
          catSet = true
        } else if (a.type === 'tag' && a.value && !next.tags.includes(a.value)) {
          next = { ...next, tags: [...next.tags, a.value] }
        } else if (a.type === 'ignore' && !next.ignored) {
          next = { ...next, ignored: true }
        } else if (a.type === 'transfer' && !next.transfer) {
          next = { ...next, transfer: true }
        }
      }
    }
    return next
  })
}

export function ruleHitCount(txs: Transaction[], rule: Rule, accounts: Account[]) {
  let n = 0
  for (const t of txs) if (ruleMatches(t, { ...rule, enabled: true }, accounts)) n++
  return n
}

export function normIban(i?: string) {
  return (i ?? '').replace(/\s+/g, '').toUpperCase()
}

/** Händlername normalisieren für Gruppierung (Verträge, Händler-Rangliste). */
export function merchantKey(counterparty: string): string {
  return counterparty
    .toLowerCase()
    .replace(/\b(gmbh|ag|se|kg|co|ohg|e\.?v\.?|inc|ltd|sarl|s\.a\.|europe|deutschland|germany|payments?)\b/g, '')
    .replace(/[0-9]{3,}/g, '')
    .replace(/[^a-zäöüß ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
