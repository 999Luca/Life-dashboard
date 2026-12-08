import { NavLink, Route, Routes, useLocation } from 'react-router-dom'
import { motion } from 'framer-motion'
import { ArrowLeftRight, BarChart3, CalendarRange, Cog, FileText, Gauge, Landmark, ListFilter, PiggyBank, Repeat, Upload, Waves } from 'lucide-react'
import { VaultGate } from './VaultGate'
import { PeriodControl } from '@/components/widgets/PeriodControl'
import { cx } from '@/lib/format'
import { useFinance } from '@/store/finance'
import FinanceHome from './Home'
import Transactions from './Transactions'
import Rules from './Rules'
import Flow from './Flow'
import Budgets from './Budgets'
import Contracts from './Contracts'
import Goals from './SavingsGoals'
import Wealth from './Wealth'
import Import from './Import'
import Report from './Report'
import FinanceSettings from './FinanceSettings'

const SUB = [
  { to: '', label: 'Heute', icon: Gauge },
  { to: 'buchungen', label: 'Buchungen', icon: ArrowLeftRight },
  { to: 'geldfluss', label: 'Geldfluss', icon: Waves, period: true },
  { to: 'budgets', label: 'Budgets', icon: BarChart3, period: true },
  { to: 'vertraege', label: 'Verträge', icon: Repeat },
  { to: 'sparziele', label: 'Sparziele', icon: PiggyBank },
  { to: 'vermoegen', label: 'Vermögen', icon: Landmark },
  { to: 'regeln', label: 'Regeln', icon: ListFilter },
  { to: 'import', label: 'Import', icon: Upload },
  { to: 'bericht', label: 'Bericht', icon: FileText, period: true },
  { to: 'einstellungen', label: 'Einstellungen', icon: Cog },
]

export default function FinanceLayout() {
  const loc = useLocation()
  const status = useFinance((s) => s.status)
  const seg = loc.pathname.replace(/^\/finanzen\/?/, '').split('/')[0]
  const current = SUB.find((s) => s.to === seg) ?? SUB[0]
  const showPeriod = current.period || current.to === 'buchungen'
  return (
    <div className="space-y-5">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 px-1">
        <h1 className="font-display flex items-center gap-2 text-2xl font-semibold tracking-tight sm:text-3xl">
          <CalendarRange className="hidden" />
          {current.to === '' ? 'Finanzen' : current.label}
        </h1>
        {status === 'unlocked' && showPeriod && <PeriodControl />}
      </div>
      <div className="no-print no-scrollbar -mx-3 overflow-x-auto px-3">
        <nav className="glass inline-flex gap-0.5 rounded-full p-1">
          {SUB.map((s) => (
            <NavLink key={s.to} to={`/finanzen${s.to ? '/' + s.to : ''}${loc.search && s.period ? loc.search.replace(/[?&](q|mode)=[^&]*/g, '').replace(/^&/, '?') : ''}`} end={s.to === ''}>
              {({ isActive }) => (
                <span className={cx('relative flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-medium transition', isActive ? 'text-white' : 'text-muted hover:text-[var(--text)]')}>
                  {isActive && <motion.span layoutId="fin-pill" className="absolute inset-0 rounded-full bg-accent/90" transition={{ type: 'spring', bounce: 0.2, duration: 0.45 }} />}
                  <s.icon size={14} className="relative" />
                  <span className="relative">{s.label}</span>
                </span>
              )}
            </NavLink>
          ))}
        </nav>
      </div>
      <VaultGate>
        <Routes>
          <Route index element={<FinanceHome />} />
          <Route path="buchungen" element={<Transactions />} />
          <Route path="regeln" element={<Rules />} />
          <Route path="geldfluss" element={<Flow />} />
          <Route path="budgets" element={<Budgets />} />
          <Route path="vertraege" element={<Contracts />} />
          <Route path="sparziele" element={<Goals />} />
          <Route path="vermoegen" element={<Wealth />} />
          <Route path="import" element={<Import />} />
          <Route path="bericht" element={<Report />} />
          <Route path="einstellungen" element={<FinanceSettings />} />
        </Routes>
      </VaultGate>
    </div>
  )
}
