import { Printer } from 'lucide-react'
import { Button } from '@/components/ui/Glass'
import { useFinanceDerived } from '@/hooks/useFinanceDerived'
import { usePeriod } from '@/hooks/usePeriod'
import { categoryTotals, countable, flowSummary, kindOf, RHYTHM_LABEL } from '@/lib/finance/analytics'
import { addMonths, endOfMonth, fmtEur, fmtEur0, fmtMedDate, fmtMonth, fmtPct } from '@/lib/format'

export default function Report() {
  const f = useFinanceDerived()!
  const { period } = usePeriod()
  const month = period.kind === 'month' ? period.key : f.today.slice(0, 7)
  const from = month + '-01'
  const to = endOfMonth(from)
  const prevFrom = addMonths(from, -1)
  const { txs, cats } = f
  const s = flowSummary(txs, cats, from, to)
  const p = flowSummary(txs, cats, prevFrom, endOfMonth(prevFrom))
  const exp = categoryTotals(txs, cats, from, to)
  const prevExp = new Map(categoryTotals(txs, cats, prevFrom, endOfMonth(prevFrom)).map((c) => [c.categoryId, c.amount]))
  const biggest = txs
    .filter((t) => countable(t) && t.date >= from && t.date <= to && t.amount < 0 && kindOf(t.categoryId, cats, t.amount) === 'expense')
    .sort((a, b) => a.amount - b.amount)
    .slice(0, 8)
  const name = (id: string | null) => (id ? cats.get(id)?.name ?? id : 'Ohne Kategorie')

  // Kernaussagen
  const sentences: string[] = []
  const saldo = s.income - s.expenses - s.savings
  sentences.push(saldo >= 0 ? `Du hast ${fmtEur0(saldo)} mehr eingenommen als ausgegeben und gespart.` : `Du hast ${fmtEur0(-saldo)} mehr ausgegeben als reinkam.`)
  if (s.income) sentences.push(`Deine Sparquote lag bei ${fmtPct(s.savingsRate)}${p.income ? ` (Vormonat ${fmtPct(p.savingsRate)})` : ''}.`)
  if (exp[0]) sentences.push(`Größter Posten war ${name(exp[0].categoryId)} mit ${fmtEur0(exp[0].amount)} (${fmtPct(exp[0].amount / (s.expenses || 1))} der Ausgaben).`)
  const movers = exp.map((e) => ({ ...e, diff: e.amount - (prevExp.get(e.categoryId) ?? 0) })).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff))
  if (movers[0] && Math.abs(movers[0].diff) > 2000) sentences.push(`${name(movers[0].categoryId)} ${movers[0].diff > 0 ? 'stieg' : 'sank'} um ${fmtEur0(Math.abs(movers[0].diff))} gegenüber dem Vormonat.`)
  const contractSum = f.contracts.reduce((x, c) => x + c.perMonth, 0)
  sentences.push(`Deine ${f.contracts.length} laufenden Verträge kosten ${fmtEur0(contractSum)} im Monat.`)
  const max = exp[0]?.amount ?? 1

  return (
    <div className="space-y-4">
      <div className="no-print flex justify-end">
        <Button variant="primary" onClick={() => window.print()}>
          <Printer size={15} /> Als PDF speichern / drucken
        </Button>
      </div>
      <article className="print-page glass mx-auto aspect-[210/297] w-full max-w-[820px] overflow-hidden rounded-[18px] bg-white/80 p-10 text-slate-900 dark:bg-white/90">
        <header className="flex items-end justify-between border-b border-slate-200 pb-4">
          <div>
            <div className="text-xs uppercase tracking-widest text-slate-500">Monatsbericht</div>
            <h1 className="font-display text-3xl font-semibold">{fmtMonth(from)}</h1>
          </div>
          <div className="text-right text-xs text-slate-500">
            Luca · erstellt {fmtMedDate(f.today)}
            <br />
            Datenstand {f.lastDate ? fmtMedDate(f.lastDate) : '—'}
          </div>
        </header>
        <ul className="mt-5 space-y-1.5 text-[15px]">
          {sentences.slice(0, 5).map((x, i) => (
            <li key={i} className="flex gap-2">
              <span className="mt-2 size-1.5 shrink-0 rounded-full bg-blue-500" />
              {x}
            </li>
          ))}
        </ul>
        <div className="mt-6 grid grid-cols-4 gap-3">
          {[
            ['Einnahmen', fmtEur0(s.income)],
            ['Ausgaben', fmtEur0(s.expenses)],
            ['Gespart', fmtEur0(s.savings)],
            ['Sparquote', fmtPct(s.savingsRate)],
          ].map(([l, v]) => (
            <div key={l} className="rounded-xl bg-slate-100 p-3">
              <div className="text-[11px] text-slate-500">{l}</div>
              <div className="text-lg font-semibold tabular">{v}</div>
            </div>
          ))}
        </div>
        <div className="mt-6 grid grid-cols-2 gap-8">
          <section>
            <h2 className="mb-2 text-sm font-semibold">Kategorien</h2>
            <table className="w-full text-xs">
              <tbody>
                {exp.slice(0, 12).map((e) => (
                  <tr key={e.categoryId ?? 'x'}>
                    <td className="py-1 pr-2">{name(e.categoryId)}</td>
                    <td className="w-24 py-1">
                      <div className="h-1.5 rounded-full" style={{ width: `${(e.amount / max) * 100}%`, background: (e.categoryId && cats.get(e.categoryId)?.color) || '#94a3b8' }} />
                    </td>
                    <td className="tabular py-1 text-right">{fmtEur0(e.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
          <section>
            <h2 className="mb-2 text-sm font-semibold">Größte Ausgaben</h2>
            <table className="w-full text-xs">
              <tbody>
                {biggest.map((t) => (
                  <tr key={t.id}>
                    <td className="py-1 pr-2 text-slate-500">{t.date.slice(8, 10)}.</td>
                    <td className="max-w-40 truncate py-1 pr-2">{t.counterparty}</td>
                    <td className="tabular py-1 text-right">{fmtEur(-t.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <h2 className="mb-2 mt-5 text-sm font-semibold">Verträge</h2>
            <table className="w-full text-xs">
              <tbody>
                {f.contracts.slice(0, 10).map((c) => (
                  <tr key={c.key}>
                    <td className="py-1 pr-2">{c.name}</td>
                    <td className="py-1 pr-2 text-slate-500">{RHYTHM_LABEL[c.rhythm]}</td>
                    <td className="tabular py-1 text-right">{fmtEur(c.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </section>
        </div>
      </article>
    </div>
  )
}
