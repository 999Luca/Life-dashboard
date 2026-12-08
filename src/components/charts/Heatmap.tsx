import { addDays, fmtDayMonth, fmtEur0 } from '@/lib/format'

/** Kalender-Heatmap: Spalten = Wochen, Zeilen = Mo–So */
export function Heatmap({ from, to, values }: { from: string; to: string; values: Map<string, number> }) {
  const start = new Date(from + 'T12:00:00')
  const offset = (start.getDay() + 6) % 7
  const first = addDays(from, -offset)
  const days: string[] = []
  for (let d = first; d <= to; d = addDays(d, 1)) days.push(d)
  const max = Math.max(1, ...values.values())
  const weeks: string[][] = []
  for (let i = 0; i < days.length; i += 7) weeks.push(days.slice(i, i + 7))
  return (
    <div className="no-scrollbar overflow-x-auto">
      <div className="flex gap-1">
        <div className="text-muted mr-1 grid grid-rows-7 gap-1 text-[9px]">
          {['Mo', '', 'Mi', '', 'Fr', '', 'So'].map((d, i) => (
            <div key={i} className="h-3.5 leading-[14px]">{d}</div>
          ))}
        </div>
        {weeks.map((w, i) => (
          <div key={i} className="grid grid-rows-7 gap-1">
            {w.map((d) => {
              const v = values.get(d) ?? 0
              const out = d < from || d > to
              const a = v ? 0.15 + 0.85 * Math.sqrt(v / max) : 0
              return (
                <div
                  key={d}
                  title={`${fmtDayMonth(d)}: ${fmtEur0(v)}`}
                  className="size-3.5 rounded-[4px]"
                  style={{ background: out ? 'transparent' : v ? `rgb(59 130 246 / ${a})` : 'var(--hairline)' }}
                />
              )
            })}
          </div>
        ))}
      </div>
    </div>
  )
}
