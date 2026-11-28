-- Server-side reminders: a daily job finds due reminders and sends web push notifications.
-- Secrets (VAPID private key, cron secret) live in Vault, created outside this file:
--   vault.create_secret('<private key>', 'vapid_private_key');
--   vault.create_secret('<public key>',  'vapid_public_key');
--   vault.create_secret('<random>',      'reminders_cron_secret');

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;

-- Browsers/devices that asked for push notifications.
CREATE TABLE IF NOT EXISTS public.push_subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  endpoint text NOT NULL UNIQUE,
  p256dh text NOT NULL,
  auth text NOT NULL,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.push_subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users manage their own push subscriptions" ON public.push_subscriptions
  FOR ALL TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());

-- When the last push went out, so a due reminder repeats every repeat_interval_days, not daily.
ALTER TABLE public.reminders ADD COLUMN IF NOT EXISTS last_notified_at timestamptz;

-- Reminders that are due or nearly due, mirroring evaluateReminder() in src/lib/stats.ts.
-- Current odometer = the most recent reading by date (robust to one mistyped old entry).
-- Reminders for a service never logged are skipped: there is no baseline to count from.
CREATE OR REPLACE FUNCTION public.due_reminders()
RETURNS TABLE (
  reminder_id uuid, user_id uuid, vehicle_name text, service_type text,
  status text, message text, last_notified_at timestamptz, repeat_interval_days integer
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  WITH readings AS (
    SELECT vehicle_id, date, odometer FROM refueling_events WHERE odometer > 0
    UNION ALL SELECT vehicle_id, date, odometer FROM maintenance_events WHERE odometer > 0
  ),
  current_odo AS (
    SELECT DISTINCT ON (vehicle_id) vehicle_id, odometer AS odo
    FROM readings ORDER BY vehicle_id, date DESC, odometer DESC
  ),
  last_service AS (
    SELECT m.vehicle_id, lower(si.service_type) AS service, max(m.odometer) AS odo, max(m.date) AS day
    FROM maintenance_events m JOIN service_items si ON si.maintenance_event_id = m.id
    GROUP BY 1, 2
  ),
  evaluated AS (
    SELECT r.id, v.user_id, COALESCE(NULLIF(v.alias, ''), v.make || ' ' || v.model) AS vehicle_name,
           r.service_type, r.last_notified_at, r.repeat_interval_days, c.odo AS cur,
           l.odo + r.interval_kms AS km_target, r.notify_before_kms,
           (l.day + make_interval(months => r.interval_months))::date AS due_date
    FROM reminders r
    JOIN vehicles v ON v.id = r.vehicle_id AND NOT v.is_archived
    LEFT JOIN current_odo c ON c.vehicle_id = r.vehicle_id
    LEFT JOIN last_service l ON l.vehicle_id = r.vehicle_id AND l.service = lower(r.service_type)
  ),
  flagged AS (
    SELECT e.*,
      (cur >= km_target) AS km_over,
      (cur >= km_target - COALESCE(notify_before_kms, 0)) AS km_warn,
      (current_date > due_date) AS time_over,
      (current_date >= due_date - 30) AS time_warn
    FROM evaluated e
  )
  SELECT id, user_id, vehicle_name, service_type,
    CASE WHEN km_over OR time_over THEN 'overdue' ELSE 'warning' END,
    concat_ws('; ',
      CASE WHEN km_over THEN format('overdue by %s km', cur - km_target)
           WHEN km_warn THEN format('due in %s km', km_target - cur) END,
      CASE WHEN time_over THEN format('overdue since %s', due_date)
           WHEN time_warn THEN format('due on %s', due_date) END),
    last_notified_at, repeat_interval_days
  FROM flagged
  WHERE COALESCE(km_warn, false) OR COALESCE(time_warn, false);
$$;

-- Secrets for the reminders function, readable only by the service role.
CREATE OR REPLACE FUNCTION public.reminders_push_config()
RETURNS TABLE (vapid_public_key text, vapid_private_key text, cron_secret text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'vapid_public_key'),
    (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'vapid_private_key'),
    (SELECT decrypted_secret FROM vault.decrypted_secrets WHERE name = 'reminders_cron_secret');
$$;

REVOKE ALL ON FUNCTION public.due_reminders() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reminders_push_config() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.due_reminders() TO service_role;
GRANT EXECUTE ON FUNCTION public.reminders_push_config() TO service_role;
