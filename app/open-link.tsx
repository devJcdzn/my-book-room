import { ActivityIndicator, View } from 'react-native';
import { Stack } from 'expo-router';
import { colors } from '@/src/theme';

export default function OpenLink() {
  return <View style={{ flex: 1, justifyContent: 'center', backgroundColor: colors.cream }}>
    <Stack.Screen options={{ headerShown: false }} />
    <ActivityIndicator accessibilityLabel="Abrindo link" color={colors.sageDark} />
  </View>;
}
