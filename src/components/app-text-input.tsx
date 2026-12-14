import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useContext, useState, type Ref } from 'react';
import { Platform, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';

import { FormFocusContext } from '@/src/components/form-scroll-view';
import { controls, typography } from '@/src/theme';

export const useFormFieldStyles = makeThemeStyles(({ colors, darkTheme }) => StyleSheet.create({
  field: { ...controls.input, borderRadius: 14, borderWidth: 1, borderColor: colors.line, backgroundColor: colors.paper },
  night: { borderColor: darkTheme.border, backgroundColor: darkTheme.inputBg },
}));

export function AppTextInput({
  invalid = false, ref, style, onFocus, onBlur, editable = true, accessibilityState,
  keyboardAppearance, selectionColor, placeholderTextColor, multiline, textAlignVertical, ...props
}: TextInputProps & { ref?: Ref<TextInput>; invalid?: boolean }) {
  const { palette, colors, darkTheme, isNight: appNight } = useAppTheme();
  const revealFocus = useContext(FormFocusContext);
  const [focused, setFocused] = useState(false);
  const isNight = keyboardAppearance === 'dark' ||
    (keyboardAppearance !== 'light' && appNight);
  const accent = selectionColor ?? (isNight ? darkTheme.accent : colors.terracottaDark);
  const danger = isNight ? darkTheme.danger : colors.danger;
  const frame = StyleSheet.flatten(style);
  const hasBorder = Boolean(frame?.borderWidth || frame?.borderBottomWidth);
  const focusHalo = invalid
    ? '0 0 0 3px rgba(164, 52, 42, 0.14)'
    : isNight
      ? '0 0 0 3px rgba(233, 174, 124, 0.16)'
      : palette
        ? `0 0 0 3px ${colors.terracottaSoft}`
        : '0 0 0 3px rgba(182, 90, 61, 0.11)';

  return (
    <TextInput
      {...props}
      ref={ref}
      editable={editable}
      multiline={multiline}
      accessibilityState={{ ...accessibilityState, disabled: !editable || accessibilityState?.disabled }}
      keyboardAppearance={keyboardAppearance ?? (isNight ? 'dark' : 'light')}
      placeholderTextColor={placeholderTextColor ?? (isNight ? darkTheme.textMuted : colors.muted)}
      selectionColor={selectionColor ?? accent}
      onFocus={event => { setFocused(true); onFocus?.(event); revealFocus?.(); }}
      onBlur={event => { setFocused(false); onBlur?.(event); }}
      style={[
        { fontFamily: typography.ui, color: isNight ? darkTheme.text : colors.ink },
        style,
        multiline ? styles.multiline : styles.singleLine,
        textAlignVertical && { textAlignVertical },
        hasBorder && styles.frame,
        hasBorder && (invalid || (focused && editable)) && {
          borderColor: invalid ? danger : accent,
          boxShadow: focusHalo,
        },
        !editable && styles.readOnly,
      ]}
    />
  );
}

export function FieldError({ message, isNight }: { message?: string; isNight: boolean }) {
  const { colors, darkTheme } = useAppTheme();
  if (!message) return null;
  const danger = isNight ? darkTheme.danger : colors.danger;
  return (
    <View style={styles.errorRow}>
      <Ionicons name="alert-circle-outline" size={14} color={danger} accessible={false} />
      <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.error, { color: danger }]}>
        {message}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  singleLine: {
    textAlignVertical: 'center',
    includeFontPadding: false,
    // UITextField centers its line natively. Vertical insets can displace its baseline.
    ...Platform.select({ ios: { paddingVertical: 0, paddingTop: 0, paddingBottom: 0 } }),
  },
  multiline: { textAlignVertical: 'top' },
  errorRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 4 },
  error: { fontSize: 13, flexShrink: 1 },
  frame: { borderCurve: 'continuous' },
  readOnly: { opacity: 0.65 },
});
