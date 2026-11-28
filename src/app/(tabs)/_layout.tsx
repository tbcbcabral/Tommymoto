import { Tabs, router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LayoutDashboard, List, Plus, Bell, Warehouse } from 'lucide-react-native';
import { colors, fonts } from '../../theme';

/** Raised centre button: opens a new entry instead of switching tab. */
function AddButton() {
  return (
    <View style={styles.addSlot}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Add entry"
        onPress={() => router.push('/add-refuel')}
        style={({ pressed }) => [styles.add, pressed && { transform: [{ scale: 0.96 }] }]}
      >
        <Plus size={28} color={colors.onAccent} strokeWidth={2.6} />
      </Pressable>
    </View>
  );
}

// Height of the bar's content, above any system navigation area.
const BAR_HEIGHT = 64;

export default function TabLayout() {
  // Android draws edge-to-edge, so the bar must add the system navigation inset itself.
  const insets = useSafeAreaInsets();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 12, lineHeight: 16, marginTop: 3 },
        tabBarIconStyle: { marginTop: 0 },
        // Keep the label under the icon on wide (desktop) screens too.
        tabBarLabelPosition: 'below-icon',
        tabBarStyle: {
          backgroundColor: colors.surfaceSunken,
          borderTopColor: colors.border,
          height: BAR_HEIGHT + insets.bottom,
          paddingTop: 0,
          paddingBottom: insets.bottom,
        },
        // Icon + label centred in the bar's content height.
        tabBarItemStyle: { height: BAR_HEIGHT, justifyContent: 'center', alignItems: 'center', paddingTop: 4, paddingBottom: 4 },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: ({ color }) => <LayoutDashboard size={24} color={color} /> }} />
      <Tabs.Screen name="logs" options={{ title: 'Logs', tabBarIcon: ({ color }) => <List size={24} color={color} /> }} />
      <Tabs.Screen name="add" options={{ title: '', tabBarButton: () => <AddButton /> }} />
      <Tabs.Screen name="reminders" options={{ title: 'Reminders', tabBarIcon: ({ color }) => <Bell size={24} color={color} /> }} />
      <Tabs.Screen name="garage" options={{ title: 'Garage', tabBarIcon: ({ color }) => <Warehouse size={24} color={color} /> }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  addSlot: { flex: 1, height: BAR_HEIGHT, alignItems: 'center', justifyContent: 'center' },
  add: {
    width: 56, height: 56, marginTop: -18, borderRadius: 18, backgroundColor: colors.accent,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: colors.accent, shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8,
  },
});
