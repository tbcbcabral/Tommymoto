// Sends web push notifications for due reminders.
//
// Called two ways:
//  * Daily by pg_cron with header `x-cron-secret` (see supabase/migrations/*_reminders_cron.sql):
//    sends one digest per user for reminders due and not notified within repeat_interval_days.
//  * By a signed-in user with `?test=1`: sends a test notification to that user's devices only.
// Add `?dry=1` (cron only) to see what would be sent without sending.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';
import webpush from 'npm:web-push@3.6.7';

const APP_URL = 'https://tbcbcabral.github.io/Tommymoto/';
const DEFAULT_REPEAT_DAYS = 7;

type Due = {
  reminder_id: string; user_id: string; vehicle_name: string; service_type: string;
  status: 'overdue' | 'warning'; message: string; last_notified_at: string | null; repeat_interval_days: number | null;
};
type Sub = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };

// The web app (GitHub Pages) calls ?test=1 from the browser.
const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });

const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
  auth: { persistSession: false },
});

/** Sends to every subscription of a user; drops subscriptions the push service says are gone. */
async function pushToUser(subs: Sub[], payload: object) {
  let sent = 0;
  for (const s of subs) {
    try {
      await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, JSON.stringify(payload), { TTL: 24 * 3600 });
      sent++;
    } catch (e: any) {
      if (e?.statusCode === 404 || e?.statusCode === 410) {
        await admin.from('push_subscriptions').delete().eq('id', s.id);
      } else {
        console.error('push failed', e?.statusCode, e?.body ?? e?.message);
      }
    }
  }
  return sent;
}

type Config = { vapid_public_key: string; vapid_private_key: string; cron_secret: string };

/** Secrets from Vault; retried once because the very first call after a cold start can fail. */
async function loadConfig(): Promise<Config | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, error } = await admin.rpc('reminders_push_config').single<Config>();
    if (!error && data?.vapid_private_key) return data;
    console.error('reminders_push_config failed', error?.message);
    await new Promise(r => setTimeout(r, 500));
  }
  return null;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  const cfg = await loadConfig();
  if (!cfg) return json({ error: 'push not configured' }, 500);
  webpush.setVapidDetails(APP_URL, cfg.vapid_public_key, cfg.vapid_private_key);

  const url = new URL(req.url);

  // --- Test notification for the signed-in user ---------------------------------
  if (url.searchParams.get('test')) {
    const token = req.headers.get('Authorization')?.replace(/^Bearer /, '');
    const { data: { user } } = await admin.auth.getUser(token ?? '');
    if (!user) return json({ error: 'not signed in' }, 401);
    const { data: subs } = await admin.from('push_subscriptions').select('*').eq('user_id', user.id);
    const sent = await pushToUser(subs ?? [], { title: 'Tommymoto', body: 'Notifications are working ✅', url: APP_URL });
    return json({ sent, devices: subs?.length ?? 0 });
  }

  // --- Daily run -----------------------------------------------------------------
  if (req.headers.get('x-cron-secret') !== cfg.cron_secret) return json({ error: 'forbidden' }, 403);

  const { data: due, error } = await admin.rpc('due_reminders');
  if (error) return json({ error: error.message }, 500);

  const now = Date.now();
  const toSend = (due as Due[]).filter(d => {
    if (!d.last_notified_at) return true;
    const days = d.repeat_interval_days && d.repeat_interval_days > 0 ? d.repeat_interval_days : DEFAULT_REPEAT_DAYS;
    return now - new Date(d.last_notified_at).getTime() >= days * 24 * 3600 * 1000 - 3600 * 1000; // 1h slack for cron jitter
  });

  if (url.searchParams.get('dry')) return json({ due: (due as Due[]).length, would_send: toSend });

  const byUser = new Map<string, Due[]>();
  toSend.forEach(d => byUser.set(d.user_id, [...(byUser.get(d.user_id) ?? []), d]));

  const results: Record<string, number> = {};
  for (const [userId, items] of byUser) {
    const { data: subs } = await admin.from('push_subscriptions').select('*').eq('user_id', userId);
    if (!subs?.length) continue; // nobody to notify: keep them pending for when a device subscribes
    const overdue = items.filter(i => i.status === 'overdue').length;
    const title = overdue > 0 ? `🔧 ${overdue} service${overdue > 1 ? 's' : ''} overdue` : '🔧 Service due soon';
    const body = items.map(i => `${i.vehicle_name}: ${i.service_type} – ${i.message}`).join('\n');
    const sent = await pushToUser(subs, { title, body, url: APP_URL, tag: 'tommymoto-reminders' });
    results[userId] = sent;
    if (sent > 0) {
      await admin.from('reminders').update({ last_notified_at: new Date().toISOString() }).in('id', items.map(i => i.reminder_id));
    }
  }
  return json({ due: (due as Due[]).length, notified: toSend.length, results });
});
