import type { Category, FinanceData, Rule } from './types'

export const DEFAULT_CATEGORIES: Category[] = [
  { id: 'lohn', name: 'Lohn', color: '#34d399', icon: 'Briefcase', kind: 'income' },
  { id: 'einnahmen', name: 'Sonstige Einnahmen', color: '#6ee7b7', icon: 'PiggyBank', kind: 'income' },
  { id: 'lebensmittel', name: 'Lebensmittel', color: '#f59e0b', icon: 'ShoppingBasket', kind: 'expense' },
  { id: 'tanken', name: 'Tanken & Auto', color: '#f97316', icon: 'Fuel', kind: 'expense' },
  { id: 'essen', name: 'Essen gehen', color: '#ef4444', icon: 'UtensilsCrossed', kind: 'expense' },
  { id: 'shopping', name: 'Shopping', color: '#ec4899', icon: 'ShoppingBag', kind: 'expense' },
  { id: 'freizeit', name: 'Freizeit', color: '#a855f7', icon: 'PartyPopper', kind: 'expense' },
  { id: 'sport', name: 'Sport & Fitness', color: '#22d3ee', icon: 'Dumbbell', kind: 'expense', fixed: true },
  { id: 'abos', name: 'Abos & Medien', color: '#8b5cf6', icon: 'Tv', kind: 'expense', fixed: true },
  { id: 'handy', name: 'Handy & Internet', color: '#6366f1', icon: 'Smartphone', kind: 'expense', fixed: true },
  { id: 'versicherung', name: 'Versicherungen', color: '#0ea5e9', icon: 'ShieldCheck', kind: 'expense', fixed: true },
  { id: 'wohnen', name: 'Wohnen', color: '#14b8a6', icon: 'Home', kind: 'expense', fixed: true },
  { id: 'gesundheit', name: 'Gesundheit', color: '#10b981', icon: 'HeartPulse', kind: 'expense' },
  { id: 'gaming', name: 'Gaming', color: '#3b82f6', icon: 'Gamepad2', kind: 'expense' },
  { id: 'bildung', name: 'Bildung', color: '#84cc16', icon: 'GraduationCap', kind: 'expense' },
  { id: 'geschenke', name: 'Geschenke', color: '#f472b6', icon: 'Gift', kind: 'expense' },
  { id: 'sonstiges', name: 'Sonstiges', color: '#94a3b8', icon: 'CircleDashed', kind: 'expense' },
  { id: 'sparen', name: 'Sparen', color: '#60a5fa', icon: 'PiggyBank', kind: 'saving' },
  { id: 'investieren', name: 'ETF-Sparplan', color: '#2f7bff', icon: 'TrendingUp', kind: 'saving' },
  { id: 'umbuchung', name: 'Umbuchung', color: '#64748b', icon: 'ArrowLeftRight', kind: 'neutral' },
]

export const DEFAULT_RULES: Rule[] = [
  r('Lohn', [['purpose', 'contains', 'lohn']], [['category', 'lohn']]),
  r('Supermärkte', [['counterparty', 'regex', 'rewe|lidl|aldi|edeka|kaufland|netto|penny|norma']], [['category', 'lebensmittel']]),
  r('Tankstellen', [['counterparty', 'regex', 'aral|shell|esso|jet |total|omv|avia']], [['category', 'tanken']]),
  r('Streaming', [['counterparty', 'regex', 'netflix|spotify|disney|dazn|youtube']], [['category', 'abos']]),
  r('Fast Food', [['counterparty', 'regex', "mcdonald|burger king|subway|kfc|döner|doener"]], [['category', 'essen']]),
  r('Gaming', [['counterparty', 'regex', 'riot|steam|playstation|xbox|epic games']], [['category', 'gaming']]),
  r('Versicherung', [['purpose', 'regex', 'versicherung|beitrag kfz']], [['category', 'versicherung']]),
  r('ING Sparplan', [['counterparty', 'contains', 'ing-diba']], [['category', 'investieren']]),
]

function r(name: string, cond: [string, string, string][], act: [string, string?][]): Rule {
  return {
    id: 'rule-' + name.toLowerCase().replace(/[^a-z]+/g, '-'),
    name,
    enabled: true,
    conditions: cond.map(([field, op, value]) => ({ field, op, value }) as Rule['conditions'][0]),
    actions: act.map(([type, value]) => ({ type, value }) as Rule['actions'][0]),
  }
}

export function emptyFinance(): FinanceData {
  return {
    version: 1,
    accounts: [],
    transactions: [],
    categories: DEFAULT_CATEGORIES,
    rules: DEFAULT_RULES,
    budgets: [],
    contracts: [],
    planned: [],
    creditCards: [],
    goals: [],
    assets: [],
    imports: [],
    settings: { lockMinutes: 15 },
    updatedAt: new Date().toISOString(),
  }
}
