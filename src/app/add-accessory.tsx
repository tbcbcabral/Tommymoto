import { useState, useEffect } from 'react';
import { TextInput } from 'react-native-paper';
import { router, useLocalSearchParams } from 'expo-router';
import { addAccessory, getAccessory, updateAccessory, getUniqueValues, stripLogPrefix } from '../db/queries';
import { useFormVehicle } from '../hooks/useFormVehicle';
import { FormScreen, NoVehiclesMessage, DateField, BigNumberField, formStyles } from '../components/form/FormScreen';
import { VehiclePicker, SuggestionChips } from '../components/form/VehiclePicker';
import { PhotoField } from '../components/form/PhotoField';
import { todayISO, isValidISODate, sanitizeDecimalInput, parseDecimal, routeId } from '../lib/forms';
import { preparePhotoForSave } from '../lib/photos';
import { showAlert } from '../lib/dialogs';

export default function AddAccessoryScreen() {
  const params = useLocalSearchParams<{ logId?: string; vehicleId?: string }>();
  const logId = routeId(params.logId);
  const isEditing = !!logId;
  const { vehicles, loading, selectedId, setSelectedId } = useFormVehicle(routeId(params.vehicleId), isEditing);

  const [name, setName] = useState('');
  const [price, setPrice] = useState('');
  const [shop, setShop] = useState('');
  const [date, setDate] = useState(todayISO());
  const [receiptUri, setReceiptUri] = useState('');
  const [shops, setShops] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    getUniqueValues('accessories', 'shop').then(setShops);
    if (!isEditing) return;
    getAccessory(stripLogPrefix(logId))
      .then(a => {
        setSelectedId(a.vehicle_id);
        setName(a.name);
        setPrice(String(a.price ?? ''));
        setShop(a.shop || '');
        setDate(a.date);
        setReceiptUri(a.receipt_image_uri || '');
      })
      .catch(() => {
        showAlert('Error', 'Failed to load log details.');
        router.back();
      });
  }, [logId, isEditing, setSelectedId]);

  const handleSave = async () => {
    const priceN = parseDecimal(price);
    if (!selectedId) return showAlert('Error', 'Please select a vehicle.');
    if (!name.trim()) return showAlert('Error', 'Accessory name is required.');
    if (!(priceN >= 0)) return showAlert('Error', 'Price is required.');
    if (!isValidISODate(date)) return showAlert('Error', 'Please enter a valid date (YYYY-MM-DD).');

    setSaving(true);
    try {
      const payload = {
        vehicle_id: selectedId,
        name: name.trim(),
        price: priceN,
        shop: shop.trim(),
        date,
        receipt_image_uri: await preparePhotoForSave(receiptUri),
      };
      if (isEditing) await updateAccessory(stripLogPrefix(logId), payload);
      else await addAccessory(payload);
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
    <FormScreen
      title={isEditing ? 'Edit gear' : 'New entry'}
      kind={isEditing ? undefined : 'accessory'}
      vehicleId={selectedId}
      saveLabel={isEditing ? 'Save changes' : 'Save gear'}
      onSave={handleSave}
      saving={saving}
    >
      <VehiclePicker vehicles={vehicles} selectedId={selectedId} onSelect={v => setSelectedId(v.id)} />
      <BigNumberField label="Price (€)" value={price} onChangeText={t => setPrice(sanitizeDecimalInput(t))} />
      <TextInput mode="outlined" label="What did you buy?" value={name} onChangeText={setName} style={formStyles.input} />
      <TextInput mode="outlined" label="Shop" value={shop} onChangeText={setShop} style={formStyles.input} />
      <SuggestionChips values={shops} onPick={setShop} selected={shop} />
      <DateField value={date} onChange={setDate} />
      <PhotoField value={receiptUri} onChange={setReceiptUri} />
    </FormScreen>
  );
}
