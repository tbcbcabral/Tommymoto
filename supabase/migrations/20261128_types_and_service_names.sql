-- Proper types and canonical service names.
-- * Dates: Drivvo imports stored "YYYY-MM-DD HH:MM:SS" text; keep the day only, as a real DATE.
-- * Money: numeric(10,2) instead of floating point; litres numeric(8,3).
-- * Sanity constraints on odometer, litres and prices.
-- * Service names: one spelling per service (mapping generated from src/lib/services.ts).
BEGIN;

CREATE TEMP TABLE service_alias (alias text PRIMARY KEY, canonical text NOT NULL) ON COMMIT DROP;
INSERT INTO service_alias (alias, canonical) VALUES
    ('air filter', 'Air filter'),
    ('filtro de ar', 'Air filter'),
    ('battery', 'Battery'),
    ('battery replacement', 'Battery'),
    ('bateria', 'Battery'),
    ('brake fluid', 'Brake fluid'),
    ('brake fluid replacement', 'Brake fluid'),
    ('óleo dos travões', 'Brake fluid'),
    ('oleo dos travoes', 'Brake fluid'),
    ('brake pads (both)', 'Brake pads (both)'),
    ('brake pads', 'Brake pads (both)'),
    ('pastilhas', 'Brake pads (both)'),
    ('pastilhas frente e trás', 'Brake pads (both)'),
    ('brake pads (front)', 'Brake pads (front)'),
    ('brake pad change (front)', 'Brake pads (front)'),
    ('pastilhas frente', 'Brake pads (front)'),
    ('brake pads (rear)', 'Brake pads (rear)'),
    ('brake pad change (back)', 'Brake pads (rear)'),
    ('brake pad change (rear)', 'Brake pads (rear)'),
    ('pastilhas trás', 'Brake pads (rear)'),
    ('pastilhas tras', 'Brake pads (rear)'),
    ('cdi', 'CDI'),
    ('cdi replacement', 'CDI'),
    ('chain lubrication', 'Chain lubrication'),
    ('lubrificação corrente', 'Chain lubrication'),
    ('chain tension', 'Chain tension'),
    ('chain tension adjustment', 'Chain tension'),
    ('clutch', 'Clutch'),
    ('embraiagem', 'Clutch'),
    ('coolant', 'Coolant'),
    ('cooling liquid', 'Coolant'),
    ('anticongelante', 'Coolant'),
    ('líquido de refrigeração', 'Coolant'),
    ('front tire', 'Front tire'),
    ('tire (front)', 'Front tire'),
    ('new front tire', 'Front tire'),
    ('pneu frente', 'Front tire'),
    ('general maintenance', 'General maintenance'),
    ('revisão', 'General maintenance'),
    ('revisao', 'General maintenance'),
    ('inner tube', 'Inner tube'),
    ('air chamber', 'Inner tube'),
    ('câmara de ar', 'Inner tube'),
    ('camara de ar', 'Inner tube'),
    ('labor', 'Labor'),
    ('labor cost', 'Labor'),
    ('labour', 'Labor'),
    ('man hours', 'Labor'),
    ('mão de obra', 'Labor'),
    ('mao de obra', 'Labor'),
    ('lights', 'Lights'),
    ('headlight', 'Lights'),
    ('lâmpada', 'Lights'),
    ('lampada', 'Lights'),
    ('oil change', 'Oil change'),
    ('óleo', 'Oil change'),
    ('oleo', 'Oil change'),
    ('mudança de óleo', 'Oil change'),
    ('mudanca de oleo', 'Oil change'),
    ('oil check', 'Oil check'),
    ('oil filter', 'Oil filter'),
    ('oil filter change', 'Oil filter'),
    ('filtro de óleo', 'Oil filter'),
    ('filtro de oleo', 'Oil filter'),
    ('rear tire', 'Rear tire'),
    ('tire (back)', 'Rear tire'),
    ('tire (rear)', 'Rear tire'),
    ('new back tire', 'Rear tire'),
    ('new rear tire', 'Rear tire'),
    ('pneu trás', 'Rear tire'),
    ('pneu tras', 'Rear tire'),
    ('rectifier', 'Rectifier'),
    ('rectifier replacement', 'Rectifier'),
    ('spark plugs', 'Spark plugs'),
    ('spark plugs replacement', 'Spark plugs'),
    ('velas', 'Spark plugs'),
    ('steering bearings', 'Steering bearings'),
    ('steering head bearings replacement', 'Steering bearings'),
    ('tire pressure', 'Tire pressure'),
    ('tires', 'Tires'),
    ('new tires', 'Tires'),
    ('pneus', 'Tires'),
    ('transmission kit', 'Transmission kit'),
    ('corrente', 'Transmission kit'),
    ('kit de transmissão', 'Transmission kit'),
    ('kit de transmissao', 'Transmission kit'),
    ('chain and sprockets', 'Transmission kit'),
    ('valve clearance check', 'Valve clearance check');

UPDATE service_items s SET service_type = a.canonical
  FROM service_alias a
 WHERE lower(regexp_replace(trim(s.service_type), '\s+', ' ', 'g')) = a.alias AND s.service_type <> a.canonical;

UPDATE reminders r SET service_type = a.canonical
  FROM service_alias a
 WHERE lower(regexp_replace(trim(r.service_type), '\s+', ' ', 'g')) = a.alias AND r.service_type <> a.canonical;

ALTER TABLE refueling_events
  ALTER COLUMN date TYPE date USING left(date, 10)::date,
  ALTER COLUMN liters TYPE numeric(8,3) USING round(liters::numeric, 3),
  ALTER COLUMN total_price TYPE numeric(10,2) USING round(total_price::numeric, 2),
  ADD CONSTRAINT refueling_odometer_nonneg CHECK (odometer >= 0),
  ADD CONSTRAINT refueling_liters_pos CHECK (liters > 0),
  ADD CONSTRAINT refueling_price_nonneg CHECK (total_price >= 0);

ALTER TABLE maintenance_events
  ALTER COLUMN date TYPE date USING left(date, 10)::date,
  ADD CONSTRAINT maintenance_odometer_nonneg CHECK (odometer >= 0);

ALTER TABLE service_items
  ALTER COLUMN price TYPE numeric(10,2) USING round(price::numeric, 2),
  ADD CONSTRAINT service_items_price_nonneg CHECK (price >= 0);

ALTER TABLE accessories
  ALTER COLUMN date TYPE date USING left(date, 10)::date,
  ALTER COLUMN price TYPE numeric(10,2) USING round(price::numeric, 2),
  ADD CONSTRAINT accessories_price_nonneg CHECK (price >= 0);

ALTER TABLE expenses
  ALTER COLUMN date TYPE date USING left(date, 10)::date,
  ALTER COLUMN price TYPE numeric(10,2) USING round(price::numeric, 2),
  ADD CONSTRAINT expenses_price_nonneg CHECK (price >= 0);

COMMIT;
