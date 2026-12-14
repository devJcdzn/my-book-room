import { useAppTheme } from '@/src/app-theme';
import { radii } from '@/src/theme';
import type { getReadingControlsPalette } from '@/src/utils/reading-session';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type BoxShadowValue, type StyleProp, type ViewStyle } from 'react-native';

type Palette = ReturnType<typeof getReadingControlsPalette>;

export function tactileReliefStyle(
  isNight: boolean,
  options?: { borderColor?: string; compact?: boolean; flatShadow?: boolean; allowOverflow?: boolean },
): ViewStyle {
  const shadows: BoxShadowValue[] = [
    {
      offsetX: 0,
      offsetY: 1,
      blurRadius: 0,
      color: isNight ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.65)',
      inset: true,
    },
    {
      offsetX: 0,
      offsetY: -(options?.compact ? 2 : 2.5),
      blurRadius: 0,
      color: isNight ? 'rgba(0, 0, 0, 0.38)' : 'rgba(50, 37, 31, 0.14)',
      inset: true,
    },
    ...(options?.flatShadow
      ? []
      : [
          {
            offsetX: 0,
            offsetY: isNight ? 6 : 4,
            blurRadius: isNight ? 16 : 12,
            color: isNight ? 'rgba(0, 0, 0, 0.24)' : 'rgba(32, 20, 14, 0.08)',
          },
        ]),
  ];

  return {
    borderCurve: 'continuous',
    ...(options?.allowOverflow ? {} : { overflow: 'hidden' as const }),
    borderWidth: StyleSheet.hairlineWidth,
    ...(options?.borderColor ? { borderColor: options.borderColor } : {}),
    boxShadow: shadows,
  };
}

export function TactileTopSheen(_: { isNight: boolean; subtle?: boolean }) {
  return null;
}

export function TactileCard({
  children,
  isNight: nightOverride,
  backgroundColor,
  borderColor,
  compact = false,
  radius = radii.large,
  style,
}: {
  children: ReactNode;
  isNight?: boolean;
  backgroundColor?: string;
  borderColor?: string;
  compact?: boolean;
  radius?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const { isNight: appNight, reading: palette } = useAppTheme();
  const night = nightOverride ?? appNight;
  const bg = backgroundColor ?? palette.surface;
  const border = borderColor ?? palette.border;

  return (
      <View
        style={[
          { backgroundColor: bg, borderRadius: radius },
          tactileReliefStyle(night, { borderColor: border, compact }),
          style,
        ]}
      >
        {children}
      </View>
  );
}

export function TactileActionButton({
  icon,
  label,
  isNight: nightOverride,
  palette: paletteOverride,
  onPress,
  style,
  accessibilityLabel,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  isNight?: boolean;
  palette?: Palette;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const { isNight: appNight, reading: appPalette } = useAppTheme();
  const night = nightOverride ?? appNight;
  const palette = paletteOverride ?? appPalette;

  return (
    <Pressable
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.tactileButton,
        {
          backgroundColor: palette.surface,
          borderColor: palette.border,
          boxShadow: [
            {
              offsetX: 0,
              offsetY: 1,
              blurRadius: 0,
              color: night ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.65)',
              inset: true,
            },
            {
              offsetX: 0,
              offsetY: pressed ? -0.5 : -2,
              blurRadius: 0,
              color: night ? 'rgba(0, 0, 0, 0.38)' : 'rgba(50, 37, 31, 0.15)',
              inset: true,
            },
            {
              offsetX: 0,
              offsetY: pressed ? 1 : 3,
              blurRadius: pressed ? 4 : 8,
              color: night ? 'rgba(0, 0, 0, 0.20)' : 'rgba(32, 20, 14, 0.06)',
            },
          ] satisfies BoxShadowValue[],
        },
        pressed && styles.tactileButtonPressed,
        style,
      ]}
    >
      <Ionicons name={icon} size={18} color={palette.accent} accessible={false} />
      <Text style={[styles.tactileButtonLabel, { color: palette.text }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  tactileButton: {
    flex: 1,
    minHeight: 50,
    borderRadius: 15,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 14,
  },
  tactileButtonPressed: {
    opacity: 0.9,
    transform: [{ translateY: 1.5 }],
  },
  tactileButtonLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
});
