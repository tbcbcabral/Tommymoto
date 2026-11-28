import { useState, useEffect } from 'react';
import { View, StyleSheet} from 'react-native';
import { TextInput, useTheme, Text, IconButton, Menu, Button } from 'react-native-paper';
import { router, useLocalSearchParams } from 'expo-router';
import { addMaintenanceEvent, getMaintenanceEvent, updateMaintenanceEvent, getUniqueValues, stripLogPrefix } from '../db/queries';
import { formatNumber } from '../lib/utils';
import { useFormVehicle } from '../hooks/useFormVehicle';
import { FormScreen, NoVehiclesMessage, DateField, OdometerField, FieldLabel, formStyles } from '../components/form/FormScreen';
import { VehiclePicker, SuggestionChips } from '../components/form/VehiclePicker';
import { PhotoField } from '../components/form/PhotoField';
import { todayISO, isValidISODate, sanitizeDecimalInput, parseDecimal, routeId } from '../lib/forms';
import { preparePhotoForSave } from '../lib/photos';
import { confirmOdometer } from '../lib/odometer';
import { canonicalServiceName, mergeServiceNames } from '../lib/services';
import { showAlert } from '../lib/dialogs';

type ItemDraft = { service_type: string; price: string; note: string };
const emptyItem = (): ItemDraft => ({ service_type: '', price: '', note: '' });

export default function AddMaintenanceScreen() {
  const theme = useTheme();
  const params = useLocalSearchParams<{ logId?: string; vehicleId?: string; service?: string }>();
  const logId = routeId(params.logId);
  const isEditing = !!logId;
  const { vehicles, loading, selectedId, setSelectedId } = useFormVehicle(routeId(params.vehicleId), isEditing);

  const [date, setDate] = useState(todayISO());
  const [garage, setGarage] = useState('');
  const [odometer, setOdometer] = useState('');
  const [receiptUri, setReceiptUri] = useState('');
  // "Mark done" on a reminder pre-fills its service.
  const [items, setItems] = useState<ItemDraft[]>([{ ...emptyItem(), service_type: routeId(params.service) }]);
  const [garages, setGarages] = useState<string[]>([]);
  const [serviceTypes, setServiceTypes] = useState<string[]>([]);
  const [openMenu, setOpenMenu] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getUniqueValues('maintenance_events', 'garage').then(setGarages);
    getUniqueValues('service_items', 'service_type').then(db => setServiceTypes(mergeServiceNames(db)));
    if (!isEditing) return;
    getMaintenanceEvent(stripLogPrefix(logId))
      .then(event => {
        setSelectedId(event.vehicle_id);
        setDate(event.date);
        setGarage(event.garage || '');
        setOdometer(String(event.odometer ?? ''));
        setReceiptUri(event.receipt_image_uri || '');
        if (event.items?.length) {
          setItems(event.items.map(i => ({ service_type: i.service_type, price: String(i.price ?? ''), note: i.note || '' })));
        }
      })
      .catch(() => {
        showAlert('Error', 'Failed to load log details.');
        router.back();
      });
  }, [logId, isEditing, setSelectedId]);

  const updateItem = (index: number, field: keyof ItemDraft, value: string) =>
    setItems(prev => prev.map((it, i) => (i === index ? { ...it, [field]: value } : it)));

  const handleSave = async () => {
    const odoN = parseInt(odometer, 10);
    if (!selectedId || !(odoN >= 0)) {
      showAlert('Error', 'Please select a vehicle and enter the odometer reading.');
      return;
    }
    if (!isValidISODate(date)) {
      showAlert('Error', 'Please enter a valid date (YYYY-MM-DD).');
      return;
    }

    const validItems = items
      .filter(it => it.service_type.trim() !== '' || it.price.trim() !== '')
      .map(it => ({
        service_type: it.service_type.trim() ? canonicalServiceName(it.service_type) : 'General Service',
        price: parseDecimal(it.price) || 0,
        note: it.note.trim(),
      }));

    if (!(await confirmOdometer(selectedId, date, odoN, isEditing ? stripLogPrefix(logId) : undefined))) return;

    setSaving(true);
    try {
      const payload = {
        vehicle_id: selectedId,
        date,
        garage: garage.trim(),
        odometer: odoN,
        receipt_image_uri: await preparePhotoForSave(receiptUri),
        items: validItems,
      };

      if (isEditing) await updateMaintenanceEvent(stripLogPrefix(logId), payload);
      else await addMaintenanceEvent(payload);

      // Reset nagging notifications for the services done, and re-check distance reminders.
      import('../lib/reminder-eval').then(async m => {
        await m.handleMaintenanceLogged(payload.vehicle_id, validItems.map(i => i.service_type));
        await m.evaluateAndTriggerDistanceReminders(payload.vehicle_id, payload.odometer);
      });
      router.back();
    } catch (e: any) {
      console.error(e);
      showAlert('Save Error', e.message || 'An error occurred while saving.');
    } finally {
      setSaving(false);
    }
  };

  if (!loading && vehicles.length === 0) return <NoVehiclesMessage />;

  const totalPrice = items.reduce((sum, it) => sum + (parseDecimal(it.price) || 0), 0);

  return (
    <FormScreen
      title={isEditing ? 'Edit service' : 'New entry'}
      kind={isEditing ? undefined : 'maintenance'}
      vehicleId={selectedId}
      saveLabel={isEditing ? 'Save changes' : 'Save service'}
      onSave={handleSave}
      saving={saving}
    >
      <VehiclePicker vehicles={vehicles} selectedId={selectedId} onSelect={v => setSelectedId(v.id)} />

      <DateField value={date} onChange={setDate} />
      <OdometerField value={odometer} onChange={setOdometer} vehicleId={selectedId} date={date} excludeId={isEditing ? stripLogPrefix(logId) : undefined} />
      <TextInput mode="outlined" label="Garage" value={garage} onChangeText={setGarage} style={formStyles.input} />
      <SuggestionChips values={garages} onPick={setGarage} selected={garage} />

      <PhotoField value={receiptUri} onChange={setReceiptUri} />

      <FieldLabel>What was done</FieldLabel>
      {items.map((item, index) => {
        const query = item.service_type.toLowerCase();
        const suggestions = serviceTypes.filter(t => t.toLowerCase().includes(query) && t !== item.service_type).slice(0, 5);
        return (
          <View key={index} style={styles.itemWrapper}>
            <View style={styles.itemRow}>
              <View style={{ flex: 2 }}>
                <Menu
                  visible={openMenu === index && suggestions.length > 0}
                  onDismiss={() => setOpenMenu(null)}
                  anchorPosition="bottom"
                  style={{ marginTop: 50, maxWidth: 250 }}
                  anchor={
                    <TextInput
                      mode="outlined"
                      label="Service or part"
                      value={item.service_type}
                      onChangeText={val => { updateItem(index, 'service_type', val); setOpenMenu(index); }}
                      onFocus={() => setOpenMenu(index)}
                      style={formStyles.input}
                    />
                  }
                >
                  {suggestions.map(t => (
                    <Menu.Item key={t} title={t} onPress={() => { updateItem(index, 'service_type', t); setOpenMenu(null); }} />
                  ))}
                </Menu>
              </View>
              <TextInput
                mode="outlined"
                label="€"
                value={item.price}
                onChangeText={val => updateItem(index, 'price', sanitizeDecimalInput(val))}
                keyboardType="decimal-pad"
                style={[formStyles.input, { flex: 1 }]}
              />
              {items.length > 1 && (
                <IconButton
                  icon="delete"
                  iconColor={theme.colors.error}
                  size={24}
                  onPress={() => setItems(prev => prev.filter((_, i) => i !== index))}
                  style={{ alignSelf: 'center', margin: 0 }}
                />
              )}
            </View>
            <TextInput mode="outlined" dense label="Note (optional)" value={item.note} onChangeText={val => updateItem(index, 'note', val)} style={[formStyles.input, { marginTop: 6 }]} />
          </View>
        );
      })}

      <Button icon="plus" mode="outlined" onPress={() => setItems(prev => [...prev, emptyItem()])} style={styles.addItemBtn}>
        Add another item
      </Button>

      <View style={[styles.totalRow, { borderTopColor: theme.colors.outlineVariant }]}>
        <Text variant="titleMedium">Total cost:</Text>
        <Text variant="headlineSmall" style={{ color: theme.colors.primary, fontWeight: 'bold' }}>€{formatNumber(totalPrice)}</Text>
      </View>

    </FormScreen>
  );
}

const styles = StyleSheet.create({
  itemWrapper: { marginBottom: 16 },
  itemRow: { flexDirection: 'row', gap: 8 },
  addItemBtn: { marginBottom: 24 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 16, borderTopWidth: 1, marginBottom: 16 },
});
