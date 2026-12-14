import { useAppTheme } from '@/src/app-theme';
import { Stack } from 'expo-router';

export default function BooksLayout() {
  const { colors, darkTheme, isNight } = useAppTheme();

  return (
    <Stack screenOptions={{
      headerShown: false,
      contentStyle: { backgroundColor: isNight ? darkTheme.bg : colors.cream },
    }} />
  );
}
