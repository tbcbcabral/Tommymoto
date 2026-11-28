import { Text, View } from 'react-native';
import { useStatus } from '@powersync/react';
import { Check, CloudOff, RefreshCw } from 'lucide-react-native';
import { colors, fonts, radius } from '../theme';

/** Small header pill: Synced / Syncing / Offline. Details live in Garage → Data & app. */
export function SyncBadge() {
  const status = useStatus();
  const busy = status.dataFlowStatus?.uploading || status.dataFlowStatus?.downloading || status.connecting;
  const [label, fg, bg, Icon] = status.connected
    ? busy ? ['Syncing', colors.accentSoft, colors.fuelBg, RefreshCw] : ['Synced', colors.ok, colors.okBg, Check]
    : status.connecting ? ['Connecting', colors.accentSoft, colors.fuelBg, RefreshCw] : ['Offline', colors.muted, colors.chip, CloudOff];
  return (
    <View accessibilityLabel={`Sync status: ${label}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 28, paddingHorizontal: 10, borderRadius: radius.pill, backgroundColor: bg }}>
      <Icon size={12} color={fg} strokeWidth={2.5} />
      <Text style={{ fontFamily: fonts.semibold, fontSize: 12, color: fg }}>{label}</Text>
    </View>
  );
}
