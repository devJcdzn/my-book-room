import { router, Stack } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/src/components/screen-header';
import { ReadingGoalSummary } from '@/src/components/reading-goal-summary';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, darkTheme } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';

export default function ReadingGoalsScreen() {
  const night = resolveAmbience(useLibraryStore(state => state.ambienceMode)) === 'night';
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: night ? darkTheme.bg : colors.cream }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader title="Minhas metas" isNight={night} onBack={() => router.canGoBack() ? router.back() : router.replace('/reading-insights')} />
      <ScrollView contentContainerStyle={{ gap: 14, paddingHorizontal: 20, paddingBottom: bottom + 20 }}>
        <ReadingGoalSummary night={night} />
      </ScrollView>
    </View>
  );
}
