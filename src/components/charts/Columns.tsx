import { Bar, BarChart, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis, ReferenceLine } from 'recharts'

export interface ColumnDatum {
  label: string
  value: number
  highlight?: boolean
  sub?: string
}

/** Säulendiagramm: aktuelle Periode leuchtend blau, Rest ruhig */
export function Columns({ data, height = 220, format, avg }: { data: ColumnDatum[]; height?: number; format: (v: number) => string; avg?: number }) {
  return (
    <div style={{ height }} className="w-full">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 10, right: 4, left: 4, bottom: 0 }} barCategoryGap="22%">
          <defs>
            <linearGradient id="col-hi" x1="0" x2="0" y1="0" y2="1">
              <stop offset="0" stopColor="#60a5fa" />
              <stop offset="1" stopColor="#2563eb" />
            </linearGradient>
          </defs>
          <XAxis dataKey="label" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-muted)', fontSize: 11 }} />
          <YAxis hide domain={[0, 'auto']} />
          <Tooltip
            cursor={{ fill: 'var(--hairline)', radius: 10 }}
            content={({ active, payload }) =>
              active && payload?.length ? (
                <div className="glass-strong rounded-xl px-3 py-2 text-xs">
                  <div className="text-muted">{(payload[0].payload as ColumnDatum).sub ?? (payload[0].payload as ColumnDatum).label}</div>
                  <div className="font-semibold tabular">{format(payload[0].value as number)}</div>
                </div>
              ) : null
            }
          />
          {avg !== undefined && <ReferenceLine y={avg} stroke="var(--text-muted)" strokeDasharray="4 4" strokeOpacity={0.6} />}
          <Bar dataKey="value" radius={[10, 10, 10, 10]} isAnimationActive>
            {data.map((d, i) => (
              <Cell key={i} fill={d.highlight ? 'url(#col-hi)' : 'var(--chart-muted)'} style={d.highlight ? { filter: 'drop-shadow(0 0 12px rgb(59 130 246 / 0.65))' } : undefined} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
