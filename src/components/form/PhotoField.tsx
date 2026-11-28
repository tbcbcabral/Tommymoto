import { Pressable, Text, View } from 'react-native';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { Camera, X } from 'lucide-react-native';
import { usePhotoUrl } from '../../lib/photos';
import { colors, fonts, radius } from '../../theme';

type Props = {
  value: string;
  onChange: (uri: string) => void;
  /** "receipt" is optional proof of purchase; "vehicle" uses a 4:3 crop. */
  kind?: 'receipt' | 'vehicle';
};

/** Dashed "add photo" tile; shows a preview with a remove button once set. */
export function PhotoField({ value, onChange, kind = 'receipt' }: Props) {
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

  if (url) {
    return (
      <View style={{ borderRadius: radius.lg, overflow: 'hidden', height: kind === 'vehicle' ? 180 : 160, backgroundColor: colors.surface }}>
        <Pressable onPress={pick} accessibilityRole="button" accessibilityLabel="Change photo" style={{ flex: 1 }}>
          <Image source={{ uri: url }} style={{ flex: 1 }} contentFit="cover" />
        </Pressable>
        <Pressable onPress={() => onChange('')} accessibilityRole="button" accessibilityLabel="Remove photo"
          style={{ position: 'absolute', top: 8, right: 8, width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(15,17,20,0.8)', alignItems: 'center', justifyContent: 'center' }}>
          <X size={18} color={colors.text} />
        </Pressable>
      </View>
    );
  }

  return (
    <Pressable onPress={pick} accessibilityRole="button"
      style={({ pressed }) => ({
        height: kind === 'vehicle' ? 120 : 52, borderRadius: 16, borderWidth: 1, borderStyle: 'dashed', borderColor: '#3A404A',
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: pressed ? colors.surface : 'transparent',
      })}>
      <Camera size={18} color={colors.textSoft} />
      <Text style={{ fontFamily: fonts.semibold, fontSize: 14, color: colors.textSoft }}>
        {kind === 'vehicle' ? 'Add a photo of the vehicle' : 'Photo of receipt (optional)'}
      </Text>
    </Pressable>
  );
}
