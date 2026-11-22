import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, controls, darkTheme } from '@/src/theme';

export function ReviewAudience({ reviewPublic, onChange, isNight }: {
  reviewPublic: boolean;
  onChange: (value: boolean) => void;
  isNight: boolean;
}) {
  const surface = isNight ? darkTheme.surface : colors.paper;
  const text = isNight ? darkTheme.text : colors.ink;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel="Visibilidade da avaliação"
      style={[styles.reviewAudience, { backgroundColor: surface }]}>
      {[true, false].map(isPublic => (
        <Pressable key={String(isPublic)} accessibilityRole="radio"
          accessibilityState={{ checked: reviewPublic === isPublic }}
          accessibilityLabel={isPublic ? 'Público, visível na comunidade' : 'Privado, só você pode ver'}
          onPress={() => onChange(isPublic)}
          style={({ pressed }) => [styles.reviewAudienceOption,
            reviewPublic === isPublic && { backgroundColor: isNight ? darkTheme.selection : colors.sageSoft },
            pressed && controls.buttonPressed]}>
          <Ionicons name={isPublic ? 'globe-outline' : 'lock-closed-outline'} size={16} color={accent} />
          <Text style={{ color: text }}>{isPublic ? 'Público' : 'Privado'}</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  reviewAudience: { flexDirection: 'row', padding: 4, gap: 4, borderRadius: 16 },
  reviewAudienceOption: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: 12 },
});
