import type { ReactNode } from 'react'
import { ArrowDownRight, ArrowUpRight } from 'lucide-react'
import { GlassCard, Chip, type Tone } from '@/components/ui/Glass'
import { Sparkline } from '@/components/charts/Mini'

export function KpiCard({
  label,
  value,
  sub,
  spark,
  change,
  tone = 'neutral',
  icon,
  delay,
  footer,
  onClick,
}: {
  label: string
  value: ReactNode
  sub?: ReactNode
  spark?: number[]
  change?: string
  tone?: Tone
  icon?: ReactNode
  delay?: number
  footer?: ReactNode
  onClick?: () => void
}) {
  const up = change?.startsWith('+')
  return (
    <GlassCard delay={delay} className="flex cursor-default flex-col gap-2 p-4 sm:p-5" onClick={onClick} style={onClick ? { cursor: 'pointer' } : undefined}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
        <span className="text-muted flex min-w-0 items-center gap-1.5 text-xs font-medium">
          {icon}
          {label}
        </span>
        {change && (
          <Chip tone={tone}>
            {up ? <ArrowUpRight size={11} /> : <ArrowDownRight size={11} />}
            {change}
          </Chip>
        )}
      </div>
      <div className="font-display text-2xl font-semibold tracking-tight tabular sm:text-[28px]">{value}</div>
      {sub && <div className="text-muted -mt-1 text-xs">{sub}</div>}
      {spark && <Sparkline values={spark} color={tone === 'bad' ? '#f87171' : tone === 'warn' ? '#fbbf24' : '#3b82f6'} />}
      {footer}
    </GlassCard>
  )
}
