-- Run the reminders function every day at 08:37 UTC (08:37 Lisbon in winter, 09:37 in summer).
-- The function URL is public; the x-cron-secret header (from Vault) is what authorises the run.
SELECT cron.schedule(
  'send-reminders-daily',
  '37 8 * * *',
  $$
  SELECT net.http_post(
    url := 'https://mubjklmroxoooywwjkel.supabase.co/functions/v1/send-reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'reminders_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 30000
  );
  $$
);
