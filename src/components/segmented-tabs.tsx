import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { Easing, ReduceMotion, useAnimatedStyle, useDerivedValue, useSharedValue, withTiming } from 'react-native-reanimated';

import { controls, typography } from '@/src/theme';

type Segment<T extends string> = {
  id: T;
  label: string;
  accessibilityLabel?: string;
  icon?: keyof typeof Ionicons.glyphMap;
};

export function SegmentedTabs<T extends string>({
  items,
  selected,
  onSelect,
  isNight,
  style,
  stacked = false,
  accentColor,
  mutedColor,
  borderColor,
}: {
  items: readonly Segment<T>[];
  selected: NoInfer<T>;
  onSelect: (id: T) => void;
  isNight: boolean;
  style?: StyleProp<ViewStyle>;
  stacked?: boolean;
  accentColor?: string;
  mutedColor?: string;
  borderColor?: string;
}) {
  const { colors, darkTheme } = useAppTheme();
  const width = useSharedValue(0);
  const index = items.findIndex(item => item.id === selected);
  const count = items.length;
  const position = useDerivedValue(() => withTiming(Math.max(0, index), {
    duration: 170, easing: Easing.out(Easing.cubic), reduceMotion: ReduceMotion.System,
  }));
  const indicatorStyle = useAnimatedStyle(() => {
    const segmentWidth = width.get() / Math.max(1, count);
    return {
      width: segmentWidth,
      opacity: segmentWidth > 0 ? 1 : 0,
      transform: [{ translateX: position.get() * segmentWidth }],
    };
  });

  if (!count) return null;

  const trayBg = isNight ? darkTheme.surfaceElevated : colors.softFill;
  const pillBg = isNight ? darkTheme.surface : colors.paper;
  const line = borderColor ?? (isNight ? darkTheme.border : colors.line);
  const accent = accentColor ?? (isNight ? darkTheme.accent : colors.terracottaDark);
  const muted = mutedColor ?? (isNight ? darkTheme.textMuted : colors.muted);
  const pillShadow = isNight ? '0 2px 8px rgba(0, 0, 0, 0.34)' : '0 2px 6px rgba(32, 20, 14, 0.08)';

  return (
    <View accessibilityRole="tablist" style={[styles.track, { backgroundColor: trayBg, borderColor: line }, style]}>
      <View style={styles.row} onLayout={event => width.set(event.nativeEvent.layout.width)}>
        {index >= 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.indicator,
              { backgroundColor: pillBg, borderColor: line, boxShadow: pillShadow },
              indicatorStyle,
            ]}
          />
        )}
        {items.map(item => {
          const active = item.id === selected;
          return (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityLabel={item.accessibilityLabel ?? item.label}
              accessibilityState={{ selected: active }}
              onPress={() => {
                if (!active && process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                onSelect(item.id);
              }}
              style={({ pressed }) => [styles.segment, stacked && styles.stacked, pressed && controls.buttonPressed]}
            >
              {item.icon && <Ionicons name={item.icon} size={17} color={active ? accent : muted} accessible={false} />}
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[styles.label, { color: active ? accent : muted }]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    position: 'relative',
  },
  indicator: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  segment: {
    flex: 1,
    minWidth: 0,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    paddingVertical: 7,
    gap: 5,
  },
  stacked: {
    flexDirection: 'column',
    minHeight: 52,
    paddingHorizontal: 3,
    paddingVertical: 6,
    gap: 3,
  },
  label: {
    flexShrink: 1,
    fontFamily: typography.ui,
    fontSize: 13,
    fontWeight: '600',
    letterSpacing: -0.1,
    textAlign: 'center',
  },
});
