// app/index.tsx
// Entry point: redirect to dashboard (if logged in) or login

import { Redirect } from 'expo-router';
import { useAuth } from '../hooks/useAuth';
import { View, ActivityIndicator } from 'react-native';
import { Colors } from '../constants/Colors';
import { useColorScheme } from 'react-native';

export default function Index() {
  const { isLoading, isLoggedIn } = useAuth();
  const scheme = useColorScheme() ?? 'light';
  const theme  = Colors[scheme];

  if (isLoading) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: theme.background }}>
        <ActivityIndicator size="large" color={theme.primary} />
      </View>
    );
  }

  if (isLoggedIn) {
    return <Redirect href="/(tabs)/dashboard" />;
  }

  return <Redirect href="/login" />;
}
