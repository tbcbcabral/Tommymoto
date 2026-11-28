-- Tommymoto database schema (reference). Matches the live Supabase project.
-- Safe to read; to recreate from scratch, run on an EMPTY project.
-- No data lives in this repository: it is in Supabase, protected by row-level security.

CREATE TABLE vehicles (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE CASCADE,
  make TEXT NOT NULL,
  model TEXT NOT NULL,
  year INTEGER NOT NULL,
  license_plate TEXT,
  vin TEXT,
  is_default BOOLEAN DEFAULT false,
  is_archived BOOLEAN DEFAULT false,
  default_fuel_type TEXT,
  alias TEXT,
  profile_photo_uri TEXT              -- storage path in the "photos" bucket
);

CREATE TABLE refueling_events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  vehicle_id UUID REFERENCES vehicles(id) ON DELETE CASCADE,
  date TEXT NOT NULL,                 -- YYYY-MM-DD
  liters REAL NOT NULL,
  fuel_type TEXT,
  petrol_station_brand TEXT,
  total_price REAL NOT NULL,
  odometer INTEGER NOT NULL,
  is_full_tank BOOLEAN DEFAULT true,
  receipt_image_uri TEXT
);

CREATE TABLE maintenance_events (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  vehicle_id UUID REFERENCES vehicles(id) ON DELETE CASCADE,
  date TEXT NOT NULL,
  garage TEXT,
  odometer INTEGER NOT NULL,
  receipt_image_uri TEXT
);

CREATE TABLE service_items (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  maintenance_event_id UUID REFERENCES maintenance_events(id) ON DELETE CASCADE,
  service_type TEXT NOT NULL,
  price REAL NOT NULL,
  note TEXT
);

CREATE TABLE accessories (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  vehicle_id UUID REFERENCES vehicles(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  price REAL NOT NULL,
  shop TEXT,
  date TEXT NOT NULL,
  receipt_image_uri TEXT
);

CREATE TABLE expenses (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  vehicle_id UUID REFERENCES vehicles(id) ON DELETE CASCADE,
  expense_type TEXT NOT NULL,
  price REAL NOT NULL,
  date TEXT NOT NULL,
  notes TEXT,
  receipt_image_uri TEXT
);

CREATE TABLE reminders (
  id UUID DEFAULT gen_random_uuid() PRIMARY KEY,
  vehicle_id UUID REFERENCES vehicles(id) ON DELETE CASCADE,
  service_type TEXT NOT NULL,
  interval_kms INTEGER,
  notify_before_kms INTEGER,
  interval_months INTEGER,
  repeat_interval_days INTEGER,
  active_notification_ids TEXT,       -- device-local notification ids
  created_at TIMESTAMPTZ DEFAULT timezone('utc', now()) NOT NULL
);

-- Row-level security: a user only sees rows of their own vehicles.
ALTER TABLE vehicles ENABLE ROW LEVEL SECURITY;
ALTER TABLE refueling_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE maintenance_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE service_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE accessories ENABLE ROW LEVEL SECURITY;
ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE reminders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can manage their own vehicles" ON vehicles FOR ALL USING (auth.uid() = user_id);
CREATE POLICY "Users can manage their own refueling events" ON refueling_events FOR ALL
  USING (vehicle_id IN (SELECT id FROM vehicles WHERE user_id = auth.uid()));
CREATE POLICY "Users can manage their own maintenance events" ON maintenance_events FOR ALL
  USING (vehicle_id IN (SELECT id FROM vehicles WHERE user_id = auth.uid()));
CREATE POLICY "Users can manage their own service items" ON service_items FOR ALL
  USING (maintenance_event_id IN (SELECT id FROM maintenance_events WHERE vehicle_id IN (SELECT id FROM vehicles WHERE user_id = auth.uid())));
CREATE POLICY "Users can manage their own accessories" ON accessories FOR ALL
  USING (vehicle_id IN (SELECT id FROM vehicles WHERE user_id = auth.uid()));
CREATE POLICY "Users can manage their own expenses" ON expenses FOR ALL
  USING (vehicle_id IN (SELECT id FROM vehicles WHERE user_id = auth.uid()));
CREATE POLICY "Users can manage their own reminders" ON reminders FOR ALL
  USING (vehicle_id IN (SELECT id FROM vehicles WHERE user_id = auth.uid()));

-- PowerSync replicates these tables through this publication (it must exist, or the app syncs nothing).
CREATE PUBLICATION powersync FOR TABLE vehicles, refueling_events, maintenance_events, service_items, accessories, expenses, reminders;

-- Private photo storage: files live under <user id>/..., readable only by that user.
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('photos', 'photos', false, 10485760, ARRAY['image/jpeg','image/png','image/webp','image/heic']);

CREATE POLICY "photos_select_own" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'photos' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "photos_insert_own" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'photos' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "photos_update_own" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'photos' AND (storage.foldername(name))[1] = auth.uid()::text);
CREATE POLICY "photos_delete_own" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'photos' AND (storage.foldername(name))[1] = auth.uid()::text);
