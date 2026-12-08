import { Area, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { fmtDayMonth, fmtEur0 } from '@/lib/format'
import type { ForecastPoint } from '@/lib/finance/analytics'

export function ForecastChart({ points, height = 200 }: { points: ForecastPoint[]; height?: number }) {
  const min = Math.min(0, ...points.map((p) => p.actual ?? p.forecast ?? 0))
  const goesNegative = points.some((p) => (p.forecast ?? 0) < 0)
  return (
    <div style={{ height }}>
      <ResponsiveContainer>
        <ComposedChart data={points} margin={{ top: 8, right: 6, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id="fc-a" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#3b82f6" stopOpacity={0.35} />
              <stop offset="1" stopColor="#3b82f6" stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis dataKey="date" tickFormatter={fmtDayMonth} axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 10 }} minTickGap={28} />
          <YAxis hide domain={[min, 'auto']} />
          <Tooltip
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null
              const p = payload[0].payload as ForecastPoint
              return (
                <div className="glass-strong rounded-xl px-3 py-2 text-xs">
                  <div className="text-muted">{fmtDayMonth(p.date)}</div>
                  <div className="font-semibold tabular">{fmtEur0(p.actual ?? p.forecast ?? 0)}</div>
                  {p.actual === undefined && <div className="text-muted">Prognose</div>}
                </div>
              )
            }}
          />
          <ReferenceLine y={0} stroke={goesNegative ? '#f87171' : 'var(--hairline)'} strokeWidth={goesNegative ? 1.5 : 1} />
          <Area dataKey="actual" type="monotone" stroke="#3b82f6" strokeWidth={2.2} fill="url(#fc-a)" connectNulls={false} isAnimationActive />
          <Line dataKey="forecast" type="monotone" stroke="#60a5fa" strokeWidth={2} strokeDasharray="5 5" dot={false} connectNulls={false} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  )
}
