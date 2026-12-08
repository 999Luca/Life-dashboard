import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Segmented } from '@/components/ui/Glass'
import { usePeriod } from '@/hooks/usePeriod'
import type { PeriodKind } from '@/lib/period'

export function PeriodControl() {
  const { period, prev, next, setKind, setCustom } = usePeriod()
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Segmented<PeriodKind>
        value={period.kind}
        onChange={setKind}
        options={[
          { value: 'month', label: 'Monat' },
          { value: 'quarter', label: 'Quartal' },
          { value: 'year', label: 'Jahr' },
          { value: 'custom', label: 'Frei' },
        ]}
      />
      <div className="glass flex items-center rounded-full p-1">
        <button onClick={prev} className="grid size-7 place-items-center rounded-full hover:bg-white/10" aria-label="Zurück">
          <ChevronLeft size={16} />
        </button>
        {period.kind === 'custom' ? (
          <span className="flex items-center gap-1 px-1 text-xs">
            <input type="date" value={period.from} onChange={(e) => setCustom(e.target.value, period.to)} className="bg-transparent" />–
            <input type="date" value={period.to} onChange={(e) => setCustom(period.from, e.target.value)} className="bg-transparent" />
          </span>
        ) : (
          <span className="min-w-28 px-2 text-center text-sm font-medium">{period.label}</span>
        )}
        <button onClick={next} className="grid size-7 place-items-center rounded-full hover:bg-white/10" aria-label="Weiter">
          <ChevronRight size={16} />
        </button>
      </div>
    </div>
  )
}
