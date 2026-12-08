import { Command } from 'cmdk'
import { AnimatePresence, motion } from 'framer-motion'
import { useNavigate } from 'react-router-dom'
import { useUi } from '@/store/ui'
import { useFinance } from '@/store/finance'

const FIN = [
  ['heute', 'Finanzen · Heute', 'g f'],
  ['buchungen', 'Buchungen', 'g b'],
  ['abarbeiten', 'Buchungen abarbeiten', ''],
  ['geldfluss', 'Geldfluss', 'g g'],
  ['budgets', 'Budgets', ''],
  ['vertraege', 'Verträge & Abos', 'g v'],
  ['sparziele', 'Sparziele', ''],
  ['vermoegen', 'Vermögen', ''],
  ['regeln', 'Regeln', ''],
  ['import', 'CSV importieren', 'i'],
  ['bericht', 'Monatsbericht', ''],
  ['einstellungen', 'Finanz-Einstellungen', ''],
]

export function CommandPalette() {
  const { paletteOpen, setPalette, toggleTheme } = useUi()
  const nav = useNavigate()
  const lock = useFinance((s) => s.lock)
  const go = (to: string) => {
    nav(to)
    setPalette(false)
  }
  return (
    <AnimatePresence>
      {paletteOpen && (
        <motion.div className="fixed inset-0 z-50 flex items-start justify-center p-4 pt-[12vh]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={() => setPalette(false)} />
          <motion.div initial={{ y: -10, scale: 0.98 }} animate={{ y: 0, scale: 1 }} className="glass-strong relative w-full max-w-xl overflow-hidden rounded-3xl">
            <Command label="Befehle" loop onKeyDown={(e) => e.key === 'Escape' && setPalette(false)}>
              <Command.Input autoFocus placeholder="Wohin? Was tun? …" className="w-full border-b border-hairline bg-transparent px-5 py-4 text-base outline-none" />
              <Command.List className="max-h-[50vh] overflow-y-auto p-2">
                <Command.Empty className="text-muted p-4 text-sm">Nichts gefunden.</Command.Empty>
                <Group heading="Seiten">
                  <Item onSelect={() => go('/')}>Übersicht</Item>
                  <Item onSelect={() => go('/training')}>Training</Item>
                  <Item onSelect={() => go('/tag')}>Tagesübersicht</Item>
                  <Item onSelect={() => go('/ziele')}>Ziele & Gewohnheiten</Item>
                  <Item onSelect={() => go('/einstellungen')}>Einstellungen</Item>
                </Group>
                <Group heading="Finanzen">
                  {FIN.map(([v, l, k]) => (
                    <Item key={v} onSelect={() => go(v === 'abarbeiten' ? '/finanzen/buchungen?q=ist:unkategorisiert&mode=triage' : `/finanzen/${v}`)} shortcut={k}>
                      {l}
                    </Item>
                  ))}
                  <Item onSelect={() => go('/finanzen/buchungen?q=ist:unkategorisiert')}>Unkategorisierte Buchungen</Item>
                </Group>
                <Group heading="Aktionen">
                  <Item onSelect={() => { toggleTheme(); setPalette(false) }}>Hell/Dunkel umschalten</Item>
                  <Item onSelect={() => { lock(); setPalette(false) }}>Finanzen sperren</Item>
                </Group>
              </Command.List>
            </Command>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}

function Group({ heading, children }: { heading: string; children: React.ReactNode }) {
  return (
    <Command.Group heading={heading} className="[&_[cmdk-group-heading]]:text-muted mb-1 [&_[cmdk-group-heading]]:px-3 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:uppercase [&_[cmdk-group-heading]]:tracking-wider">
      {children}
    </Command.Group>
  )
}

function Item({ children, onSelect, shortcut }: { children: React.ReactNode; onSelect: () => void; shortcut?: string }) {
  return (
    <Command.Item onSelect={onSelect} className="flex cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-sm data-[selected=true]:bg-accent data-[selected=true]:text-white">
      {children}
      {shortcut && <kbd className="text-muted rounded bg-white/10 px-1.5 text-[10px]">{shortcut}</kbd>}
    </Command.Item>
  )
}
