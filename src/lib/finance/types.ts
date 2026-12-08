/** Alle Beträge in ganzen Cent. Datum als 'YYYY-MM-DD'. */
export type Cents = number
export type ISODate = string

export type AccountKind = 'giro' | 'spar' | 'depot' | 'paypal' | 'bar' | 'kredit'

export interface Account {
  id: string
  name: string
  kind: AccountKind
  iban?: string
  bank?: string
  color: string
  /** Manuell gesetzter Kontostand (falls kein Saldo im CSV) */
  manualBalance?: { amount: Cents; date: ISODate }
}

export interface Split {
  amount: Cents
  categoryId: string | null
}

export interface Transaction {
  id: string
  accountId: string
  importId?: string
  date: ISODate
  valueDate?: ISODate
  amount: Cents
  /** Saldo nach Buchung laut Bank */
  balance?: Cents
  counterparty: string
  counterIban?: string
  purpose: string
  bookingText?: string
  categoryId: string | null
  /** true = Kategorie von Hand gesetzt (Regeln überschreiben sie nicht) */
  manualCategory?: boolean
  tags: string[]
  note?: string
  ignored?: boolean
  transfer?: boolean
  splits?: Split[]
  raw?: Record<string, string>
  hash: string
}

export type CategoryKind = 'expense' | 'income' | 'saving' | 'neutral'

export interface Category {
  id: string
  name: string
  color: string
  icon: string
  kind: CategoryKind
  fixed?: boolean
}

export type RuleField = 'counterparty' | 'purpose' | 'amount' | 'account' | 'iban' | 'any'
export type RuleOp = 'contains' | 'equals' | 'startsWith' | 'gt' | 'lt' | 'regex'

export interface RuleCondition {
  field: RuleField
  op: RuleOp
  value: string
}

export type RuleActionType = 'category' | 'tag' | 'ignore' | 'transfer'

export interface RuleAction {
  type: RuleActionType
  value?: string
}

export interface Rule {
  id: string
  name: string
  enabled: boolean
  conditions: RuleCondition[]
  actions: RuleAction[]
}

export interface Budget {
  categoryId: string
  amount: Cents
}

export type ContractStatus = 'active' | 'ended' | 'paused' | 'none'

export interface ContractOverride {
  key: string
  status: ContractStatus
  name?: string
  endDate?: ISODate
  noticeDays?: number
  remindDays?: 7 | 14 | 30
  note?: string
}

export interface PlannedExpense {
  id: string
  name: string
  amount: Cents
  date: ISODate
  doneBy?: string
  doneAt?: ISODate
}

export interface CreditCardEntry {
  id: string
  amount: Cents
  dueDate: ISODate
  doneBy?: string
  doneAt?: ISODate
}

export interface SavingsGoal {
  id: string
  name: string
  target: Cents
  date: ISODate
  /** Text/IBAN, an den eingezahlt wird (z. B. 'Trade Republic', IBAN des Sparkontos) */
  match?: string
  accountId?: string
  startAmount: Cents
  color: string
  /** Optional: Auto-Kreditrechner */
  loan?: { price: Cents; years: number; rate: number }
}

export type AssetKind = 'depot' | 'tagesgeld' | 'kredit' | 'sonstiges'

export interface EtfPosition {
  isin: string
  name: string
  monthly: Cents
  /** Letzter abgerufener Kurs */
  price?: { value: number; date: ISODate }
  shares?: number
}

export interface Asset {
  id: string
  name: string
  kind: AssetKind
  values: { date: ISODate; value: Cents }[]
  /** Sparplan: Abbuchungen mit diesem Text zählen obendrauf */
  planMatch?: string
  etfs?: EtfPosition[]
  planStart?: ISODate
  planDay?: number
}

export interface ImportRecord {
  id: string
  fileName: string
  format: string
  accountId: string
  from: ISODate
  to: ISODate
  added: number
  duplicates: number
  at: string
}

export interface FinanceSettings {
  paydayText?: string
  savingsRate?: Cents
  tileOrder?: string[]
  hiddenTiles?: string[]
  lockMinutes: number
  demo?: boolean
  /** Gespeicherte Spaltenzuordnungen unbekannter CSV-Formate */
  formats?: { headers: string[]; mapping: Partial<Record<string, number>> }[]
}

export interface FinanceData {
  version: 1
  accounts: Account[]
  transactions: Transaction[]
  categories: Category[]
  rules: Rule[]
  budgets: Budget[]
  contracts: ContractOverride[]
  planned: PlannedExpense[]
  creditCards: CreditCardEntry[]
  goals: SavingsGoal[]
  assets: Asset[]
  imports: ImportRecord[]
  settings: FinanceSettings
  updatedAt: string
}
