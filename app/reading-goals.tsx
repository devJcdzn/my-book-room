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
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ width: '100%', maxWidth: 600, alignSelf: 'center', gap: 16, paddingHorizontal: 18, paddingTop: 4, paddingBottom: bottom + 28 }}
      >
        <ReadingGoalSummary night={night} />
      </ScrollView>
    </View>
  );
}
