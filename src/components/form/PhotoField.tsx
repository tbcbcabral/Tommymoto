import { StyleSheet, View } from 'react-native';
import { Avatar, Button } from 'react-native-paper';
import * as ImagePicker from 'expo-image-picker';
import { usePhotoUrl } from '../../lib/photos';

type Props = {
  value: string;
  onChange: (uri: string) => void;
  /** "receipt" shows a receipt icon; "vehicle" a camera and a 4:3 crop. */
  kind?: 'receipt' | 'vehicle';
  size?: number;
};

export function PhotoField({ value, onChange, kind = 'receipt', size = 80 }: Props) {
  const url = usePhotoUrl(value);

  const pick = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      allowsEditing: true,
      ...(kind === 'vehicle' ? { aspect: [4, 3] as [number, number] } : {}),
      quality: 0.5,
    });
    if (!result.canceled) onChange(result.assets[0].uri);
  };

  const noun = kind === 'vehicle' ? 'Photo' : 'Receipt Photo';
  return (
    <View style={styles.container}>
      {url ? (
        <Avatar.Image size={size} source={{ uri: url }} />
      ) : (
        <Avatar.Icon size={size} icon={kind === 'vehicle' ? 'camera' : 'receipt'} />
      )}
      <View style={styles.row}>
        <Button onPress={pick}>{value ? `Change ${noun}` : `Add ${noun}`}</Button>
        {!!value && <Button onPress={() => onChange('')}>Remove</Button>}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', marginVertical: 16 },
  row: { flexDirection: 'row' },
});
