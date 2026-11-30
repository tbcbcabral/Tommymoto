-- Daily data snapshots inside the database (layer 1 of the backups; see docs/BACKUPS.md).
-- Protects against bad writes (e.g. a device uploading stale copies) — not against losing
-- the whole project; the weekly encrypted off-site dump covers that.
--
-- * backup.snapshots: one row per snapshot, every app table as a JSON array.
-- * Schema `backup` is not exposed by the API and not in the PowerSync publication.
-- * Retention: every snapshot from the last 30 days, then the first one of each month, forever
--   (a snapshot is ~100 KB, so years of monthly copies cost nothing).

CREATE SCHEMA IF NOT EXISTS backup;
REVOKE ALL ON SCHEMA backup FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS backup.snapshots (
  id bigserial PRIMARY KEY,
  taken_at timestamptz NOT NULL DEFAULT now(),
  row_counts jsonb NOT NULL,
  data jsonb NOT NULL
);
REVOKE ALL ON backup.snapshots FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION backup.take_snapshot()
RETURNS bigint
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public, backup AS $$
DECLARE
  tables text[] := ARRAY['vehicles','refueling_events','maintenance_events','service_items',
                         'accessories','expenses','reminders','service_aliases'];
  t text;
  rows jsonb;
  data jsonb := '{}'::jsonb;
  counts jsonb := '{}'::jsonb;
  new_id bigint;
BEGIN
  FOREACH t IN ARRAY tables LOOP
    EXECUTE format('SELECT COALESCE(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) FROM public.%I x', t) INTO rows;
    data := data || jsonb_build_object(t, rows);
    counts := counts || jsonb_build_object(t, jsonb_array_length(rows));
  END LOOP;

  INSERT INTO backup.snapshots (row_counts, data) VALUES (counts, data) RETURNING id INTO new_id;

  -- Thin out: keep the last 30 days, and the first snapshot of every older month.
  DELETE FROM backup.snapshots s
  WHERE s.taken_at < now() - interval '30 days'
    AND s.id <> (SELECT min(s2.id) FROM backup.snapshots s2
                 WHERE date_trunc('month', s2.taken_at) = date_trunc('month', s.taken_at));
  RETURN new_id;
END;
$$;
REVOKE ALL ON FUNCTION backup.take_snapshot() FROM PUBLIC, anon, authenticated;

-- Every day at 03:17 UTC.
SELECT cron.schedule('daily-data-snapshot', '17 3 * * *', $$SELECT backup.take_snapshot();$$);

-- First snapshot right away.
SELECT backup.take_snapshot();
