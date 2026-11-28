import { Alert, AlertButton, Platform } from 'react-native';

/**
 * Drop-in replacement for Alert.alert that also works on web, where react-native-web's
 * Alert is a no-op. On web: one button -> window.alert; a cancel button plus an action
 * -> window.confirm, running the first non-cancel button on OK.
 */
export function showAlert(title: string, message?: string, buttons?: AlertButton[]) {
  if (Platform.OS !== 'web') {
    Alert.alert(title, message, buttons);
    return;
  }
  const text = message ? `${title}\n\n${message}` : title;
  const actions = (buttons ?? []).filter(b => b.style !== 'cancel');
  if (actions.length === 0 || (buttons?.length ?? 0) === 1) {
    window.alert(text);
    actions[0]?.onPress?.();
    return;
  }
  if (window.confirm(text)) actions[0].onPress?.();
}
