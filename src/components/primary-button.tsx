import { useAppTheme } from '@/src/app-theme';
import type { ComponentProps } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text } from 'react-native';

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
  const { colors, darkTheme, isNight: appNight } = useAppTheme();
  const isNight = nightOverride ?? appNight;
  const isDisabled = disabled || loading;
  const secondary = tone === 'secondary';
  const backgroundColor =
    backgroundColorOverride ?? (secondary ? (isNight ? darkTheme.selection : colors.sageSoft) : (isNight ? darkTheme.primary : colors.ink));
  const color =
    textColorOverride ?? (secondary ? (isNight ? darkTheme.selectionText : colors.ink) : (isNight ? darkTheme.actionText : colors.white));
  return (
    <Pressable
      {...props}
      accessible
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityRole="button"
      accessibilityState={{ ...props.accessibilityState, disabled: Boolean(isDisabled), busy: loading }}
      disabled={isDisabled}
      style={(state) => [
        styles.base, { backgroundColor },
        disabled && !loading && styles.disabled, state.pressed && !isDisabled && styles.pressed,
        typeof style === 'function' ? style(state) : style,
      ]}
    >
      {loading && <ActivityIndicator size="small" accessible={false} color={color} />}
      <Text style={[styles.label, { color }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { ...controls.button, flexDirection: 'row', gap: 8 },
  label: { ...controls.buttonText, flexShrink: 1, textAlign: 'center', fontFamily: typography.ui },
  disabled: controls.buttonDisabled,
  pressed: controls.buttonPressed,
});
