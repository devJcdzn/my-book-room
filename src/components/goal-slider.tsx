import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

export function GoalSlider({ value, maximum, isNight, onChange }: {
  value: number; maximum: number; isNight: boolean; onChange: (value: number) => void;
}) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  const [sliderWidth, setSliderWidth] = useState(0);
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const sliderProgress = (value - 1) / (maximum - 1);
  const moveSlider = (x: number) => {
    if (sliderWidth <= 24) return;
    const fraction = Math.max(0, Math.min(1, (x - 12) / (sliderWidth - 24)));
    onChange(1 + Math.round(fraction * (maximum - 1)));
  };
  return (
    <>
      <View accessible accessibilityRole="adjustable" accessibilityLabel="Quantidade da meta"
        accessibilityValue={{ min: 1, max: maximum, now: value }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          const next = value + (nativeEvent.actionName === 'increment' ? 1 : -1);
          onChange(Math.max(1, Math.min(maximum, next)));
        }}
        onLayout={({ nativeEvent }) => setSliderWidth(nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={({ nativeEvent }) => moveSlider(nativeEvent.locationX)}
        onResponderMove={({ nativeEvent }) => moveSlider(nativeEvent.locationX)}
        style={styles.goalSlider}>
        <View pointerEvents="none" style={[styles.goalTrack, { backgroundColor: isNight ? darkTheme.border : colors.line }]}>
          <View style={[styles.goalFill, { width: `${sliderProgress * 100}%`, backgroundColor: accent }]} />
          <View style={[styles.goalThumb, { left: `${sliderProgress * 100}%`, backgroundColor: accent, borderColor: isNight ? darkTheme.surface : colors.paper }]} />
        </View>
      </View>
      <View style={styles.goalRange}>
        <Text style={[styles.goalLimit, isNight && styles.darkMutedText]}>1</Text>
        <Text style={[styles.goalLimit, isNight && styles.darkMutedText]}>{maximum}</Text>
      </View>
    </>
  );
}

const useStyles = makeThemeStyles(({ colors, darkTheme }) => StyleSheet.create({
  goalRange: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 8 },
  goalLimit: { color: colors.muted, fontSize: 12, fontWeight: '500', fontVariant: ['tabular-nums'] },
  goalSlider: { height: 42, paddingHorizontal: 12, justifyContent: 'center' },
  goalTrack: { height: 6, borderRadius: 3, justifyContent: 'center' },
  goalFill: { height: 6, borderRadius: 3 },
  goalThumb: { position: 'absolute', marginLeft: -12, width: 24, height: 24, borderRadius: 12, borderWidth: 3, borderColor: colors.paper },
  darkMutedText: { color: darkTheme.textMuted },
}));
