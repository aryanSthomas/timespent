// app/_layout.tsx
// Root layout: QueryClient, AuthProvider, auth guard, splash screen

import React, { useEffect } from 'react';
import { Stack, router, useSegments } from 'expo-router';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { useColorScheme } from 'react-native';
import { AuthProvider, useAuth } from '../hooks/useAuth';
import { Colors } from '../constants/Colors';

// Keep the splash visible while we load
SplashScreen.preventAutoHideAsync();

// Singleton QueryClient
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry:              1,
      refetchOnWindowFocus: false,
    },
  },
});

// ─── Auth guard ───────────────────────────────────────────────────────────────

function AuthGuard({ children }: { children: React.ReactNode }) {
  const { isLoading, isLoggedIn } = useAuth();
  const segments = useSegments();

  useEffect(() => {
    if (isLoading) return;

    // Hide splash once we know auth state
    SplashScreen.hideAsync();

    const inAuthGroup = segments[0] === '(tabs)';

    if (!isLoggedIn && inAuthGroup) {
      router.replace('/login');
    } else if (isLoggedIn && segments[0] === 'login') {
      router.replace('/(tabs)/dashboard');
    }
  }, [isLoading, isLoggedIn, segments]);

  return <>{children}</>;
}

// ─── Layout ───────────────────────────────────────────────────────────────────

export default function RootLayout() {
  const scheme = useColorScheme() ?? 'light';
  const theme  = Colors[scheme];

  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <AuthGuard>
          <StatusBar style={theme.statusBar} />
          <Stack
            screenOptions={{
              headerShown:       false,
              contentStyle:      { backgroundColor: theme.background },
              animation:         'slide_from_right',
              animationDuration: 200,
            }}
          >
            <Stack.Screen name="index"   options={{ headerShown: false }} />
            <Stack.Screen name="login"   options={{ headerShown: false }} />
            <Stack.Screen name="(tabs)"  options={{ headerShown: false }} />
          </Stack>
        </AuthGuard>
      </AuthProvider>
    </QueryClientProvider>
  );
}
