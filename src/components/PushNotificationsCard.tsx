import { useEffect, useState } from 'react';
import { Platform } from 'react-native';
import { Button, Card, Text } from 'react-native-paper';
import { disablePush, enablePush, getPushState, PushState, sendTestPush } from '../lib/webPush';
import { showAlert } from '../lib/dialogs';

const APP_URL = 'https://tbcbcabral.github.io/Tommymoto/';

const DESCRIPTION: Record<PushState, string> = {
  on: 'This browser gets a daily reminder digest when a service is due, even when the app is closed.',
  off: 'Get a daily notification when a service is due, even when the app is closed.',
  denied: 'Notifications are blocked for this site. Allow them in the browser’s site settings, then try again.',
  unsupported: 'This browser can’t receive push notifications.',
};

/** Turn server-side reminder notifications on/off for this browser. */
export function PushNotificationsCard() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (Platform.OS === 'web') getPushState().then(setState).catch(() => setState('unsupported'));
  }, []);

  if (Platform.OS !== 'web') {
    return (
      <Card style={{ marginBottom: 16 }}>
        <Card.Title title="Reminder notifications" />
        <Card.Content>
          <Text variant="bodyMedium">
            This app also notifies you when you log a refuel or service. For daily reminders even when you don’t open
            the app, open {APP_URL} in Chrome on this phone and enable notifications on the Reminders tab.
          </Text>
        </Card.Content>
      </Card>
    );
  }
  if (!state) return null;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    try {
      await fn();
    } catch (e: any) {
      showAlert('Notifications', e?.message || String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ marginBottom: 16 }}>
      <Card.Title title="Reminder notifications" subtitle={state === 'on' ? 'On for this browser' : undefined} />
      <Card.Content>
        <Text variant="bodyMedium">{DESCRIPTION[state]}</Text>
      </Card.Content>
      <Card.Actions>
        {state === 'on' ? (
          <>
            <Button disabled={busy} onPress={() => run(async () => {
              const r = await sendTestPush();
              showAlert('Test sent', `Sent to ${r.sent} of ${r.devices} device(s).`);
            })}>Send test</Button>
            <Button disabled={busy} onPress={() => run(async () => setState(await disablePush()))}>Turn off</Button>
          </>
        ) : state === 'off' ? (
          <Button mode="contained" loading={busy} disabled={busy} onPress={() => run(async () => setState(await enablePush()))}>
            Enable notifications
          </Button>
        ) : null}
      </Card.Actions>
    </Card>
  );
}
