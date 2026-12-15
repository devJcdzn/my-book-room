import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View, type BoxShadowValue } from 'react-native';

import { controls, typography } from '@/src/theme';

type Props = ComponentProps<typeof Pressable> & {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  iconSize?: number;
  loading?: boolean;
  isNight?: boolean;
  tone?: 'primary' | 'secondary';
  backgroundColor?: string;
  textColor?: string;
};

export function PrimaryButton({
  label,
  icon,
  iconSize = 17,
  loading = false,
  tone = 'primary',
  isNight: nightOverride,
  backgroundColor: backgroundColorOverride,
  textColor: textColorOverride,
  disabled,
  style,
  accessibilityLabel,
  ...props
}: Props) {
  const { palette, colors, darkTheme, isNight: appNight } = useAppTheme();
  const isNight = nightOverride ?? appNight;
  const isDisabled = disabled || loading;
  const secondary = tone === 'secondary';
  const backgroundColor =
    backgroundColorOverride ?? (secondary
      ? (isNight ? darkTheme.selection : colors.paper)
      : (isNight ? darkTheme.primary : palette ? colors.terracotta : colors.ink));
  const color =
    textColorOverride ?? (secondary
      ? (isNight ? darkTheme.selectionText : colors.terracottaDark)
      : (isNight ? darkTheme.actionText : colors.white));
  const borderColor = secondary
    ? (isNight ? darkTheme.border : colors.line)
    : (isNight ? 'rgba(0, 0, 0, 0.34)' : 'rgba(20, 14, 10, 0.24)');

  return (
    <Pressable
      {...props}
      accessible
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      accessibilityState={{ ...props.accessibilityState, disabled: Boolean(isDisabled), busy: loading }}
      disabled={isDisabled}
      style={(state) => {
        const shadows: BoxShadowValue[] = [];
        if (!secondary && !isDisabled) {
          shadows.push({
            offsetX: 0,
            offsetY: 1,
            blurRadius: 0,
            color: isNight ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.16)',
            inset: true,
          });
        }
        if (!isDisabled) {
          shadows.push({
            offsetX: 0,
            offsetY: state.pressed ? -0.5 : -2,
            blurRadius: 0,
            color: secondary
              ? (isNight ? 'rgba(0, 0, 0, 0.34)' : 'rgba(50, 37, 31, 0.14)')
              : (isNight ? 'rgba(0, 0, 0, 0.28)' : 'rgba(20, 14, 10, 0.26)'),
            inset: true,
          });
        }
        return [
          styles.base,
          {
            backgroundColor,
            borderColor,
            ...(shadows.length > 0 ? { boxShadow: shadows } : {}),
          },
          disabled && !loading && styles.disabled,
          state.pressed && !isDisabled && styles.pressed,
          typeof style === 'function' ? style(state) : style,
        ];
      }}
    >
      {!backgroundColorOverride && secondary && !isNight ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.terracottaSoft }]} />
      ) : null}
      {loading ? <ActivityIndicator size="small" accessible={false} color={color} /> : icon ? (
        <Ionicons name={icon} size={iconSize} color={color} accessible={false} />
      ) : null}
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    ...controls.button,
    borderRadius: 15,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    gap: 8,
  },
  label: { ...controls.buttonText, fontWeight: '600', flexShrink: 1, textAlign: 'center', fontFamily: typography.ui },
  disabled: controls.buttonDisabled,
  pressed: { opacity: 0.9, transform: [{ translateY: 1.5 }] },
});
