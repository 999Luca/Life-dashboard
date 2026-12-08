import { useMemo } from 'react'
import { useFinance } from '@/store/finance'
import { anomalies, catMap, detectRecurring, forecast, freeUntilPayday, pace } from '@/lib/finance/analytics'
import { todayISO } from '@/lib/format'

/** Alle Finanz-Auswertungen, die mehrere Seiten brauchen – einmal berechnet. */
export function useFinanceDerived() {
  const data = useFinance((s) => s.data)
  return useMemo(() => {
    if (!data) return null
    const today = todayISO()
    const cats = catMap(data.categories)
    const txs = data.transactions
    const allContracts = detectRecurring(txs, cats, data.contracts, today)
    const contracts = allContracts.filter((c) => c.status === 'active')
    const savings = detectRecurring(txs, cats, data.contracts, today, { savings: true }).filter((c) => c.status === 'active')
    const free = freeUntilPayday(data, txs, contracts, savings, today)
    const p = pace(txs, cats, contracts, free, today)
    const fc = forecast(data, txs, free, p, today)
    const anom = anomalies(txs, cats, contracts, today)
    const lastDate = txs.reduce<string | undefined>((m, t) => (!m || t.date > m ? t.date : m), undefined)
    const uncategorized = txs.filter((t) => !t.categoryId && !t.splits?.length && !t.ignored && !t.transfer).length
    const warnings = allContracts
      .filter((c) => c.status === 'active' && c.override?.endDate)
      .map((c) => {
        const notice = c.override!.noticeDays ?? 0
        const deadline = new Date(c.override!.endDate! + 'T12:00:00')
        deadline.setDate(deadline.getDate() - notice)
        const dl = deadline.toISOString().slice(0, 10)
        const remind = c.override!.remindDays ?? 14
        const days = Math.round((deadline.getTime() - new Date(today + 'T12:00:00').getTime()) / 864e5)
        return { contract: c, deadline: dl, days, show: days <= remind }
      })
      .filter((w) => w.show)
    return { data, today, cats, txs, allContracts, contracts, savings, free, pace: p, forecast: fc, anomalies: anom, lastDate, uncategorized, warnings }
  }, [data])
}

export type FinanceDerived = NonNullable<ReturnType<typeof useFinanceDerived>>
