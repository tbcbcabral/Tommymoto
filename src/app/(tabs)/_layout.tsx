import { Tabs, router } from 'expo-router';
import { Pressable, Platform, StyleSheet, View } from 'react-native';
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

export default function TabLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarLabelStyle: { fontFamily: fonts.semibold, fontSize: 11 },
        tabBarStyle: {
          backgroundColor: colors.surfaceSunken,
          borderTopColor: colors.border,
          height: Platform.OS === 'web' ? 68 : undefined,
          paddingTop: 6,
        },
        sceneStyle: { backgroundColor: colors.bg },
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: ({ color }) => <LayoutDashboard size={22} color={color} /> }} />
      <Tabs.Screen name="logs" options={{ title: 'Logs', tabBarIcon: ({ color }) => <List size={22} color={color} /> }} />
      <Tabs.Screen name="add" options={{ title: '', tabBarButton: () => <AddButton /> }} />
      <Tabs.Screen name="reminders" options={{ title: 'Reminders', tabBarIcon: ({ color }) => <Bell size={22} color={color} /> }} />
      <Tabs.Screen name="garage" options={{ title: 'Garage', tabBarIcon: ({ color }) => <Warehouse size={22} color={color} /> }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  addSlot: { flex: 1, alignItems: 'center' },
  add: {
    width: 56, height: 56, marginTop: -22, borderRadius: 18, backgroundColor: colors.accent,
    alignItems: 'center', justifyContent: 'center',
    shadowColor: colors.accent, shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 8,
  },
});
