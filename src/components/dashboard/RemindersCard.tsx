import { View } from 'react-native';
import { Card, Paragraph, Text, useTheme } from 'react-native-paper';
import type { EvaluatedReminder } from '../../lib/stats';

export function RemindersCard({ reminders }: { reminders: EvaluatedReminder[] }) {
  const theme = useTheme();
  const color = (s: EvaluatedReminder['status']) =>
    s === 'overdue' ? theme.colors.error : s === 'warning' ? '#f59e0b' : theme.colors.onSurface;

  return (
    <Card style={{ marginBottom: 16 }}>
      <Card.Content>
        {reminders.length === 0 ? (
          <Paragraph>No reminders set. Go to the Reminders tab to set some!</Paragraph>
        ) : (
          reminders.map(r => (
            <View key={r.id} style={{ marginBottom: 12 }}>
              <Text variant="titleMedium" style={{ color: color(r.status) }}>{r.service_type}</Text>
              <Text variant="bodyMedium" style={{ opacity: 0.7 }}>{r.message}</Text>
            </View>
          ))
        )}
      </Card.Content>
    </Card>
  );
}
