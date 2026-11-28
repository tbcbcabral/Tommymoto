-- Enforce canonical service names in the database itself.
-- Devices with an older local copy (e.g. a phone draining an old upload queue) can send
-- old spellings; these triggers rewrite them on the way in, and PowerSync then streams the
-- canonical name back to every device. Mapping generated from src/lib/services.ts.

CREATE TABLE IF NOT EXISTS public.service_aliases (
  alias text PRIMARY KEY,          -- lower case, single spaces
  canonical text NOT NULL
);
ALTER TABLE public.service_aliases ENABLE ROW LEVEL SECURITY;  -- no policies: not readable by clients

TRUNCATE public.service_aliases;
INSERT INTO public.service_aliases (alias, canonical) VALUES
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

CREATE OR REPLACE FUNCTION public.canonical_service_name(raw text)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(
    (SELECT canonical FROM service_aliases WHERE alias = lower(regexp_replace(trim(raw), '\s+', ' ', 'g'))),
    regexp_replace(trim(raw), '\s+', ' ', 'g')
  );
$$;

CREATE OR REPLACE FUNCTION public.canonicalize_service_type()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.service_type IS NOT NULL THEN
    NEW.service_type := public.canonical_service_name(NEW.service_type);
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS service_items_canonical_name ON public.service_items;
CREATE TRIGGER service_items_canonical_name BEFORE INSERT OR UPDATE OF service_type ON public.service_items
  FOR EACH ROW EXECUTE FUNCTION public.canonicalize_service_type();

DROP TRIGGER IF EXISTS reminders_canonical_name ON public.reminders;
CREATE TRIGGER reminders_canonical_name BEFORE INSERT OR UPDATE OF service_type ON public.reminders
  FOR EACH ROW EXECUTE FUNCTION public.canonicalize_service_type();

-- Re-apply to existing rows (the triggers do the rewriting).
UPDATE public.service_items SET service_type = service_type WHERE service_type <> public.canonical_service_name(service_type);
UPDATE public.reminders SET service_type = service_type WHERE service_type <> public.canonical_service_name(service_type);
