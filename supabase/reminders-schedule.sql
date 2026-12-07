-- =====================================================================
-- Daily reminders at 7am (UK winter time). Run once.
-- First turn on two extensions: Database > Extensions > pg_cron and pg_net.
-- Replace YOUR-PROJECT-REF and YOUR-CRON-SECRET (the same secret you saved
-- as CRON_SECRET in Edge Functions > Secrets).
-- =====================================================================
select cron.schedule(
  'portal-daily-reminders',
  '0 7 * * *',
  $$
  select net.http_post(
    url := 'https://YOUR-PROJECT-REF.supabase.co/functions/v1/reminders',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', 'YOUR-CRON-SECRET'),
    body := '{}'::jsonb
  );
  $$
);
