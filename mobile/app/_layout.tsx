import { Stack } from 'expo-router';
import { useEffect, useState } from 'react';
import { StatusBar, Platform, View } from 'react-native';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from '@/services/services';
import { useAuthStore } from '@/store/auth';
import { notificationService } from '@/notifications';

export default function RootLayout() {
  const { isAuthenticated, isLoading, user } = useAuthStore();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      await notificationService.requestPermissions();
      if (mounted) setReady(true);
    })();
    return () => { mounted = false; };
  }, []);

  if (!ready || isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: '#0f172a', justifyContent: 'center', alignItems: 'center' }}>
        <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
      </View>
    );
  }

  return (
    <QueryClientProvider client={queryClient}>
      <StatusBar barStyle="light-content" backgroundColor="#0f172a" />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: Platform.OS === 'ios' ? 'default' : undefined,
        }}
      >
        {isAuthenticated ? (
          <>
            <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
            <Stack.Screen name="water" />
            <Stack.Screen name="screen-time" />
            <Stack.Screen name="eye-care" />
            <Stack.Screen name="activity" />
            <Stack.Screen name="sleep" />
            <Stack.Screen name="meals" />
            <Stack.Screen name="reminders" />
            <Stack.Screen name="settings" />
            <Stack.Screen name="assistant" />
          </>
        ) : (
          <>
            <Stack.Screen name="index" options={{ headerShown: false }} />
            <Stack.Screen name="(auth)" options={{ headerShown: false }} />
            <Stack.Screen name="(onboarding)" options={{ headerShown: false }} />
          </>
        )}
      </Stack>
    </QueryClientProvider>
  );
}

