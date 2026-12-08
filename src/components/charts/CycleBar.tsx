import { daysBetween, fmtDayMonth, fmtEur0 } from '@/lib/format'
import type { Occurrence } from '@/lib/finance/analytics'

const KIND_COLOR: Record<Occurrence['kind'], string> = {
  contract: '#f59e0b',
  planned: '#ec4899',
  card: '#f87171',
  saving: '#60a5fa',
  payday: '#34d399',
}

/** Lohn-zu-Lohn-Balken mit Heute-Marker und Punkten für kommende Abbuchungen (nahe Punkte zusammengefasst) */
export function CycleBar({ start, end, today, items }: { start: string; end: string; today: string; items: Occurrence[] }) {
  const total = Math.max(1, daysBetween(start, end))
  const pos = (d: string) => Math.max(0, Math.min(1, daysBetween(start, d) / total))
  const t = pos(today)
  // Cluster: Punkte innerhalb 6 % Abstand zusammenfassen
  const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date))
  const clusters: { x: number; items: Occurrence[] }[] = []
  for (const it of sorted) {
    const x = pos(it.date)
    const last = clusters[clusters.length - 1]
    if (last && x - last.x < 0.07) last.items.push(it)
    else clusters.push({ x, items: [it] })
  }
  return (
    <div className="pt-1">
      <div className="relative h-14">
        <div className="absolute inset-x-0 top-6 h-2 rounded-full bg-hairline" />
        <div className="absolute left-0 top-6 h-2 rounded-full bg-gradient-to-r from-blue-500/50 to-blue-400" style={{ width: `${t * 100}%` }} />
        <div className="absolute top-3.5 -ml-px h-6 w-0.5 rounded bg-[var(--text)]" style={{ left: `${t * 100}%` }}>
          <span className="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap text-[10px] font-semibold">Heute</span>
        </div>
        {clusters.map((c, i) => {
          const sum = c.items.reduce((s, x) => s + x.amount, 0)
          const color = KIND_COLOR[c.items[0].kind]
          const above = i % 2 === 1
          return (
            <div key={i} className="group absolute top-[22px] -ml-2" style={{ left: `${c.x * 100}%` }}>
              <div className="size-4 rounded-full border-2 border-[var(--bg-base)]" style={{ background: color, boxShadow: `0 0 10px ${color}` }} />
              <div className={`text-muted absolute left-1/2 -translate-x-1/2 whitespace-nowrap text-center text-[10px] leading-tight ${above ? '-top-7 hidden sm:block' : 'top-5'}`}>
                {fmtDayMonth(c.items[0].date)}
                <br />
                <span className="font-semibold text-[var(--text)]">{fmtEur0(sum)}</span>
                {c.items.length > 1 && <span> · {c.items.length}×</span>}
              </div>
              <div className="glass-strong pointer-events-none absolute bottom-6 left-1/2 z-10 hidden -translate-x-1/2 whitespace-nowrap rounded-xl px-3 py-2 text-xs group-hover:block">
                {c.items.map((x, j) => (
                  <div key={j} className="flex justify-between gap-4">
                    <span>{x.name}</span>
                    <span className="tabular font-semibold">{fmtEur0(x.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          )
        })}
      </div>
      <div className="text-muted mt-5 flex justify-between text-[11px]">
        <span>Lohn {fmtDayMonth(start)}</span>
        <span>Lohn {fmtDayMonth(end)}</span>
      </div>
    </div>
  )
}

export { KIND_COLOR }
