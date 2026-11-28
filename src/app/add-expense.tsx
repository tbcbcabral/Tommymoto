import { useState, useEffect } from 'react';
import { TextInput} from 'react-native-paper';
import { router, useLocalSearchParams } from 'expo-router';
import { addExpense, getExpense, updateExpense, stripLogPrefix } from '../db/queries';
import { useFormVehicle } from '../hooks/useFormVehicle';
import { FormScreen, NoVehiclesMessage, DateField, BigNumberField, FieldLabel, formStyles } from '../components/form/FormScreen';
import { VehiclePicker, SuggestionChips } from '../components/form/VehiclePicker';
import { PhotoField } from '../components/form/PhotoField';
import { todayISO, isValidISODate, sanitizeDecimalInput, parseDecimal, routeId } from '../lib/forms';
import { preparePhotoForSave } from '../lib/photos';
import { showAlert } from '../lib/dialogs';

const EXPENSE_TYPES = ['Insurance', 'Taxes', 'Inspection', 'Tolls', 'Fines', 'Parking', 'Washing', 'Other'];

export default function AddExpenseScreen() {
  const params = useLocalSearchParams<{ logId?: string; vehicleId?: string }>();
  const logId = routeId(params.logId);
  const isEditing = !!logId;
  const { vehicles, loading, selectedId, setSelectedId } = useFormVehicle(routeId(params.vehicleId), isEditing);

  const [date, setDate] = useState(todayISO());
  const [expenseType, setExpenseType] = useState('Insurance');
  const [price, setPrice] = useState('');
  const [notes, setNotes] = useState('');
  const [receiptUri, setReceiptUri] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isEditing) return;
    getExpense(stripLogPrefix(logId))
      .then(e => {
        setSelectedId(e.vehicle_id);
        setDate(e.date);
        setExpenseType(e.expense_type);
        setPrice(String(e.price ?? ''));
        setNotes(e.notes || '');
        setReceiptUri(e.receipt_image_uri || '');
      })
      .catch(() => {
        showAlert('Error', 'Failed to load expense.');
        router.back();
      });
  }, [logId, isEditing, setSelectedId]);

  const handleSave = async () => {
    const priceN = parseDecimal(price);
    if (!selectedId || !(priceN >= 0)) return showAlert('Error', 'Please select a vehicle and enter the amount.');
    if (!isValidISODate(date)) return showAlert('Error', 'Please enter a valid date (YYYY-MM-DD).');

    setSaving(true);
    try {
      const payload = {
        vehicle_id: selectedId,
        date,
        expense_type: expenseType,
        price: priceN,
        notes: notes.trim(),
        receipt_image_uri: await preparePhotoForSave(receiptUri),
      };
      if (isEditing) await updateExpense(stripLogPrefix(logId), payload);
      else await addExpense(payload);
      router.back();
    } catch (e: any) {
      console.error(e);
      showAlert('Save Error', e.message || 'An error occurred while saving.');
    } finally {
      setSaving(false);
    }
  };

  if (!loading && vehicles.length === 0) return <NoVehiclesMessage />;

  // Keep a custom type from older data selectable.
  const types = EXPENSE_TYPES.includes(expenseType) ? EXPENSE_TYPES : [...EXPENSE_TYPES, expenseType];

  return (
    <FormScreen
      title={isEditing ? 'Edit expense' : 'New entry'}
      kind={isEditing ? undefined : 'expense'}
      vehicleId={selectedId}
      saveLabel={isEditing ? 'Save changes' : 'Save expense'}
      onSave={handleSave}
      saving={saving}
    >
      <VehiclePicker vehicles={vehicles} selectedId={selectedId} onSelect={v => setSelectedId(v.id)} />
      <DateField value={date} onChange={setDate} />
      <FieldLabel>Type</FieldLabel>
      <SuggestionChips values={types} onPick={setExpenseType} selected={expenseType} />
      <BigNumberField label="Amount (€)" value={price} onChangeText={t => setPrice(sanitizeDecimalInput(t))} />
      <TextInput mode="outlined" label="Notes (optional)" value={notes} onChangeText={setNotes} style={formStyles.input} />
      <PhotoField value={receiptUri} onChange={setReceiptUri} />
    </FormScreen>
  );
}
