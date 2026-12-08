-- Glassy – Grundschema. Alles mit RLS, jede Zeile gehört genau einem Nutzer.

-- 1) Finanz-Tresor: nur Chiffretext (AES-256-GCM im Browser verschlüsselt)
create table if not exists public.vault (
  user_id    uuid primary key references auth.users (id) on delete cascade,
  meta       jsonb not null,        -- Salt, Argon2-Parameter, verpackter Schlüssel (alles verschlüsselt/öffentlich unkritisch)
  iv         text  not null,
  ciphertext text  not null,
  updated_at timestamptz not null default now()
);

-- 2) Hevy-Workouts (von der Edge Function hevy-sync geschrieben)
create table if not exists public.hevy_workouts (
  id         text primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  title      text not null,
  start_time timestamptz not null,
  end_time   timestamptz not null,
  exercises  jsonb not null default '[]',
  updated_at timestamptz not null default now()
);
create index if not exists hevy_workouts_user_start on public.hevy_workouts (user_id, start_time desc);

-- 3) Kalender-Termine (aus dem geheimen ICS-Link, von calendar-sync geschrieben)
create table if not exists public.calendar_events (
  user_id uuid not null references auth.users (id) on delete cascade,
  uid     text not null,
  title   text not null,
  start   timestamptz not null,
  "end"   timestamptz,
  all_day boolean not null default false,
  primary key (user_id, uid, start)
);
create index if not exists calendar_events_user_start on public.calendar_events (user_id, start);

-- 4) Sync-Status pro Quelle (für „Daten von …“ / Fehleranzeige)
create table if not exists public.sync_status (
  user_id      uuid not null references auth.users (id) on delete cascade,
  source       text not null,
  last_run     timestamptz,
  last_success timestamptz,
  last_error   text,
  primary key (user_id, source)
);

alter table public.vault           enable row level security;
alter table public.hevy_workouts   enable row level security;
alter table public.calendar_events enable row level security;
alter table public.sync_status     enable row level security;

-- Tresor: lesen + schreiben nur die eigene Zeile
drop policy if exists vault_own on public.vault;
create policy vault_own on public.vault for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- Sync-Tabellen: nur lesen; geschrieben wird ausschließlich serverseitig (Service-Role umgeht RLS)
drop policy if exists hevy_read on public.hevy_workouts;
create policy hevy_read on public.hevy_workouts for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists cal_read on public.calendar_events;
create policy cal_read on public.calendar_events for select to authenticated using (user_id = (select auth.uid()));
drop policy if exists sync_read on public.sync_status;
create policy sync_read on public.sync_status for select to authenticated using (user_id = (select auth.uid()));

-- anon darf gar nichts
revoke all on public.vault, public.hevy_workouts, public.calendar_events, public.sync_status from anon;
