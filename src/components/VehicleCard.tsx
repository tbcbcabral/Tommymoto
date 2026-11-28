import { Avatar, Card } from 'react-native-paper';
import type { Vehicle } from '../db/queries';
import { usePhotoUrl } from '../lib/photos';

/** Card header shared by Garage and Archived: name, year/plate/alias, photo. */
export function VehicleCardTitle({ vehicle: v }: { vehicle: Vehicle }) {
  const url = usePhotoUrl(v.profile_photo_uri);
  const subtitle = [v.year, v.license_plate, v.alias && `"${v.alias}"`].filter(Boolean).join(' • ');
  return (
    <Card.Title
      title={`${v.make} ${v.model}`}
      subtitle={subtitle}
      left={props => (url ? <Avatar.Image {...props} source={{ uri: url }} /> : <Avatar.Icon {...props} icon="motorbike" />)}
    />
  );
}
