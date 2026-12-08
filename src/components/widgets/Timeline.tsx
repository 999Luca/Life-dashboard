import { Briefcase, Car, CheckCircle2, Dumbbell, Footprints, GraduationCap, CalendarClock, Volleyball, Circle } from 'lucide-react'
import { motion } from 'framer-motion'
import type { TimelineItem } from '@/lib/day'
import { cx } from '@/lib/format'

const KIND: Record<TimelineItem['kind'], { icon: typeof Circle; color: string }> = {
  work: { icon: Briefcase, color: '#60a5fa' },
  commute: { icon: Car, color: '#94a3b8' },
  gym: { icon: Dumbbell, color: '#3b82f6' },
  football: { icon: Volleyball, color: '#34d399' },
  run: { icon: Footprints, color: '#22d3ee' },
  learn: { icon: GraduationCap, color: '#f59e0b' },
  event: { icon: CalendarClock, color: '#ec4899' },
  done: { icon: CheckCircle2, color: '#34d399' },
  other: { icon: Circle, color: '#a855f7' },
}

export function Timeline({ items, now }: { items: TimelineItem[]; now?: string }) {
  if (!items.length) return <div className="text-muted py-6 text-center text-sm">Nichts geplant – genieß den Tag.</div>
  return (
    <ol className="relative space-y-1">
      <div className="absolute bottom-3 left-[58px] top-3 w-px bg-hairline" />
      {items.map((it, i) => {
        const k = KIND[it.kind]
        const past = now ? (it.end ?? it.start) < now : false
        const current = now ? it.start <= now && (it.end ?? it.start) >= now : false
        return (
          <motion.li key={it.id} initial={{ opacity: 0, x: 8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.03 * i }} className={cx('relative flex items-start gap-3 rounded-2xl px-1 py-2', current && 'bg-accent/10', past && !current && 'opacity-55')}>
            <span className="tabular text-muted w-11 shrink-0 pt-1 text-right text-xs">{it.start}</span>
            <span className="relative z-10 grid size-7 shrink-0 place-items-center rounded-full" style={{ background: `${k.color}26`, color: k.color, boxShadow: current ? `0 0 14px ${k.color}` : undefined }}>
              <k.icon size={14} />
            </span>
            <div className="min-w-0 flex-1 pt-0.5">
              <div className={cx('truncate text-sm font-medium', it.done && 'line-through decoration-emerald-400/70')}>{it.title}</div>
              <div className="text-muted truncate text-xs">
                {it.end ? `bis ${it.end}` : ''}
                {it.end && it.note ? ' · ' : ''}
                {it.note}
              </div>
            </div>
          </motion.li>
        )
      })}
    </ol>
  )
}
