// Web push subscription for server-side reminders (supabase/functions/send-reminders).
// Only the web app can receive these; on Android, open the web app in Chrome to enable them.
import { Platform } from 'react-native';
import { supabase } from './supabase';

// Public half of the VAPID key pair; the private half is in Supabase Vault.
const VAPID_PUBLIC_KEY = 'BC-XBCR3fLv6WCrH56kX7AzqlZP0Z_PZTcl21J10KEZmZrciLi9ZEkumJRagqz08S1uafV6uycAHydIu0GpkcFU';

export type PushState = 'unsupported' | 'denied' | 'off' | 'on';

const basePath = () => (window.location.pathname.startsWith('/Tommymoto') ? '/Tommymoto/' : '/');

export const pushSupported = () =>
  Platform.OS === 'web' && typeof window !== 'undefined' &&
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const urlBase64ToUint8Array = (b64: string) => {
  const padded = (b64 + '='.repeat((4 - (b64.length % 4)) % 4)).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(padded);
  return Uint8Array.from(raw, c => c.charCodeAt(0));
};

const registration = () =>
  navigator.serviceWorker.register(`${basePath()}sw.js`, { scope: basePath() }).then(() => navigator.serviceWorker.ready);

export async function getPushState(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await navigator.serviceWorker.getRegistration(basePath());
  const sub = await reg?.pushManager.getSubscription();
  return sub ? 'on' : 'off';
}

/** Asks permission, subscribes this browser and stores the subscription for the daily job. */
export async function enablePush(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  const permission = await Notification.requestPermission();
  if (permission !== 'granted') return permission === 'denied' ? 'denied' : 'off';

  const reg = await registration();
  const sub = (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) }));
  const json = sub.toJSON();
  const { error } = await supabase.from('push_subscriptions').upsert(
    { endpoint: sub.endpoint, p256dh: json.keys?.p256dh, auth: json.keys?.auth, user_agent: navigator.userAgent.slice(0, 200) },
    { onConflict: 'endpoint' }
  );
  if (error) {
    await sub.unsubscribe();
    throw error;
  }
  return 'on';
}

export async function disablePush(): Promise<PushState> {
  if (!pushSupported()) return 'unsupported';
  const reg = await navigator.serviceWorker.getRegistration(basePath());
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await supabase.from('push_subscriptions').delete().eq('endpoint', sub.endpoint);
    await sub.unsubscribe();
  }
  return 'off';
}

/** Asks the server to send a test notification to all of this user's subscribed devices. */
export async function sendTestPush(): Promise<{ sent: number; devices: number }> {
  const { data, error } = await supabase.functions.invoke('send-reminders?test=1', { method: 'POST', body: {} });
  if (error) throw error;
  return data;
}
