import { useContext, useState, type Ref } from 'react';
import { Platform, StyleSheet, Text, TextInput, type TextInputProps } from 'react-native';

import { FormFocusContext } from '@/src/components/form-scroll-view';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';

export const formFieldStyles = StyleSheet.create({
  field: { ...controls.input, borderRadius: radii.medium, borderColor: colors.line, backgroundColor: colors.softFill },
  night: { borderColor: darkTheme.inputBorder, backgroundColor: darkTheme.inputBg },
});

export function AppTextInput({
  invalid = false, ref, style, onFocus, onBlur, editable = true, accessibilityState,
  keyboardAppearance, selectionColor, placeholderTextColor, multiline, textAlignVertical, ...props
}: TextInputProps & { ref?: Ref<TextInput>; invalid?: boolean }) {
  const revealFocus = useContext(FormFocusContext);
  const [focused, setFocused] = useState(false);
  const ambience = useLibraryStore(state => state.ambienceMode);
  const isNight = keyboardAppearance === 'dark' ||
    (keyboardAppearance !== 'light' && resolveAmbience(ambience) === 'night');
  const accent = selectionColor ?? (isNight ? darkTheme.selectionText : colors.sageDark);
  const frame = StyleSheet.flatten(style);
  const hasBorder = Boolean(frame?.borderWidth || frame?.borderBottomWidth);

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
        hasBorder && (invalid || (focused && editable)) && { borderColor: invalid ? (isNight ? darkTheme.danger : colors.danger) : accent },
        !editable && styles.readOnly,
      ]}
    />
  );
}

export function FieldError({ message, isNight }: { message?: string; isNight: boolean }) {
  if (!message) return null;
  return (
    <Text accessibilityRole="alert" accessibilityLiveRegion="polite"
      style={[styles.error, { color: isNight ? darkTheme.danger : colors.danger }]}>
      {message}
    </Text>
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
  error: { fontSize: 13, marginTop: 4 },
  frame: { borderCurve: 'continuous' },
  readOnly: { opacity: 0.65 },
});
