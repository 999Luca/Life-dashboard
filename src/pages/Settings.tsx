import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { CheckCircle2, CircleDashed, LogOut, Mail, Moon, Sun } from 'lucide-react'
import { Button, CardHeader, GlassCard, Segmented } from '@/components/ui/Glass'
import { supabase } from '@/lib/supabase'
import { useUi } from '@/store/ui'
import { useFinance } from '@/store/finance'

export default function Settings() {
  const { theme, setTheme } = useUi()
  const fin = useFinance()
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [user, setUser] = useState<string | null>(null)
  const [err, setErr] = useState<string | null>(null)
  useEffect(() => {
    if (!supabase) return
    void supabase.auth.getSession().then(({ data }) => setUser(data.session?.user.email ?? null))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setUser(s?.user.email ?? null))
    return () => data.subscription.unsubscribe()
  }, [])
  const login = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!supabase) return
    const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin, shouldCreateUser: false } })
    if (error) setErr(error.message)
    else setSent(true)
  }
  const steps = [
    { ok: !!supabase, label: 'Supabase-Projekt verbunden (VITE_SUPABASE_URL / ANON_KEY)' },
    { ok: !!user, label: 'Per Magic Link angemeldet' },
    { ok: fin.status !== 'new', label: 'Finanz-Tresor eingerichtet' },
  ]
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <h1 className="font-display px-1 text-3xl font-semibold tracking-tight">Einstellungen</h1>
      <GlassCard hover={false}>
        <CardHeader title="Darstellung" />
        <Segmented
          value={theme}
          onChange={setTheme}
          options={[
            { value: 'dark', label: <span className="flex items-center gap-1"><Moon size={12} /> Dunkel</span> },
            { value: 'light', label: <span className="flex items-center gap-1"><Sun size={12} /> Hell</span> },
          ]}
        />
      </GlassCard>
      <GlassCard hover={false}>
        <CardHeader title="Konto & Sync" subtitle="Alles, was du einträgst, landet in Supabase und ist auf allen Geräten gleich" />
        <div className="mb-4 space-y-2">
          {steps.map((s) => (
            <div key={s.label} className="flex items-center gap-2 text-sm">
              {s.ok ? <CheckCircle2 size={16} className="text-emerald-400" /> : <CircleDashed size={16} className="text-muted" />}
              <span className={s.ok ? '' : 'text-muted'}>{s.label}</span>
            </div>
          ))}
        </div>
        {!supabase ? (
          <p className="text-muted text-sm">Läuft gerade nur lokal auf diesem Gerät (verschlüsselt in IndexedDB). Einrichtung: siehe <code>SETUP.md</code> im Repo.</p>
        ) : user ? (
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm">Angemeldet als {user}</span>
            <Button size="sm" onClick={() => void supabase!.auth.signOut()}>
              <LogOut size={14} /> Abmelden
            </Button>
          </div>
        ) : sent ? (
          <p className="text-sm text-emerald-400">Link verschickt – schau in dein Postfach.</p>
        ) : (
          <form onSubmit={login} className="flex gap-2">
            <input className="field" type="email" required placeholder="deine@mail.de" value={email} onChange={(e) => setEmail(e.target.value)} />
            <Button variant="primary">
              <Mail size={14} /> Magic Link
            </Button>
          </form>
        )}
        {err && <p className="mt-2 text-sm text-rose-400">{err}</p>}
      </GlassCard>
      <GlassCard hover={false}>
        <CardHeader title="Datenquellen" />
        <ul className="space-y-2 text-sm">
          <li><b>Konto:</b> nur CSV-Import aus der Banking-App – keine Bankanbindung. <Link to="/finanzen/import" className="text-accent-glow">Import</Link></li>
          <li><b>Hevy:</b> stündlich per Edge Function (API-Key als Supabase Secret, braucht Hevy Pro). Fallback: CSV-Export unter Training.</li>
          <li><b>Wetter:</b> Open-Meteo für Unterwilflingen, alle 30 Min.</li>
          <li><b>Kalender:</b> geheimer ICS-Link (Google/Apple) als Supabase Secret, Edge Function alle 30 Min.</li>
          <li><b>ETF-Kurse:</b> auf Knopfdruck, nur die ISIN wird gesendet.</li>
        </ul>
      </GlassCard>
      <p className="text-muted px-1 text-xs">Tastatur: ⌘/Ctrl + K öffnet die Befehlspalette.</p>
    </div>
  )
}
