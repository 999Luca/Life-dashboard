// Letzter Kurs für eine ISIN. Es wird ausschließlich die ISIN an den Kursanbieter geschickt –
// keine Stückzahl, kein Depotwert. Nur für eingeloggte Nutzer.
import { admin, callerUserIds, cors, json } from '../_shared/auth.ts'

const UA = { 'User-Agent': 'Mozilla/5.0 (Glassy)' }

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  const users = await callerUserIds(req, admin())
  if (!users) return json({ error: 'unauthorized' }, 401)
  const { isin } = await req.json().catch(() => ({}))
  if (typeof isin !== 'string' || !/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(isin)) return json({ error: 'ungültige ISIN' }, 400)
  try {
    // 1) ISIN → Symbol (Yahoo-Suche, bevorzugt Xetra in EUR)
    const s = await fetch(`https://query2.finance.yahoo.com/v1/finance/search?q=${isin}&quotesCount=10&newsCount=0`, { headers: UA })
    const quotes = ((await s.json()).quotes ?? []) as { symbol: string; exchange?: string; longname?: string; shortname?: string }[]
    const pick = quotes.find((q) => q.symbol.endsWith('.DE')) ?? quotes[0]
    if (!pick) return json({ error: 'ISIN nicht gefunden' }, 404)
    // 2) Letzter Schlusskurs
    const c = await fetch(`https://query2.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(pick.symbol)}?range=5d&interval=1d`, { headers: UA })
    const meta = (await c.json()).chart?.result?.[0]?.meta
    if (!meta?.regularMarketPrice) return json({ error: 'kein Kurs' }, 404)
    if (meta.currency && meta.currency !== 'EUR') return json({ error: `Kurs nur in ${meta.currency} verfügbar` }, 422)
    return json({ price: meta.regularMarketPrice, date: new Date(meta.regularMarketTime * 1000).toISOString().slice(0, 10), name: pick.longname ?? pick.shortname, symbol: pick.symbol })
  } catch {
    return json({ error: 'Kursabfrage fehlgeschlagen' }, 502)
  }
})
