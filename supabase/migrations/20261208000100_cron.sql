-- Zeitpläne: Hevy stündlich, Kalender alle 30 Minuten.
-- Voraussetzung (einmalig im SQL-Editor, siehe SETUP.md):
--   select vault.create_secret('https://<projekt>.supabase.co', 'project_url');
--   select vault.create_secret('<langes-zufälliges-secret>', 'cron_secret');
create extension if not exists pg_cron;
create extension if not exists pg_net;

create or replace function public.glassy_call(fn text) returns void
language plpgsql security definer set search_path = public as $$
declare
  base text := (select decrypted_secret from vault.decrypted_secrets where name = 'project_url');
  secret text := (select decrypted_secret from vault.decrypted_secrets where name = 'cron_secret');
begin
  perform net.http_post(
    url := base || '/functions/v1/' || fn,
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
end $$;
revoke all on function public.glassy_call(text) from public, anon, authenticated;

select cron.unschedule(jobname) from cron.job where jobname in ('glassy-hevy', 'glassy-calendar');
select cron.schedule('glassy-hevy', '7 * * * *', $$select public.glassy_call('hevy-sync')$$);
select cron.schedule('glassy-calendar', '*/30 * * * *', $$select public.glassy_call('calendar-sync')$$);
