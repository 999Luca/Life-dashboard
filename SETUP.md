# Glassy – Einrichtung

Die App läuft auch **ohne** Supabase: Dann liegt alles nur auf dem aktuellen Gerät, die Finanzen verschlüsselt in IndexedDB. Supabase brauchst du für Sync zwischen Geräten, für Hevy, für den Kalender und für ETF-Kurse.

## 0. Lokal starten

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # 18 Tests (Krypto, CSV, Lohn, Verträge, Budgets …)
npm run build
```

Zum Ausprobieren unter **Finanzen** ein Passwort setzen und „Mit Beispieldaten starten“ anhaken. Unter Finanzen → Einstellungen lassen sich die Beispieldaten wieder entfernen.

## 1. Supabase-Projekt (Free Tier)

1. Auf supabase.com ein neues Projekt anlegen, Region **Frankfurt (eu-central-1)**.
2. **Authentication → Sign In / Providers → Email:** aktiv lassen, *Confirm email* an.
3. **Authentication → Users → Add user → Send invitation** an deine eigene Mail. Das ist der einzige Account.
4. **Danach Registrierung abschalten:** Authentication → Sign In / Providers → *Allow new users to sign up* **aus**. Die App fragt den Magic Link mit `shouldCreateUser: false` an, es kann also niemand Neues dazukommen.
5. **Authentication → URL Configuration:** Site URL = deine Vercel-URL, unter Redirect URLs zusätzlich `http://localhost:5173`.

## 2. Datenbank

Mit der Supabase-CLI:

```bash
npx supabase login
npx supabase link --project-ref <projekt-ref>
npx supabase db push          # spielt supabase/migrations/*.sql ein
```

Alternativ kopierst du beide Dateien aus `supabase/migrations/` nacheinander in den SQL-Editor.

**Vor** der Cron-Migration einmalig im SQL-Editor ausführen:

```sql
select vault.create_secret('https://<projekt-ref>.supabase.co', 'project_url');
select vault.create_secret('<langes-zufälliges-secret>', 'cron_secret');
```

Ein Secret erzeugst du zum Beispiel mit `openssl rand -hex 32`. Den Wert brauchst du in Schritt 3 noch einmal.

Auf allen Tabellen ist RLS aktiv:
- `vault`: Lesen und Schreiben nur der eigenen Zeile. Dort liegt nur Chiffretext.
- `hevy_workouts`, `calendar_events`, `sync_status`: nur Lesen. Geschrieben wird ausschließlich von den Edge Functions.

## 3. Edge Functions und Secrets

```bash
npx supabase secrets set HEVY_API_KEY=<dein-hevy-key>
npx supabase secrets set ICS_URL="<geheimer-ics-link>"          # mehrere mit Leerzeichen getrennt
npx supabase secrets set CRON_SECRET=<gleicher-wert-wie-cron_secret>
npx supabase secrets set ALLOWED_ORIGIN=https://<deine-app>.vercel.app
npx supabase functions deploy hevy-sync
npx supabase functions deploy calendar-sync
npx supabase functions deploy quote
```

Woher die Werte kommen:
- **Hevy-API-Key:** braucht Hevy Pro. In der Hevy-App unter Settings → Developer, oder auf hevy.com/settings?developer.
- **ICS-Link:**
  - Google Kalender: Einstellungen → Kalender → „Privatadresse im iCal-Format“.
  - iCloud: Kalender freigeben → „Öffentlicher Kalender“.
  - Dieser Link ist wie ein Passwort: Er liegt nur als Secret auf dem Server.
- **Zeitplan:** Hevy wird stündlich zur Minute 7 abgeholt, der Kalender alle 30 Minuten. Das Wetter holt der Browser direkt bei Open-Meteo, ohne Key, mit 30 Minuten Cache.
- **ETF-Kurse:** Die Function `quote` sendet nur die ISIN an Yahoo Finance (inoffiziell, ohne Key). Stückzahlen und Depotwerte verlassen deinen Browser nie.

## 4. Vercel

1. Repository bei Vercel importieren. Framework „Vite“ wird erkannt; Build `npm run build`, Output `dist`.
2. Environment Variables:
   - `VITE_SUPABASE_URL` = `https://<projekt-ref>.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = der *anon/publishable* Key aus Project Settings → API

   Beide sind öffentlich gedacht; den Schutz übernimmt RLS. Den **service_role**-Key nie im Frontend oder bei Vercel eintragen.
3. Deploy. Danach die URL in Supabase (Schritt 1.5) und in `ALLOWED_ORIGIN` eintragen.
4. Auf dem Handy die Seite öffnen und „Zum Home-Bildschirm“ wählen. Dann läuft sie als PWA.

## 5. Testen

- [ ] Einstellungen → Magic Link an deine Mail, Link öffnen, „Angemeldet als …“ erscheint.
- [ ] Finanzen → Passwort setzen. In der Tabelle `vault` steht nur Base64-Kauderwelsch.
- [ ] Echte CSV aus der VR-Banking-App importieren. Prüfen: Format erkannt, Kontostand korrekt, Lohn erkannt.
- [ ] Zweites Gerät: anmelden, Tresor mit demselben Passwort entsperren. Die Daten sind da.
- [ ] Training → „Jetzt syncen“. Die Workouts aus Hevy erscheinen.
- [ ] Tag → Termine aus dem Kalender erscheinen in der Zeitleiste (nach spätestens 30 Minuten oder einem manuellen Aufruf der Function).
- [ ] Vermögen → ETF-Depot → „Kurse abrufen“. **Die ISINs in den Beispieldaten sind Platzhalter**, bitte trage deine echten ein.

## Wichtig

- **Das Finanz-Passwort ist nicht wiederherstellbar.** Ohne Passwort sind die Daten weg, das ist Absicht (Ende-zu-Ende). Exportiere unter Finanzen → Einstellungen regelmäßig ein verschlüsseltes Backup.
- Nach 15 Minuten ohne Aktivität sperrt sich der Tresor. Die Zeit lässt sich einstellen.
