import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { ChevronDown } from 'lucide-react'
import { Icon } from '@/components/ui/Icon'
import type { Category } from '@/lib/finance/types'
import { cx } from '@/lib/format'

export function CategoryPicker({ value, categories, onChange, compact }: { value: string | null; categories: Category[]; onChange: (id: string | null) => void; compact?: boolean }) {
  const [open, setOpen] = useState(false)
  const [q, setQ] = useState('')
  const btn = useRef<HTMLButtonElement>(null)
  const [pos, setPos] = useState({ top: 0, left: 0 })
  const cur = categories.find((c) => c.id === value)
  useEffect(() => {
    if (!open) return
    const r = btn.current!.getBoundingClientRect()
    const top = r.bottom + 300 > window.innerHeight ? Math.max(8, r.top - 308) : r.bottom + 4
    setPos({ top, left: Math.min(r.left, window.innerWidth - 248) })
    const close = () => setOpen(false)
    window.addEventListener('scroll', close, true)
    return () => window.removeEventListener('scroll', close, true)
  }, [open])
  const list = categories.filter((c) => c.name.toLowerCase().includes(q.toLowerCase()))
  return (
    <>
      <button
        ref={btn}
        onClick={(e) => {
          e.stopPropagation()
          setOpen(!open)
        }}
        className={cx('flex max-w-full items-center gap-1.5 rounded-full border border-hairline px-2 py-1 text-xs transition hover:bg-white/10', !cur && 'border-dashed text-amber-500 dark:text-amber-300')}
      >
        <span className="grid size-5 shrink-0 place-items-center rounded-full" style={{ background: `${cur?.color ?? '#94a3b8'}2a`, color: cur?.color ?? '#94a3b8' }}>
          <Icon name={cur?.icon ?? 'CircleDashed'} size={11} />
        </span>
        {!compact && <span className="truncate">{cur?.name ?? 'Einordnen'}</span>}
        <ChevronDown size={12} className="text-muted shrink-0" />
      </button>
      {open &&
        createPortal(
          <div className="fixed inset-0 z-[60]" onClick={() => setOpen(false)}>
            <div className="glass-strong absolute w-60 overflow-hidden rounded-2xl p-1.5" style={pos} onClick={(e) => e.stopPropagation()}>
              <input autoFocus className="field mb-1 py-1.5 text-sm" placeholder="Kategorie suchen" value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => {
                if (e.key === 'Enter' && list[0]) { onChange(list[0].id); setOpen(false) }
                if (e.key === 'Escape') setOpen(false)
              }} />
              <div className="max-h-64 overflow-y-auto">
                {list.map((c) => (
                  <button key={c.id} onClick={() => { onChange(c.id); setOpen(false) }} className={cx('flex w-full items-center gap-2 rounded-xl px-2 py-1.5 text-left text-sm hover:bg-white/10', c.id === value && 'bg-accent/20')}>
                    <span className="grid size-6 place-items-center rounded-full" style={{ background: `${c.color}2a`, color: c.color }}>
                      <Icon name={c.icon} size={12} />
                    </span>
                    {c.name}
                  </button>
                ))}
                {value && (
                  <button onClick={() => { onChange(null); setOpen(false) }} className="text-muted w-full rounded-xl px-2 py-1.5 text-left text-xs hover:bg-white/10">
                    Kategorie entfernen
                  </button>
                )}
              </div>
            </div>
          </div>,
          document.body,
        )}
    </>
  )
}
