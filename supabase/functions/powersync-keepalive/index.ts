// Keeps the free PowerSync instance from being deprovisioned: free instances with no deploys or
// client connections for over 7 days are shut down. Called daily by pg_cron (x-cron-secret).
//
// Signs in as a dedicated account that owns no data (created on first run), then opens a real
// sync connection and reads the first line of the stream. Success = HTTP 200 + at least one line.
import 'jsr:@supabase/functions-js/edge-runtime.d.ts';
import { createClient } from 'jsr:@supabase/supabase-js@2';

const POWERSYNC_URL = 'https://6a7deeca53f73afec8a95107.powersync.journeyapps.com';
const READ_TIMEOUT_MS = 15000;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const url = Deno.env.get('SUPABASE_URL')!;
const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, { auth: { persistSession: false } });
const anon = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { auth: { persistSession: false } });

type Config = { email: string; password: string; cron_secret: string };

async function loadConfig(): Promise<Config | null> {
  for (let attempt = 0; attempt < 2; attempt++) {
    const { data, error } = await admin.rpc('keepalive_config').single<Config>();
    if (!error && data?.password) return data;
    await new Promise(r => setTimeout(r, 500));
  }
  return null;
}

/** Signs in; creates the keep-alive account the first time. */
async function signIn(cfg: Config): Promise<string> {
  let res = await anon.auth.signInWithPassword({ email: cfg.email, password: cfg.password });
  if (res.error) {
    const created = await admin.auth.admin.createUser({ email: cfg.email, password: cfg.password, email_confirm: true });
    if (created.error) {
      if (!/already/i.test(created.error.message)) throw new Error(`create account: ${created.error.message}`);
      // The account exists but the password differs (e.g. after a restore, which brings back the
      // account but not the Vault secret): set it to the current one.
      const { data } = await admin.auth.admin.listUsers({ perPage: 1000 });
      const user = data?.users.find(u => u.email === cfg.email);
      if (!user) throw new Error('keep-alive account exists but was not found');
      const upd = await admin.auth.admin.updateUserById(user.id, { password: cfg.password });
      if (upd.error) throw new Error(`reset password: ${upd.error.message}`);
    }
    res = await anon.auth.signInWithPassword({ email: cfg.email, password: cfg.password });
  }
  if (res.error || !res.data.session) throw new Error(`sign in: ${res.error?.message ?? 'no session'}`);
  return res.data.session.access_token;
}

/** Opens a sync stream like the app does and reads until the first full line. */
async function touchSync(token: string, authHeader = `Token ${token}`) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), READ_TIMEOUT_MS);
  try {
    const res = await fetch(`${POWERSYNC_URL}/sync/stream`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: authHeader },
      body: JSON.stringify({
        buckets: [], include_checksum: true, raw_data: true, binary_data: false,
        client_id: 'powersync-keepalive', parameters: {},
        streams: { include_defaults: true, subscriptions: [] },
      }),
      signal: controller.signal,
    });
    if (!res.ok || !res.body) return { ok: false, status: res.status, detail: (await res.text()).slice(0, 300) };
    const reader = res.body.getReader();
    let buf = '';
    while (!buf.includes('\n')) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += new TextDecoder().decode(value);
    }
    controller.abort();
    const first = buf.split('\n')[0];
    let kind = 'unknown';
    try { kind = Object.keys(JSON.parse(first))[0] ?? 'empty'; } catch { /* not JSON */ }
    return { ok: first.length > 0, status: res.status, first_line: kind };
  } catch (e: any) {
    return { ok: false, status: 0, detail: String(e?.message ?? e).slice(0, 300) };
  } finally {
    clearTimeout(timer);
  }
}

Deno.serve(async (req) => {
  const cfg = await loadConfig();
  if (!cfg) return json({ error: 'not configured' }, 500);
  if (req.headers.get('x-cron-secret') !== cfg.cron_secret) return json({ error: 'forbidden' }, 403);

  // ?negative=1: same call with a bad token, to prove a failure is reported as one.
  if (new URL(req.url).searchParams.get('negative')) {
    return json({ negative_control: await touchSync('', 'Token not-a-real-token') });
  }

  try {
    const result = await touchSync(await signIn(cfg));
    return json(result, result.ok ? 200 : 502);
  } catch (e: any) {
    return json({ ok: false, detail: String(e?.message ?? e) }, 500);
  }
});
