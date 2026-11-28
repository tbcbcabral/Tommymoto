import { Stack, useRouter, useSegments, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import * as Updates from 'expo-updates';
import { StatusBar } from 'expo-status-bar';
import { PaperProvider } from 'react-native-paper';
import { useFonts, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import { colors, navTheme, paperTheme } from '../theme';
import { useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuthStore } from '../lib/store';
import { registerForPushNotificationsAsync } from '../lib/notifications';
import { PowerSyncContext } from '@powersync/react';
import { powerSync, setupPowerSync } from '../lib/powersync/setup';
import { uploadPendingPhotos } from '../lib/photos';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  // Fonts load from the bundle; if they fail we still render with system fonts.
  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold,
  });
  const fontsReady = fontsLoaded || !!fontError;
  const { session, setSession, isInitialized, setInitialized, isOfflineMode } = useAuthStore();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    registerForPushNotificationsAsync();

    // Check for OTA updates automatically in production
    if (!__DEV__) {
      Updates.checkForUpdateAsync()
        .then(async (update) => {
          if (update.isAvailable) {
            await Updates.fetchUpdateAsync();
            await Updates.reloadAsync();
          }
        })
        .catch(() => {});
    }

    // Initialize local database & check session in parallel
    Promise.all([
      setupPowerSync(),
      supabase.auth.getSession()
        .then(({ data }) => setSession(data?.session || null))
        .catch(() => setSession(null))
    ]).finally(() => {
      setInitialized(true);
      // Photos saved while offline are uploaded once we can.
      uploadPendingPhotos(powerSync).catch(() => {});
    });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession);
      if (event === 'SIGNED_IN') uploadPendingPhotos(powerSync).catch(() => {});
    });

    return () => {
      subscription.unsubscribe();
    };
  }, [setInitialized, setSession]);

  useEffect(() => {
    if (!isInitialized || !fontsReady) return;

    const inAuthGroup = segments[0] === 'login';

    if (!session && !isOfflineMode && !inAuthGroup) {
      // Redirect to login if not authenticated and not in offline mode
      router.replace('/login');
    } else if ((session || isOfflineMode) && inAuthGroup) {
      // Redirect away from login if authenticated or continuing in offline mode
      router.replace('/');
    }

    SplashScreen.hideAsync().catch(() => {});
  }, [session, isInitialized, isOfflineMode, segments, router, fontsReady]);

  if (!isInitialized || !fontsReady) {
    return null;
  }

  // Entry screens draw their own header (close button + type tabs).
  const sheet = { presentation: 'modal' as const, headerShown: false, contentStyle: { backgroundColor: colors.bg } };

  return (
    <ThemeProvider value={navTheme}>
      <PaperProvider theme={paperTheme}>
        <PowerSyncContext.Provider value={powerSync as any}>
          <StatusBar style="light" />
          <Stack screenOptions={{ contentStyle: { backgroundColor: colors.bg } }}>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="add-vehicle" options={sheet} />
            <Stack.Screen name="add-refuel" options={sheet} />
            <Stack.Screen name="add-maintenance" options={sheet} />
            <Stack.Screen name="add-accessory" options={sheet} />
            <Stack.Screen name="add-expense" options={sheet} />
            <Stack.Screen name="archived" options={sheet} />
            <Stack.Screen name="login" options={{ headerShown: false }} />
          </Stack>
        </PowerSyncContext.Provider>
      </PaperProvider>
    </ThemeProvider>
  );
}
