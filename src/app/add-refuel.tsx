import { useState, useEffect } from 'react';
import { View, StyleSheet, Pressable, Text } from 'react-native';
import { TextInput } from 'react-native-paper';
import { router, useLocalSearchParams } from 'expo-router';
import { addRefuelingEvent, getRefuelingEvent, updateRefuelingEvent, getUniqueValues, stripLogPrefix } from '../db/queries';
import { useFormVehicle } from '../hooks/useFormVehicle';
import { FormScreen, NoVehiclesMessage, DateField, BigNumberField, OdometerField, FieldLabel, formStyles } from '../components/form/FormScreen';
import { Chip } from '../components/ui';
import { colors, fonts, radius, type } from '../theme';
import { VehiclePicker, SuggestionChips } from '../components/form/VehiclePicker';
import { PhotoField } from '../components/form/PhotoField';
import { todayISO, isValidISODate, sanitizeDecimalInput, parseDecimal, routeId } from '../lib/forms';
import { preparePhotoForSave } from '../lib/photos';
import { confirmOdometer } from '../lib/odometer';
import { showAlert } from '../lib/dialogs';

const FUEL_TYPES = ['Petrol', 'Diesel'];

export default function AddRefuelScreen() {
  const params = useLocalSearchParams<{ logId?: string; vehicleId?: string }>();
  const logId = routeId(params.logId);
  const isEditing = !!logId;
  const { vehicles, loading, selectedId, setSelectedId, selectedVehicle } = useFormVehicle(routeId(params.vehicleId), isEditing);

  const [date, setDate] = useState(todayISO());
  const [liters, setLiters] = useState('');
  // Empty until chosen: new refuels follow the selected vehicle's usual fuel.
  const [chosenFuel, setFuelType] = useState('');
  const [stationBrand, setStationBrand] = useState('');
  const [totalPrice, setTotalPrice] = useState('');
  const [odometer, setOdometer] = useState('');
  const [isFullTank, setIsFullTank] = useState(true);
  const [photoUri, setPhotoUri] = useState('');
  const [brands, setBrands] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getUniqueValues('refueling_events', 'petrol_station_brand').then(setBrands);
    if (!isEditing) return;
    getRefuelingEvent(stripLogPrefix(logId))
      .then(e => {
        setSelectedId(e.vehicle_id);
        setDate(e.date);
        setLiters(String(e.liters ?? ''));
        setFuelType(e.fuel_type || 'Petrol');
        setStationBrand(e.petrol_station_brand || '');
        setTotalPrice(String(e.total_price ?? ''));
        setOdometer(String(e.odometer ?? ''));
        setIsFullTank(Boolean(e.is_full_tank));
        setPhotoUri(e.receipt_image_uri || '');
      })
      .catch(() => {
        showAlert('Error', 'Failed to load log details.');
        router.back();
      });
  }, [logId, isEditing, setSelectedId]);

  const fuelType = chosenFuel || selectedVehicle?.default_fuel_type || 'Petrol';

  const handleSave = async () => {
    const litersN = parseDecimal(liters);
    const priceN = parseDecimal(totalPrice);
    const odoN = parseInt(odometer, 10);
    if (!selectedId || !(litersN > 0) || !(priceN >= 0) || !(odoN >= 0)) {
      showAlert('Error', 'Please fill in all required fields (Liters, Price, Odometer).');
      return;
    }
    if (!isValidISODate(date)) {
      showAlert('Error', 'Please enter a valid date (YYYY-MM-DD).');
      return;
    }

    if (!(await confirmOdometer(selectedId, date, odoN, isEditing ? stripLogPrefix(logId) : undefined))) return;

    setSaving(true);
    try {
      const payload = {
        vehicle_id: selectedId,
        date,
        liters: litersN,
        fuel_type: fuelType,
        petrol_station_brand: stationBrand.trim(),
        total_price: priceN,
        odometer: odoN,
        is_full_tank: isFullTank ? 1 : 0,
        receipt_image_uri: await preparePhotoForSave(photoUri),
      };

      if (isEditing) await updateRefuelingEvent(stripLogPrefix(logId), payload);
      else await addRefuelingEvent(payload);

      // Distance-based reminders may now be due.
      import('../lib/reminder-eval').then(m => m.evaluateAndTriggerDistanceReminders(payload.vehicle_id, payload.odometer));
      router.back();
    } catch (e: any) {
      console.error(e);
      showAlert('Save Error', e.message || 'An error occurred while saving.');
    } finally {
      setSaving(false);
    }
  };

  if (!loading && vehicles.length === 0) return <NoVehiclesMessage />;

  const litersN = parseDecimal(liters);
  const priceN = parseDecimal(totalPrice);
  const perLitre = litersN > 0 && priceN > 0 ? priceN / litersN : 0;

  return (
    <FormScreen
      title={isEditing ? 'Edit refuel' : 'New entry'}
      kind={isEditing ? undefined : 'refuel'}
      vehicleId={selectedId}
      saveLabel={isEditing ? 'Save changes' : 'Save refuel'}
      onSave={handleSave}
      saving={saving}
    >
      <VehiclePicker
        vehicles={vehicles}
        selectedId={selectedId}
        onSelect={v => { setSelectedId(v.id); if (v.default_fuel_type) setFuelType(v.default_fuel_type); }}
        label=""
      />
      <DateField value={date} onChange={setDate} />

      <View style={{ flexDirection: 'row', gap: 10 }}>
        <View style={{ flex: 1 }}>
          <BigNumberField label="Litres" value={liters} onChangeText={t => setLiters(sanitizeDecimalInput(t))} />
        </View>
        <View style={{ flex: 1 }}>
          <BigNumberField label="Total paid (€)" value={totalPrice} onChangeText={t => setTotalPrice(sanitizeDecimalInput(t))} />
        </View>
      </View>
      {perLitre > 0 && (
        <Text style={[type.small, { textAlign: 'center', marginTop: -6 }]}>
          = <Text style={{ fontFamily: fonts.semibold, color: colors.text }}>{perLitre.toFixed(3)} €/L</Text> · calculated
        </Text>
      )}

      <OdometerField value={odometer} onChange={setOdometer} vehicleId={selectedId} date={date} excludeId={isEditing ? stripLogPrefix(logId) : undefined} />

      <Pressable onPress={() => setIsFullTank(v => !v)} accessibilityRole="switch" accessibilityState={{ checked: isFullTank }} style={styles.toggleRow}>
        <View style={{ flex: 1 }}>
          <Text style={type.strong}>Filled to the top</Text>
          <Text style={type.small}>Needed to calculate consumption</Text>
        </View>
        <View style={[styles.switch, isFullTank && { backgroundColor: colors.accent, alignItems: 'flex-end' }]}>
          <View style={[styles.knob, isFullTank && { backgroundColor: colors.onAccent }]} />
        </View>
      </Pressable>

      <View style={{ gap: 8 }}>
        <FieldLabel>Fuel</FieldLabel>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {FUEL_TYPES.map(f => <Chip key={f} label={f} selected={fuelType === f} onPress={() => setFuelType(f)} />)}
        </View>
      </View>

      <View style={{ gap: 8 }}>
        <FieldLabel>Station</FieldLabel>
        <SuggestionChips values={brands.slice(0, 8)} onPick={setStationBrand} selected={stationBrand} />
        <TextInput mode="outlined" dense placeholder="Or type a station" value={stationBrand} onChangeText={setStationBrand} style={formStyles.input} />
      </View>

      <PhotoField value={photoUri} onChange={setPhotoUri} />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, paddingHorizontal: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  switch: { width: 52, height: 32, borderRadius: 16, padding: 3, backgroundColor: colors.chip, alignItems: 'flex-start' },
  knob: { width: 26, height: 26, borderRadius: 13, backgroundColor: colors.muted },
});
