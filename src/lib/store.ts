import { create } from 'zustand';
import { Session } from '@supabase/supabase-js';

interface AuthState {
  session: Session | null;
  setSession: (session: Session | null) => void;
  isInitialized: boolean;
  setInitialized: (initialized: boolean) => void;
  isOfflineMode: boolean;
  setOfflineMode: (offline: boolean) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  session: null,
  setSession: (session) => set({ session }),
  isInitialized: false,
  setInitialized: (initialized) => set({ isInitialized: initialized }),
  isOfflineMode: false,
  setOfflineMode: (offline) => set({ isOfflineMode: offline }),
}));

/** The vehicle shown on Home, Logs and Reminders, shared so switching tabs keeps it. */
interface VehicleSelection {
  vehicleId: string | null;
  setVehicleId: (id: string | null) => void;
}
export const useVehicleSelection = create<VehicleSelection>((set) => ({
  vehicleId: null,
  setVehicleId: (vehicleId) => set({ vehicleId }),
}));
