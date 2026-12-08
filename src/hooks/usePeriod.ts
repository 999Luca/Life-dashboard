import { useSearchParams } from 'react-router-dom'
import { parsePeriod, shiftPeriod, periodOfKind, type PeriodKind } from '@/lib/period'

/** Zeitraum + Suche in der URL → verlinkbar, Zurück-Taste funktioniert */
export function usePeriod() {
  const [params, setParams] = useSearchParams()
  const period = parsePeriod(params.get('p'))
  const set = (key: string) =>
    setParams((p) => {
      const n = new URLSearchParams(p)
      n.set('p', key)
      return n
    })
  return {
    period,
    prev: () => set(shiftPeriod(period, -1)),
    next: () => set(shiftPeriod(period, 1)),
    setKind: (k: PeriodKind) => set(periodOfKind(k, period.to < new Date().toISOString().slice(0, 10) ? period.to : new Date().toISOString().slice(0, 10))),
    setCustom: (from: string, to: string) => set(`${from}_${to}`),
  }
}

export function useQueryParam(name: string) {
  const [params, setParams] = useSearchParams()
  const value = params.get(name) ?? ''
  const set = (v: string, replace = true) =>
    setParams(
      (p) => {
        const n = new URLSearchParams(p)
        if (v) n.set(name, v)
        else n.delete(name)
        return n
      },
      { replace },
    )
  return [value, set] as const
}
