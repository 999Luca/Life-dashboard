import { KeyRound, Lock, ShieldCheck } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button, GlassCard } from '@/components/ui/Glass'
import { useFinance } from '@/store/finance'

/** Zeigt Tresor einrichten / entsperren, bevor Finanzdaten sichtbar werden. */
export function VaultGate({ children, compact }: { children: ReactNode; compact?: boolean }) {
  const { status, setup, unlock } = useFinance()
  const [pw, setPw] = useState('')
  const [pw2, setPw2] = useState('')
  const [demo, setDemo] = useState(true)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)

  if (status === 'unlocked') return <>{children}</>
  if (status === 'loading') return <div className="text-muted p-8 text-center text-sm">Tresor wird geladen …</div>

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErr(null)
    if (status === 'new') {
      if (pw.length < 8) return setErr('Mindestens 8 Zeichen.')
      if (pw !== pw2) return setErr('Passwörter stimmen nicht überein.')
    }
    setBusy(true)
    try {
      if (status === 'new') await setup(pw, demo)
      else await unlock(pw)
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
      setPw('')
      setPw2('')
    }
  }

  return (
    <div className={compact ? '' : 'mx-auto max-w-md py-8'}>
      <GlassCard hover={false} className="p-7">
        <div className="mb-5 flex items-center gap-3">
          <div className="grid size-12 place-items-center rounded-2xl bg-accent/20 text-accent-glow">{status === 'new' ? <ShieldCheck /> : <Lock />}</div>
          <div>
            <h2 className="font-display text-xl font-semibold">{status === 'new' ? 'Finanz-Tresor einrichten' : 'Finanzen entsperren'}</h2>
            <p className="text-muted text-sm">{status === 'new' ? 'Deine Kontodaten werden im Browser verschlüsselt (AES-256).' : 'Gesperrt nach Inaktivität.'}</p>
          </div>
        </div>
        <form onSubmit={submit} className="space-y-3">
          <input className="field" type="password" autoComplete={status === 'new' ? 'new-password' : 'current-password'} placeholder="Passwort" value={pw} onChange={(e) => setPw(e.target.value)} autoFocus />
          {status === 'new' && (
            <>
              <input className="field" type="password" autoComplete="new-password" placeholder="Passwort wiederholen" value={pw2} onChange={(e) => setPw2(e.target.value)} />
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" checked={demo} onChange={(e) => setDemo(e.target.checked)} className="accent-blue-500" /> Mit Beispieldaten starten
              </label>
              <p className="rounded-2xl bg-amber-400/10 p-3 text-xs text-amber-700 dark:text-amber-200">
                Passwort vergessen = Daten weg. Niemand (auch Supabase nicht) kann sie wiederherstellen. Speichere regelmäßig eine Sicherung.
              </p>
            </>
          )}
          {err && <p className="text-sm text-rose-500">{err}</p>}
          <Button variant="primary" className="w-full" disabled={busy}>
            <KeyRound size={16} /> {busy ? 'Moment …' : status === 'new' ? 'Tresor anlegen' : 'Entsperren'}
          </Button>
        </form>
      </GlassCard>
    </div>
  )
}
