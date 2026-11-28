import { useState, useEffect } from 'react';
import { View, StyleSheet} from 'react-native';
import { TextInput, useTheme, Switch, Text, SegmentedButtons } from 'react-native-paper';
import { router, useLocalSearchParams } from 'expo-router';
import { addRefuelingEvent, getRefuelingEvent, updateRefuelingEvent, getUniqueValues, stripLogPrefix } from '../db/queries';
import { useFormVehicle } from '../hooks/useFormVehicle';
import { FormScreen, NoVehiclesMessage, DateField, SaveButton, formStyles } from '../components/form/FormScreen';
import { VehiclePicker, SuggestionChips } from '../components/form/VehiclePicker';
import { PhotoField } from '../components/form/PhotoField';
import { todayISO, isValidISODate, sanitizeDecimalInput, sanitizeIntInput, parseDecimal, routeId } from '../lib/forms';
import { preparePhotoForSave } from '../lib/photos';
import { confirmOdometer } from '../lib/odometer';
import { showAlert } from '../lib/dialogs';

const FUEL_TYPES = ['Petrol', 'Diesel'];

export default function AddRefuelScreen() {
  const theme = useTheme();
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

  return (
    <FormScreen>
      <VehiclePicker
        vehicles={vehicles}
        selectedId={selectedId}
        onSelect={v => { setSelectedId(v.id); if (v.default_fuel_type) setFuelType(v.default_fuel_type); }}
      />

      <DateField value={date} onChange={setDate} />
      <TextInput label="Liters *" value={liters} onChangeText={t => setLiters(sanitizeDecimalInput(t))} keyboardType="decimal-pad" style={formStyles.input} />
      <TextInput label="Total price paid (€) *" value={totalPrice} onChangeText={t => setTotalPrice(sanitizeDecimalInput(t))} keyboardType="decimal-pad" style={formStyles.input} />
      <TextInput label="Odometer (km) *" value={odometer} onChangeText={t => setOdometer(sanitizeIntInput(t))} keyboardType="number-pad" style={formStyles.input} />

      <Text style={formStyles.label}>Fuel type</Text>
      <SegmentedButtons
        value={fuelType}
        onValueChange={setFuelType}
        buttons={FUEL_TYPES.map(f => ({ value: f, label: f }))}
        style={formStyles.input}
      />
      <TextInput label="Petrol station brand" value={stationBrand} onChangeText={setStationBrand} style={formStyles.input} />
      <SuggestionChips values={brands} onPick={setStationBrand} selected={stationBrand} />

      <View style={styles.switchContainer}>
        <Text>Full tank?</Text>
        <Switch value={isFullTank} onValueChange={setIsFullTank} color={theme.colors.primary} />
      </View>
      <Text style={styles.hint}>Used to calculate average fuel consumption.</Text>

      <PhotoField value={photoUri} onChange={setPhotoUri} />

      <SaveButton onPress={handleSave} loading={saving} label={isEditing ? 'Save changes' : 'Save refuel log'} />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  switchContainer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: 12 },
  hint: { fontSize: 12, opacity: 0.5, marginBottom: 8 },
});
