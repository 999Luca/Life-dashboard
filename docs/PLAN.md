# Glassy – Plan (Schritt 1)
> **Stand der Umsetzung (08.12.2026):** Das Content-Studio ist gestrichen. Statt einzelner `vault_items` speichert der Tresor alle Finanzdaten als **einen** verschlüsselten Blob (Tabelle `vault`, eine Zeile pro Nutzer). Das ist einfacher und gibt weniger Metadaten preis (keine Anzahl, keine Zeitstempel einzelner Einträge). Die Einrichtung steht in `SETUP.md`.


Stand: 08.12.2026 · Status: Entwurf, wartet auf Antworten zu den offenen Fragen (unten)

---

## 1. Architektur in einem Satz

React-PWA (Vite, TS) auf Vercel; Supabase liefert Login (Magic Link), Postgres mit RLS, Edge Functions + `pg_cron` für Syncs.
**Finanzdaten verlassen den Browser nur verschlüsselt** – Supabase sieht davon nur Chiffretext, alle Finanz-Auswertungen laufen im Browser (Web Worker).
Alles andere (Training, Wetter, Kalender, Content, Gewohnheiten) liegt normal in Postgres, weil die Server-Jobs es lesen/schreiben müssen.

```
Browser (PWA)
 ├─ UI (React, Tailwind, framer-motion, Recharts, d3-sankey)
 ├─ Finanz-Engine im Web Worker  ← CSV-Parser, Regeln, Abo-Erkennung, Prognosen
 ├─ Crypto (WebCrypto AES-256-GCM, Schlüssel per Argon2id)
 └─ lokaler Cache (IndexedDB, nur entschlüsselt im RAM)
        │  nur Chiffretext für Finanzen
        ▼
Supabase (Free)
 ├─ Auth (Magic Link, Signup deaktiviert → nur du)
 ├─ Postgres + RLS (user_id = auth.uid()) auf allen Tabellen
 ├─ Edge Functions: hevy-sync, weather-sync, calendar-sync, ai-content, quote, youtube-sync
 └─ pg_cron: Hevy stündlich, Wetter alle 30 Min., Kalender alle 30 Min.
```

## 2. Verschlüsselung (Finanzen)

- Beim ersten Einrichten: zufälliger **Datenschlüssel (DEK, 256 Bit)**.
- Aus deinem Passwort wird per **Argon2id** (via `hash-wasm`, 64 MB / 3 Durchläufe) ein **Schlüssel-Schlüssel (KEK)** abgeleitet; der DEK wird damit verpackt (AES-GCM) und so in `vault_meta` gespeichert.
  → Passwort ändern = nur DEK neu verpacken, keine Daten neu verschlüsseln.
- Jeder Datensatz: `AES-256-GCM(DEK, zufällige 96-Bit-IV, JSON)`; Typ + ID als Associated Data (verhindert Vertauschen von Datensätzen).
- Automatisches Sperren nach 15 Min. Inaktivität → DEK aus dem Speicher löschen.
- Sicherung als Datei: exportiert die verschlüsselten Datensätze + `vault_meta` (ohne Passwort nutzlos, mit Passwort überall einspielbar). Optional zusätzlich Klartext-JSON-Export.
- Was Supabase trotzdem sieht (Metadaten): Anzahl der Datensätze je Sammlung und Änderungszeitpunkte. Beträge, Händler, IBANs, Kategorien: nein.

## 3. Datenmodell

Alle Tabellen haben `user_id uuid references auth.users`, `created_at`, `updated_at` und RLS `using (user_id = auth.uid())`.

### 3.1 Verschlüsselte Finanzdaten (2 Tabellen)

| Tabelle | Spalten |
|---|---|
| `vault_meta` | `user_id` (PK), `kdf` (jsonb: Algorithmus, Salt, Parameter), `wrapped_dek` (bytea), `dek_iv`, `verifier`, `version` |
| `vault_items` | `id` (uuid), `collection` (text), `iv` (bytea), `ciphertext` (bytea), `rev` (int, für Konflikte), `deleted` (bool), `updated_at` |

Sync: Browser holt alle `vault_items` mit `updated_at > letzter Sync`, entschlüsselt, legt sie in IndexedDB (verschlüsselt) und im RAM ab. Schreiben mit `rev`-Prüfung (optimistisch).

**Inhalt der `collection`s (Klartext-Schema, nur im Browser):**

| Collection | Wichtige Felder |
|---|---|
| `account` | name, art (giro/spar/depot/paypal/bar/kredit), iban, bank, startsaldo, farbe |
| `import` | datei, bank-format, konto, zeitraum von/bis, anzahl neu/duplikat, zeitpunkt (→ einzeln rückgängig) |
| `transaction` | konto, import, buchungstag, valuta, betrag (Cent, int), saldo, gegenpartei, iban_gegenpartei, verwendungszweck, kategorie, tags[], notiz, ignoriert, umbuchung (bool + Gegenbuchung), splits[{betrag, kategorie}], raw (Originalzeile), hash (für Duplikate) |
| `category` | name, farbe, icon, art (ausgabe/einnahme/sparen/neutral), fixkosten |
| `rule` | reihenfolge, aktiv, bedingungen[{feld, operator, wert}], aktionen[{typ, wert}] |
| `budget` | kategorie, betrag/Monat |
| `contract` | erkannter Schlüssel (Händler-Normalform), status (aktiv/beendet/pausiert/kein_vertrag), laufzeitende, kündigungsfrist, erinnerung (7/14/30), notiz – *Erkennung selbst wird jedes Mal berechnet, gespeichert werden nur deine Overrides* |
| `planned` | name, betrag, datum ca., erledigt_durch (transaction-id) |
| `credit_card` | offener betrag, abrechnungstag, erledigt_durch |
| `goal` | name, zielbetrag, zieldatum, konto/empfänger-match, startbetrag |
| `asset` | name, art (depot/tagesgeld/kredit/sonstiges), isin, anteile, sparplan-config |
| `asset_value` | asset, datum, wert (manuelle Stände + abgerufene Kurse) |
| `bank_format` | gespeicherte Spaltenzuordnung für unbekannte CSVs |
| `settings` | Lohn-Erkennung, Kachel-Layout, Lock-Timeout … |

Beträge immer als **ganze Cent** (keine Rundungsfehler).

### 3.2 Normale Tabellen (nicht-Finanzen)

| Tabelle | Zweck |
|---|---|
| `profiles` | Name, Zeitzone, Theme, Wohnort-Koordinaten |
| `sync_status` | `source` (hevy/weather/calendar/youtube/quote), `last_run`, `last_success`, `last_error`, `items` → speist „Live / Stand 06.12. / Fehler“ in jeder Karte |
| `hevy_workouts` | hevy_id (unique), titel, start, ende, dauer, übungen (jsonb), sätze, volumen_kg, lauf_km, quelle (api/csv) |
| `weather_cache` | Zeitpunkt, aktuelle Werte + Stunden/Tage (jsonb) |
| `calendar_events` | uid, titel, start, ende, ganztägig, kalender |
| `week_template` | Wochentag, Start, Ende, Titel, Typ (arbeit/gym/fußball/…) – dein fester Alltag |
| `todos` | titel, erledigt, fällig, reihenfolge |
| `habits` / `habit_checks` | Gewohnheit (Name, Ziel/Woche, Farbe) / Haken pro Tag |
| `content_items` | Board-Karte: titel, status (idee/in_arbeit/geplant/gepostet), format, konzept (jsonb aus KI), geplant_für, plattformen |
| `content_metrics` | item, plattform, datum, views, likes, kommentare, shares, neue_follower, quelle (manuell/api) |
| `follower_snapshots` | plattform, datum, follower, ø live-zuschauer |
| `ai_runs` | art (entwickeln/verbessern/wochenplan/analyse), modell, tokens, kosten_cent, zeitpunkt – **ohne Prompt-Inhalte** → Kostenanzeige |

Secrets (Hevy-Key, Anthropic-Key, ICS-URL, YouTube-Key) liegen **nur** in Supabase Secrets, nie in Tabellen oder im Bundle.

## 4. API-Anbieter & Kosten

| Zweck | Anbieter | Kosten | Anmerkung |
|---|---|---|---|
| Hosting | Vercel Hobby | 0 € | private Nutzung erlaubt |
| DB/Auth/Functions/Cron | Supabase Free | 0 € | 500 MB DB, 500k Function-Aufrufe/Monat – wir brauchen ~3.000 |
| Training | Hevy API (`api.hevyapp.com/v1`) | 0 € extra | braucht Hevy Pro; Fallback CSV-Export |
| Wetter | Open-Meteo | 0 € | kein Key; Unterwilflingen ≈ 48,92° N / 10,34° E (prüfe ich noch) |
| Kalender | ICS-Link (Google „geheime Adresse“ / iCloud öffentlicher Kalender) | 0 € | Abruf serverseitig wegen CORS + Geheimhaltung der URL |
| KI Content-Studio | Claude API, Modell **Claude Opus 5.5** (4 $/20 $ pro Mio. Tokens) | ca. 1–3 €/Monat | ~0,05–0,08 $ pro Konzept → 30–40 Anfragen/Monat ≈ 2–3 $. Wenn's knapper sein soll: Sonnet 5.5 (halber Preis) – deine Entscheidung |
| YouTube-Stats | YouTube Data API v3 | 0 € | 10.000 Einheiten/Tag reichen locker |
| TikTok-Stats | TikTok Display API | 0 € | braucht eine registrierte, geprüfte App → **Start mit manueller Eingabe**, API später versuchen |
| ETF-Kurse | Edge Function: ISIN → Kurs (Kandidaten: OpenFIGI-Mapping + freier Kurs-Endpoint, oder Börse-Kurs-Seite per ISIN) | 0 € | Es wird **nur die ISIN** gesendet; Anteile/Wert rechnet der Browser. Anbieter teste ich in Schritt „Kurse“, kostenlose Kurs-APIs sind wackelig |

**Supabase-Pausierung:** Der stündliche Hevy-Cron ruft die Edge Function über `pg_net` per HTTP auf. Ob Supabase das als Aktivität zählt, ist nicht offiziell garantiert – falls das Projekt trotzdem pausiert, kommt ein kostenloser GitHub-Actions-Ping (1×/Tag) dazu. Ich prüfe das nach der ersten Woche.

## 5. Ordnerstruktur

```
.
├─ index.html, vite.config.ts, tailwind.config.ts, tsconfig.json
├─ public/                  # PWA-Icons, manifest.webmanifest, Hintergrundbilder
├─ src/
│  ├─ main.tsx, App.tsx
│  ├─ app/                  # Router, Layout (Pillen-Nav, Seitenleiste, Tab-Leiste), Providers, Theme
│  ├─ components/
│  │  ├─ ui/                # GlassCard, Pill, Chip, KpiCard, Sparkline, Ring, Dialog, Dropdown, CommandPalette …
│  │  └─ charts/            # BarChart (hervorgehobene Periode), Sankey, Heatmap, Forecast-Linie, Zyklus-Balken
│  ├─ features/
│  │  ├─ overview/          # Startseite inkl. anpassbarer Kacheln
│  │  ├─ finance/
│  │  │  ├─ import/         # Drag&Drop, Format-Erkennung, Spaltenzuordnung, Import-Bilanz
│  │  │  ├─ transactions/   # virtualisierte Liste, Suche, Detaildialog, Abarbeiten-Modus
│  │  │  ├─ rules/ flow/ budgets/ contracts/ goals/ wealth/ report/ settings/
│  │  ├─ training/ today/ content/ habits/
│  ├─ lib/
│  │  ├─ supabase.ts
│  │  ├─ crypto/            # kdf.ts, vault.ts, lock.ts
│  │  ├─ finance/           # reine Funktionen, getestet: parse/, dedupe, rules, recurring, payday, forecast, budgets, goals, wealth, search-syntax
│  │  ├─ period.ts          # Zeitraum-Logik + URL-Sync
│  │  └─ format.ts          # €, Datum, relative Zeit („Stand gestern“)
│  ├─ workers/finance.worker.ts
│  ├─ store/                # Zustand-Stores (Vault, UI, Layout)
│  └─ demo/                 # Beispieldaten-Generator (realistischer Lohnzyklus, Abos, Sparrate)
├─ supabase/
│  ├─ migrations/           # SQL inkl. RLS-Policies + Cron-Jobs
│  └─ functions/            # hevy-sync, weather-sync, calendar-sync, ai-content, youtube-sync, quote
└─ tests/                   # Vitest für lib/finance + lib/crypto, Playwright-Smoke für UI
```

Zusätzliche Libs: `zustand` (State), `@tanstack/react-virtual`, `@dnd-kit` (Kacheln/Regeln sortieren), `papaparse` (CSV), `hash-wasm` (Argon2id), `vite-plugin-pwa`, `date-fns`, `cmdk` (Befehlspalette), `vitest`.

## 6. Reihenfolge

1. ✅ Plan (dieses Dokument)
2. UI-Gerüst mit Beispieldaten: Layout, Glas-Design, Hell/Dunkel, responsive, PWA – **Design-Abnahme durch dich**
3. Finanzen 1.1–1.12 inkl. Verschlüsselung (in Teil-Schritten: Import → Buchungen/Regeln → Startseite → Auswertungen → Verträge/Sparziele/Vermögen → Bericht/Einstellungen)
4. Hevy → 5. Wetter + Kalender + Tagesübersicht → 6. KI-Content-Studio → 7. Kurse → 8. Gewohnheiten

Nach jedem Schritt: was du einrichten musst + Tests.
