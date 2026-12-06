-- Keep the free PowerSync instance alive (docs: free instances with "no deploys or client
-- connections for over 7 days will be deprovisioned").
--
-- Daily, pg_cron calls the powersync-keepalive edge function, which signs in as a dedicated
-- account that owns no vehicles and opens a real sync connection for a few seconds.
-- The account's password is random, generated here, and lives only in Vault.

-- The project's password policy needs upper, lower, digit and symbol; the fixed affixes cover
-- those, the random middle provides the strength.
SELECT vault.create_secret('Kp!7' || encode(extensions.gen_random_bytes(24), 'hex') || 'Zx#2', 'keepalive_password')
WHERE NOT EXISTS (SELECT 1 FROM vault.decrypted_secrets WHERE name = 'keepalive_password');

-- Credentials for the edge function; service role only.
CREATE OR REPLACE FUNCTION public.keepalive_config()
RETURNS TABLE (email text, password text, cron_secret text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    'powersync-keepalive@tommymoto.example'::text,
    (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'keepalive_password'),
    (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'reminders_cron_secret');
$$;
REVOKE ALL ON FUNCTION public.keepalive_config() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.keepalive_config() TO service_role;

-- Daily at 04:23 UTC. Uses the reminders job secret to call the function.
SELECT cron.schedule('powersync-keepalive-daily', '23 4 * * *', $$
  SELECT net.http_post(
    url := 'https://mubjklmroxoooywwjkel.supabase.co/functions/v1/powersync-keepalive',
    headers := jsonb_build_object('Content-Type','application/json','x-cron-secret',
      (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'reminders_cron_secret')),
    body := '{}'::jsonb, timeout_milliseconds := 30000);
$$);
