// Placeholder route for the centre "+" tab button, which opens /add-refuel instead.
import { Redirect } from 'expo-router';

export default function AddTab() {
  return <Redirect href="/add-refuel" />;
}
