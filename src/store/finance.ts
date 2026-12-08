import { create } from 'zustand'
import { del, get, set } from 'idb-keyval'
import { createVault, openJSON, sealJSON, unlockVault, changePassword, type Sealed, type VaultMeta } from '@/lib/crypto/vault'
import { emptyFinance } from '@/lib/finance/defaults'
import { applyRules } from '@/lib/finance/rules'
import { autoResolve } from '@/lib/finance/analytics'
import type { FinanceData } from '@/lib/finance/types'
import { buildDemoFinance } from '@/demo/finance'
import { todayISO } from '@/lib/format'
import { pullVault, pushVault } from '@/lib/sync'

type Status = 'loading' | 'new' | 'locked' | 'unlocked'

interface FinanceState {
  status: Status
  data: FinanceData | null
  meta: VaultMeta | null
  dek: CryptoKey | null
  saving: boolean
  lastSaved?: string
  syncError?: string
  init(): Promise<void>
  setup(password: string, withDemo: boolean): Promise<void>
  unlock(password: string): Promise<void>
  lock(): void
  update(fn: (d: FinanceData) => FinanceData): void
  loadDemo(): void
  clearDemo(): void
  wipe(): Promise<void>
  changePassword(pw: string): Promise<void>
  exportBackup(): Promise<Blob>
  importBackup(file: File, password: string): Promise<void>
}

const K_META = 'glassy-vault-meta'
const K_BLOB = 'glassy-vault-blob'

let saveTimer: ReturnType<typeof setTimeout> | undefined
let lockTimer: ReturnType<typeof setTimeout> | undefined

function touchActivity() {
  const s = useFinance.getState()
  if (s.status !== 'unlocked') return
  clearTimeout(lockTimer)
  const mins = s.data?.settings.lockMinutes ?? 15
  if (mins > 0) lockTimer = setTimeout(() => useFinance.getState().lock(), mins * 60_000)
}

if (typeof window !== 'undefined') {
  for (const ev of ['pointerdown', 'keydown', 'scroll', 'visibilitychange']) window.addEventListener(ev, touchActivity, { passive: true })
}

/** Regeln anwenden + geplante Ausgaben automatisch erledigen */
function normalize(d: FinanceData): FinanceData {
  const txs = applyRules(d.transactions, d.rules, d.accounts)
  const next = { ...d, transactions: txs }
  const res = autoResolve(next, txs)
  return res ? { ...next, ...res } : next
}

export const useFinance = create<FinanceState>((setState, getState) => ({
  status: 'loading',
  data: null,
  meta: null,
  dek: null,
  saving: false,

  async init() {
    let meta = (await get<VaultMeta>(K_META)) ?? null
    try {
      const remote = await pullVault()
      if (remote) {
        const localBlob = await get<{ sealed: Sealed; at: string }>(K_BLOB)
        if (!localBlob || remote.at > localBlob.at) {
          meta = remote.meta
          await set(K_META, remote.meta)
          await set(K_BLOB, { sealed: remote.sealed, at: remote.at })
        }
      }
    } catch (e) {
      setState({ syncError: (e as Error).message })
    }
    setState({ status: meta ? 'locked' : 'new', meta })
  },

  async setup(password, withDemo) {
    const { meta, dek } = await createVault(password)
    await set(K_META, meta)
    const data = withDemo ? buildDemoFinance(todayISO()) : emptyFinance()
    setState({ meta, dek, data, status: 'unlocked' })
    await persist()
    touchActivity()
  },

  async unlock(password) {
    const meta = getState().meta
    if (!meta) throw new Error('Kein Tresor')
    const dek = await unlockVault(password, meta)
    const blob = await get<{ sealed: Sealed; at: string }>(K_BLOB)
    const data = blob ? await openJSON<FinanceData>(dek, blob.sealed) : emptyFinance()
    setState({ dek, data: normalize(data), status: 'unlocked' })
    touchActivity()
  },

  lock() {
    clearTimeout(lockTimer)
    if (saveTimer) {
      clearTimeout(saveTimer)
      void persist()
    }
    setState({ dek: null, data: null, status: getState().meta ? 'locked' : 'new' })
  },

  update(fn) {
    const d = getState().data
    if (!d) return
    const next = normalize({ ...fn(d), updatedAt: new Date().toISOString() })
    setState({ data: next })
    clearTimeout(saveTimer)
    saveTimer = setTimeout(() => void persist(), 600)
    touchActivity()
  },

  loadDemo() {
    const demo = buildDemoFinance(todayISO())
    getState().update((d) => ({ ...demo, settings: { ...demo.settings, lockMinutes: d.settings.lockMinutes } }))
  },

  clearDemo() {
    getState().update((d) => {
      const isDemo = (id?: string) => id === 'demo'
      return {
        ...emptyFinance(),
        accounts: d.accounts.filter((a) => a.id !== 'acc-giro' || d.transactions.some((t) => t.accountId === a.id && !isDemo(t.importId))),
        transactions: d.transactions.filter((t) => !isDemo(t.importId)),
        imports: d.imports.filter((i) => i.id !== 'demo'),
        settings: { ...d.settings, demo: false },
      }
    })
  },

  async wipe() {
    clearTimeout(saveTimer)
    await del(K_META)
    await del(K_BLOB)
    await pushVault(null).catch(() => {})
    setState({ status: 'new', data: null, dek: null, meta: null })
  },

  async changePassword(pw) {
    const dek = getState().dek
    if (!dek) return
    const meta = await changePassword(dek, pw)
    await set(K_META, meta)
    setState({ meta })
    await persist()
  },

  async exportBackup() {
    await persist()
    const meta = await get<VaultMeta>(K_META)
    const blob = await get<{ sealed: Sealed; at: string }>(K_BLOB)
    return new Blob([JSON.stringify({ app: 'glassy', v: 1, meta, blob }, null, 1)], { type: 'application/json' })
  },

  async importBackup(file, password) {
    const json = JSON.parse(await file.text()) as { app: string; meta: VaultMeta; blob: { sealed: Sealed; at: string } }
    if (json.app !== 'glassy') throw new Error('Keine Glassy-Sicherung')
    const dek = await unlockVault(password, json.meta)
    const data = await openJSON<FinanceData>(dek, json.blob.sealed)
    await set(K_META, json.meta)
    setState({ meta: json.meta, dek, data: normalize(data), status: 'unlocked' })
    await persist()
  },
}))

async function persist() {
  const { dek, data, meta } = useFinance.getState()
  if (!dek || !data || !meta) return
  useFinance.setState({ saving: true })
  try {
    const sealed = await sealJSON(dek, data)
    const at = new Date().toISOString()
    await set(K_BLOB, { sealed, at })
    try {
      await pushVault({ meta, sealed, at })
      useFinance.setState({ syncError: undefined })
    } catch (e) {
      useFinance.setState({ syncError: (e as Error).message })
    }
    useFinance.setState({ lastSaved: at })
  } finally {
    useFinance.setState({ saving: false })
  }
}
