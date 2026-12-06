-- Run ONCE in a new Supabase project right after restoring app.dump (see docs/BACKUPS.md).
-- Re-applies what a pg_dump of the public/backup schemas cannot carry.

-- 1. Permissions. A new project grants every new public function to anon/authenticated by
--    default, and the dump does not revoke that. These expose secrets and must stay
--    service-role only.
REVOKE ALL ON FUNCTION public.due_reminders() FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.reminders_push_config() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.due_reminders() TO service_role;
GRANT EXECUTE ON FUNCTION public.reminders_push_config() TO service_role;
REVOKE ALL ON FUNCTION public.keepalive_config() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.keepalive_config() TO service_role;
REVOKE ALL ON SCHEMA backup FROM PUBLIC, anon, authenticated;
REVOKE ALL ON ALL TABLES IN SCHEMA backup FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION backup.take_snapshot() FROM PUBLIC, anon, authenticated;

-- 2. PowerSync replicates through this publication; without it the app syncs nothing.
CREATE PUBLICATION powersync FOR TABLE public.vehicles, public.refueling_events, public.maintenance_events,
  public.service_items, public.accessories, public.expenses, public.reminders;

-- 3. Private photo storage (files themselves are not in the backups).
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('photos', 'photos', false, 10485760, ARRAY['image/jpeg','image/png','image/webp','image/heic'])
ON CONFLICT (id) DO NOTHING;
CREATE POLICY "photos_select_own" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'photos' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "photos_insert_own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'photos' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "photos_update_own" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'photos' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "photos_delete_own" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'photos' AND (storage.foldername(name))[1] = auth.uid()::text);

-- 4. Scheduled jobs.
CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;
SELECT cron.schedule('daily-data-snapshot', '17 3 * * *', $$SELECT backup.take_snapshot();$$);
-- The reminders job also needs the Vault secrets, the send-reminders edge function and the
-- project URL updated in supabase/migrations/20261128_reminders_cron.sql (it names the old
-- project). Do those first, then run that file. See docs/BACKUPS.md.
-- The PowerSync keep-alive job: deploy the powersync-keepalive edge function, then run
-- supabase/migrations/20261206_powersync_keepalive.sql with the new project URL (it creates its
-- own Vault password; the keep-alive account is created on its first run).
