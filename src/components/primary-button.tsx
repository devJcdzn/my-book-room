import { useAppTheme } from '@/src/app-theme';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { controls, typography } from '@/src/theme';

type Props = ComponentProps<typeof Pressable> & {
  label: string;
  loading?: boolean;
  isNight?: boolean;
  tone?: 'primary' | 'secondary';
  backgroundColor?: string;
  textColor?: string;
};

export function PrimaryButton({
  label,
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
      style={(state) => [
        styles.base,
        {
          backgroundColor,
          borderColor,
          borderBottomWidth: isDisabled ? StyleSheet.hairlineWidth : 2,
        },
        disabled && !loading && styles.disabled,
        state.pressed && !isDisabled && styles.pressed,
        typeof style === 'function' ? style(state) : style,
      ]}
    >
      {!backgroundColorOverride && secondary && !isNight ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: colors.terracottaSoft }]} />
      ) : null}
      {!secondary && !isDisabled ? (
        <View
          pointerEvents="none"
          style={[styles.topSheen, { backgroundColor: isNight ? 'rgba(255, 255, 255, 0.22)' : 'rgba(255, 255, 255, 0.16)' }]}
        />
      ) : null}
      {loading && <ActivityIndicator size="small" accessible={false} color={color} />}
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
  topSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
  },
  label: { ...controls.buttonText, fontWeight: '600', flexShrink: 1, textAlign: 'center', fontFamily: typography.ui },
  disabled: controls.buttonDisabled,
  pressed: { opacity: 0.9, transform: [{ translateY: 1.5 }] },
});
