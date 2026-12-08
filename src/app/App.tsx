import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './Layout'
import { useFinance } from '@/store/finance'
import { Overview } from '@/pages/Overview'

const FinanceLayout = lazy(() => import('@/pages/finance/FinanceLayout'))
const Training = lazy(() => import('@/pages/Training'))
const Day = lazy(() => import('@/pages/Day'))
const Goals = lazy(() => import('@/pages/Goals'))
const Settings = lazy(() => import('@/pages/Settings'))

export function App() {
  const init = useFinance((s) => s.init)
  useEffect(() => {
    void init()
  }, [init])
  return (
    <Layout>
      <Suspense fallback={<div className="text-muted p-10 text-center text-sm">Lädt …</div>}>
        <Routes>
          <Route path="/" element={<Overview />} />
          <Route path="/finanzen/*" element={<FinanceLayout />} />
          <Route path="/training" element={<Training />} />
          <Route path="/tag" element={<Day />} />
          <Route path="/ziele" element={<Goals />} />
          <Route path="/einstellungen" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Suspense>
    </Layout>
  )
}
