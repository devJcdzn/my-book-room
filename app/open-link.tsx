import { useAppTheme } from '@/src/app-theme';
import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';

export default function OpenLink() {
  const { reading } = useAppTheme();
  return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: reading.background }}>
    <Stack.Screen options={{ headerShown: false }} />
    <ActivityIndicator accessibilityLabel="Abrindo link" color={reading.accent} />
  </View>;
}
