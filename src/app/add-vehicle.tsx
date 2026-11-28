import { useState, useEffect } from 'react';
import { TextInput, SegmentedButtons } from 'react-native-paper';
import { router, useLocalSearchParams } from 'expo-router';
import { addVehicle, getVehicle, updateVehicle } from '../db/queries';
import { FormScreen, FieldLabel, formStyles } from '../components/form/FormScreen';
import { PhotoField } from '../components/form/PhotoField';
import { routeId, sanitizeIntInput } from '../lib/forms';
import { preparePhotoForSave } from '../lib/photos';
import { showAlert } from '../lib/dialogs';

/** Portuguese plate format: three pairs, e.g. AA-00-AA. */
const formatPlate = (text: string) => {
  const cleaned = text.replace(/[^A-Za-z0-9]/g, '').toUpperCase().slice(0, 6);
  return cleaned.match(/.{1,2}/g)?.join('-') ?? '';
};
const PLATE_RE = /^[A-Z0-9]{2}-[A-Z0-9]{2}-[A-Z0-9]{2}$/;

export default function AddVehicleScreen() {
  const vehicleId = routeId(useLocalSearchParams<{ vehicleId?: string }>().vehicleId);
  const isEditing = !!vehicleId;

  const [make, setMake] = useState('');
  const [model, setModel] = useState('');
  const [licensePlate, setLicensePlate] = useState('');
  const [year, setYear] = useState('');
  const [alias, setAlias] = useState('');
  const [fuelType, setFuelType] = useState('');
  const [photoUri, setPhotoUri] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isEditing) return;
    getVehicle(vehicleId)
      .then(v => {
        setMake(v.make || '');
        setModel(v.model || '');
        setLicensePlate(v.license_plate || '');
        setYear(v.year ? String(v.year) : '');
        setAlias(v.alias || '');
        setFuelType(v.default_fuel_type || '');
        setPhotoUri(v.profile_photo_uri || '');
      })
      .catch(() => showAlert('Error', 'Failed to load vehicle details'));
  }, [isEditing, vehicleId]);

  const handleSave = async () => {
    if (!make.trim() || !model.trim()) return showAlert('Error', 'Make and Model are required.');
    if (licensePlate && !PLATE_RE.test(licensePlate)) return showAlert('Error', 'License Plate must be in the format XX-XX-XX.');

    setSaving(true);
    try {
      const payload = {
        make: make.trim(),
        model: model.trim(),
        license_plate: licensePlate,
        year: parseInt(year, 10) || new Date().getFullYear(),
        alias: alias.trim(),
        default_fuel_type: fuelType,
        profile_photo_uri: await preparePhotoForSave(photoUri),
      };
      if (isEditing) await updateVehicle(vehicleId, payload);
      else await addVehicle({ ...payload, is_default: 0 });
      router.back();
    } catch (e: any) {
      console.error(e);
      showAlert('Save Error', e.message || 'An error occurred while saving.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <FormScreen
      title={isEditing ? 'Edit vehicle' : 'New vehicle'}
      saveLabel={isEditing ? 'Save changes' : 'Save vehicle'}
      onSave={handleSave}
      saving={saving}
    >
      <PhotoField value={photoUri} onChange={setPhotoUri} kind="vehicle" />
      <TextInput mode="outlined" label="Make *" value={make} onChangeText={setMake} style={formStyles.input} />
      <TextInput mode="outlined" label="Model *" value={model} onChangeText={setModel} style={formStyles.input} />
      <TextInput mode="outlined" label="License plate (XX-XX-XX)" value={licensePlate} onChangeText={t => setLicensePlate(formatPlate(t))} autoCapitalize="characters" style={formStyles.input} />
      <TextInput mode="outlined" label="Year" value={year} onChangeText={t => setYear(sanitizeIntInput(t).slice(0, 4))} keyboardType="number-pad" style={formStyles.input} />
      <TextInput mode="outlined" label="Alias (nickname)" value={alias} onChangeText={setAlias} style={formStyles.input} />

      <FieldLabel>Usual fuel</FieldLabel>
      <SegmentedButtons
        value={fuelType}
        onValueChange={setFuelType}
        buttons={[{ value: 'Petrol', label: 'Petrol' }, { value: 'Diesel', label: 'Diesel' }]}
        style={formStyles.input}
      />

    </FormScreen>
  );
}
