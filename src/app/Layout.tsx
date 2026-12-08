import { motion } from 'framer-motion'
import { CalendarDays, Dumbbell, LayoutGrid, Lock, Moon, Search, Settings, Sun, Target, Wallet } from 'lucide-react'
import { useEffect, type ReactNode } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { cx, fmtLongDate, todayISO } from '@/lib/format'
import { useUi } from '@/store/ui'
import { useFinance } from '@/store/finance'
import { CommandPalette } from './CommandPalette'
import { GlobalDrop } from '@/pages/finance/GlobalDrop'

export const NAV = [
  { to: '/', label: 'Übersicht', icon: LayoutGrid },
  { to: '/finanzen', label: 'Finanzen', icon: Wallet },
  { to: '/training', label: 'Training', icon: Dumbbell },
  { to: '/tag', label: 'Tag', icon: CalendarDays },
  { to: '/ziele', label: 'Ziele', icon: Target },
]

export function Layout({ children }: { children: ReactNode }) {
  const { theme, toggleTheme, setPalette } = useUi()
  const status = useFinance((s) => s.status)
  const lock = useFinance((s) => s.lock)
  const loc = useLocation()

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setPalette(true)
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [setPalette])

  useEffect(() => {
    window.scrollTo({ top: 0 })
  }, [loc.pathname])

  return (
    <div className="min-h-dvh overflow-x-clip">
      <div className="sky-wrap">
        <div className="sky" />
      </div>
      <div className="grain" />
      <header className="no-print sticky top-0 z-30 px-3 pt-[max(env(safe-area-inset-top),0.75rem)] sm:px-6">
        <div className="mx-auto flex max-w-[1440px] items-center gap-3">
          <NavLink to="/" className="flex items-center gap-2 pr-2">
            <img src="/icon.svg" alt="" className="size-9 rounded-xl shadow-lg" />
            <span className="font-display hidden text-lg font-semibold tracking-tight lg:inline">Glassy</span>
          </NavLink>
          <nav className="glass hidden rounded-full p-1 md:flex">
            {NAV.map((n) => (
              <NavLink key={n.to} to={n.to} end={n.to === '/'} className="relative">
                {({ isActive }) => (
                  <span className={cx('relative flex items-center gap-2 rounded-full px-4 py-2 text-sm font-medium transition', isActive ? 'text-white' : 'text-muted hover:text-[var(--text)]')}>
                    {isActive && <motion.span layoutId="nav-pill" className="absolute inset-0 rounded-full bg-accent shadow-[0_6px_20px_-6px_rgb(59_130_246/0.9)]" transition={{ type: 'spring', bounce: 0.2, duration: 0.5 }} />}
                    <n.icon size={16} className="relative" />
                    <span className="relative">{n.label}</span>
                  </span>
                )}
              </NavLink>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-2">
            <button onClick={() => setPalette(true)} className="glass text-muted hidden h-10 items-center gap-2 rounded-full px-3 text-sm hover:text-[var(--text)] sm:flex">
              <Search size={15} /> Suchen <kbd className="rounded-md bg-white/10 px-1.5 text-[10px]">⌘K</kbd>
            </button>
            <span className="text-muted hidden text-sm xl:inline">{fmtLongDate(todayISO())}</span>
            {status === 'unlocked' && (
              <button onClick={lock} title="Finanzen sperren" className="glass grid size-10 place-items-center rounded-full">
                <Lock size={16} />
              </button>
            )}
            <button onClick={toggleTheme} title="Hell/Dunkel" className="glass grid size-10 place-items-center rounded-full">
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
            <NavLink to="/einstellungen" title="Einstellungen" className="relative">
              <div className="grid size-10 place-items-center rounded-full bg-gradient-to-br from-orange-300 via-pink-400 to-blue-500 text-sm font-bold text-white shadow-lg ring-2 ring-white/30">L</div>
              <Settings size={12} className="absolute -bottom-0.5 -right-0.5 rounded-full bg-[var(--bg-base)] p-0.5" />
            </NavLink>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1440px] px-3 pb-28 pt-5 sm:px-6 md:pb-12">{children}</main>

      {/* Tab-Leiste unten (Handy) */}
      <nav className="no-print glass-strong pb-safe fixed inset-x-2 bottom-2 z-30 flex justify-around rounded-[26px] px-1 pt-1.5 md:hidden">
        {NAV.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === '/'} className="flex-1">
            {({ isActive }) => (
              <span className={cx('flex flex-col items-center gap-0.5 rounded-2xl py-1.5 text-[10px] font-medium', isActive ? 'text-accent-glow' : 'text-muted')}>
                <n.icon size={21} strokeWidth={isActive ? 2.4 : 1.8} />
                {n.label}
              </span>
            )}
          </NavLink>
        ))}
      </nav>
      <CommandPalette />
      <GlobalDrop />
    </div>
  )
}
