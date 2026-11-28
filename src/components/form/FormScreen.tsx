import { StyleSheet, View } from 'react-native';
import { KeyboardAwareScrollView } from 'react-native-keyboard-aware-scroll-view';
import { Button, Text, TextInput, useTheme } from 'react-native-paper';
import { router } from 'expo-router';
import { isValidISODate } from '../../lib/forms';

/** Scrollable form container that keeps the focused field above the keyboard. */
export function FormScreen({ children }: { children: React.ReactNode }) {
  const theme = useTheme();
  return (
    <KeyboardAwareScrollView
      style={{ flex: 1, backgroundColor: theme.colors.background }}
      contentContainerStyle={styles.container}
      enableOnAndroid
      enableAutomaticScroll
      extraScrollHeight={100}
      keyboardShouldPersistTaps="handled"
    >
      {children}
    </KeyboardAwareScrollView>
  );
}

export function NoVehiclesMessage() {
  const theme = useTheme();
  return (
    <View style={[styles.container, { backgroundColor: theme.colors.background }]}>
      <Text>Please add a vehicle in your Garage first!</Text>
      <Button onPress={() => router.back()}>Go Back</Button>
    </View>
  );
}

export function DateField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const invalid = value.length >= 10 && !isValidISODate(value);
  return (
    <TextInput
      label="Date (YYYY-MM-DD) *"
      value={value}
      onChangeText={t => onChange(t.replace(/[^0-9-]/g, '').slice(0, 10))}
      keyboardType="numbers-and-punctuation"
      error={invalid}
      style={formStyles.input}
    />
  );
}

export function SaveButton({ onPress, label, loading }: { onPress: () => void; label: string; loading?: boolean }) {
  return (
    <Button mode="contained" onPress={onPress} loading={loading} disabled={loading} style={formStyles.saveBtn}>
      {label}
    </Button>
  );
}

export const formStyles = StyleSheet.create({
  input: { marginBottom: 12 },
  label: { marginBottom: 8, opacity: 0.7 },
  saveBtn: { marginTop: 8, marginBottom: 40, paddingVertical: 6 },
});

const styles = StyleSheet.create({
  container: { flexGrow: 1, padding: 16 },
});
