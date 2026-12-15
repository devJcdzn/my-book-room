import { ReadingPlans } from '@/src/components/reading-plans';
import { useAppTheme } from '@/src/app-theme';
import { router, Stack } from 'expo-router';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ScreenHeader } from '@/src/components/screen-header';
import { ReadingGoalSummary } from '@/src/components/reading-goal-summary';

export default function ReadingGoalsScreen() {
  const { colors, darkTheme, isNight: night } = useAppTheme();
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
        <ReadingPlans />
      </ScrollView>
    </View>
  );
}
