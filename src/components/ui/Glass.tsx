import { motion, useReducedMotion, type HTMLMotionProps } from 'framer-motion'
import type { ReactNode } from 'react'
import { cx } from '@/lib/format'

export function GlassCard({
  className,
  children,
  hover = true,
  delay = 0,
  ...rest
}: { className?: string; children: ReactNode; hover?: boolean; delay?: number } & Omit<HTMLMotionProps<'div'>, 'children'>) {
  const reduce = useReducedMotion()
  return (
    <motion.div
      initial={reduce ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay, ease: [0.22, 1, 0.36, 1] }}
      whileHover={hover && !reduce ? { y: -3 } : undefined}
      className={cx('glass rounded-[var(--radius-glass)] p-5', className)}
      {...rest}
    >
      {children}
    </motion.div>
  )
}

export function CardHeader({ title, subtitle, right, icon }: { title: ReactNode; subtitle?: ReactNode; right?: ReactNode; icon?: ReactNode }) {
  return (
    <div className="mb-4 flex items-start justify-between gap-3">
      <div className="flex min-w-0 items-start gap-2.5">
        {icon && <div className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-xl bg-white/10 text-accent-glow">{icon}</div>}
        <div className="min-w-0">
          <h3 className="font-display text-[15px] font-semibold leading-tight tracking-tight">{title}</h3>
          {subtitle && <div className="text-muted mt-0.5 text-xs">{subtitle}</div>}
        </div>
      </div>
      {right && <div className="shrink-0">{right}</div>}
    </div>
  )
}

export type Tone = 'good' | 'warn' | 'bad' | 'neutral' | 'accent'

const TONES: Record<Tone, string> = {
  good: 'bg-emerald-400/15 text-emerald-500 dark:text-emerald-300 border-emerald-400/25',
  warn: 'bg-amber-400/15 text-amber-600 dark:text-amber-300 border-amber-400/25',
  bad: 'bg-rose-400/15 text-rose-600 dark:text-rose-300 border-rose-400/25',
  neutral: 'bg-slate-400/10 text-muted border-[var(--hairline)]',
  accent: 'bg-blue-500/15 text-blue-600 dark:text-blue-300 border-blue-400/30',
}

export function Chip({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full border px-2 py-0.5 text-[11px] font-medium', TONES[tone], className)}>{children}</span>
}

export function Button({
  children,
  variant = 'ghost',
  size = 'md',
  className,
  ...rest
}: { variant?: 'primary' | 'ghost' | 'danger' | 'subtle'; size?: 'sm' | 'md' } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const v = {
    primary: 'bg-accent text-white shadow-[0_8px_24px_-8px_rgb(59_130_246/0.8)] hover:bg-accent-strong',
    ghost: 'glass hover:bg-white/15',
    subtle: 'hover:bg-white/10',
    danger: 'bg-rose-500/90 text-white hover:bg-rose-500',
  }[variant]
  const s = size === 'sm' ? 'h-8 px-3 text-xs' : 'h-10 px-4 text-sm'
  return (
    <button
      className={cx('inline-flex items-center justify-center gap-1.5 rounded-full font-medium transition active:scale-[0.97] disabled:opacity-50', v, s, className)}
      {...rest}
    >
      {children}
    </button>
  )
}

export function SourceBadge({ source, at, error, live }: { source: string; at?: string; error?: string | null; live?: boolean }) {
  if (error)
    return (
      <span title={error} className="inline-flex items-center gap-1 text-[11px] text-rose-500 dark:text-rose-300">
        <span className="size-1.5 rounded-full bg-rose-400" /> {source} · Fehler
      </span>
    )
  return (
    <span className="text-muted inline-flex items-center gap-1 text-[11px]">
      <span className={cx('size-1.5 rounded-full', live ? 'animate-pulse bg-emerald-400' : 'bg-slate-400')} />
      {source}
      {at ? ` · ${at}` : ''}
    </span>
  )
}

export function Empty({ icon, title, text, action }: { icon?: ReactNode; title: string; text?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2 py-8 text-center">
      {icon && <div className="text-muted mb-1 grid size-12 place-items-center rounded-2xl bg-white/5">{icon}</div>}
      <div className="font-medium">{title}</div>
      {text && <div className="text-muted max-w-xs text-sm">{text}</div>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  )
}

export function Bar({ value, max = 1, color = 'var(--color-accent)', marker, className }: { value: number; max?: number; color?: string; marker?: number; className?: string }) {
  const pct = Math.max(0, Math.min(1, max ? value / max : 0))
  return (
    <div className={cx('relative h-2 overflow-hidden rounded-full bg-hairline', className)}>
      <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${pct * 100}%`, background: color }} />
      {marker !== undefined && <div className="absolute top-[-2px] h-3 w-0.5 rounded bg-[var(--text)] opacity-70" style={{ left: `${Math.min(1, marker) * 100}%` }} />}
    </div>
  )
}

export function Segmented<T extends string>({ value, onChange, options, className }: { value: T; onChange: (v: T) => void; options: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div className={cx('glass inline-flex rounded-full p-1', className)}>
      {options.map((o) => (
        <button
          key={o.value}
          onClick={() => onChange(o.value)}
          className={cx('relative rounded-full px-3 py-1 text-xs font-medium transition', value === o.value ? 'text-white' : 'text-muted hover:text-[var(--text)]')}
        >
          {value === o.value && <motion.span layoutId={`seg-${options.map((x) => x.value).join()}`} className="absolute inset-0 rounded-full bg-accent" transition={{ type: 'spring', bounce: 0.2, duration: 0.4 }} />}
          <span className="relative">{o.label}</span>
        </button>
      ))}
    </div>
  )
}
