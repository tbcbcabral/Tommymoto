import { useEffect, useState } from 'react';
import { Linking, Platform, Pressable, Text, View } from 'react-native';
import { Bell, BellRing } from 'lucide-react-native';
import { disablePush, enablePush, getPushState, PushState, sendTestPush } from '../lib/webPush';
import { showAlert } from '../lib/dialogs';
import { colors, fonts, radius, type } from '../theme';

const APP_URL = 'https://tbcbcabral.github.io/Tommymoto/';

const TEXT: Record<PushState, string> = {
  on: 'Daily digest at 08:37 is on for this browser',
  off: 'Get a daily notification when a service is due',
  denied: 'Notifications are blocked for this site in the browser settings',
  unsupported: 'This browser can’t receive push notifications',
};

function StripButton({ label, onPress, disabled }: { label: string; onPress: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button"
      style={{ height: 32, paddingHorizontal: 10, borderRadius: 10, borderWidth: 1, borderColor: colors.okBorder, justifyContent: 'center', opacity: disabled ? 0.6 : 1 }}>
      <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: '#CFF3EA' }}>{label}</Text>
    </Pressable>
  );
}

/** One-line strip on the Reminders tab: turn daily push reminders on/off for this browser. */
export function PushNotificationsCard() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') getPushState().then(setState).catch(() => setState('unsupported'));
  }, []);

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try { await fn(); } catch (e: any) { showAlert('Notifications', e?.message || String(e)); } finally { setBusy(false); }
  };

  // The native app schedules local notifications when you log; daily server reminders arrive via the web app.
  if (Platform.OS !== 'web') {
    return (
      <Pressable onPress={() => Linking.openURL(APP_URL)} accessibilityRole="link"
        style={{ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border }}>
        <Bell size={18} color={colors.muted} />
        <Text style={[type.small, { flex: 1, color: colors.textSoft }]}>
          For daily reminders even when the app is closed, open the web app in Chrome and turn them on there.
        </Text>
      </Pressable>
    );
  }
  if (!state) return null;

  const on = state === 'on';
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, paddingLeft: 14, paddingRight: 10, borderRadius: radius.md, backgroundColor: on ? colors.okBg : colors.surface, borderWidth: 1, borderColor: on ? colors.okBorder : colors.border }}>
      {on ? <BellRing size={18} color={colors.ok} /> : <Bell size={18} color={colors.muted} />}
      <Text style={[type.small, { flex: 1, color: on ? '#CFF3EA' : colors.textSoft }]}>{TEXT[state]}</Text>
      {on && <StripButton label="Test" disabled={busy} onPress={() => run(async () => {
        const r = await sendTestPush();
        showAlert('Test sent', `Sent to ${r.sent} of ${r.devices} device(s).`);
      })} />}
      {on && <StripButton label="Off" disabled={busy} onPress={() => run(async () => setState(await disablePush()))} />}
      {state === 'off' && (
        <Pressable onPress={() => run(async () => setState(await enablePush()))} disabled={busy} accessibilityRole="button"
          style={{ height: 34, paddingHorizontal: 12, borderRadius: 10, backgroundColor: colors.accent, justifyContent: 'center' }}>
          <Text style={{ fontFamily: fonts.bold, fontSize: 12, color: colors.onAccent }}>Turn on</Text>
        </Pressable>
      )}
    </View>
  );
}
