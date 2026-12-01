import { FormScrollView } from '@/src/components/form-scroll-view';
import { TransitionModal } from '@/src/components/transition-modal';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ReactNode } from 'react';

import { isHexDark } from '@/src/library-palette';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';

export function LibrarySheet({
  children,
  description,
  footer,
  header,
  height,
  hasForm = false,
  onClose,
  onDismiss,
  title,
  visible,
  backgroundColor,
  borderColor,
  textColor,
  mutedColor,
}: {
  children: ReactNode;
  description?: string;
  footer?: ReactNode;
  header?: ReactNode;
  height?: number;
  hasForm?: boolean;
  onClose: () => void;
  onDismiss?: () => void;
  title: string;
  visible: boolean;
  backgroundColor: string;
  borderColor?: string;
  textColor: string;
  mutedColor: string;
}) {
  const insets = useSafeAreaInsets();
  const darkSurface = backgroundColor === darkTheme.surface || isHexDark(backgroundColor);
  const resolvedBorderColor = borderColor ?? (darkSurface ? darkTheme.borderSubtle : colors.lineSubtle);
  const grabberColor = darkSurface ? 'rgba(255, 255, 255, 0.26)' : 'rgba(50, 37, 31, 0.22)';

  return (
    <TransitionModal sheet onDismiss={onDismiss} onRequestClose={onClose} transparent visible={visible}>
      <View style={styles.overlay}>
        <Pressable accessible={false} onPress={onClose} style={StyleSheet.absoluteFill} />
        <View style={[styles.sheet, { backgroundColor, borderColor: resolvedBorderColor, height, paddingBottom: Math.max(insets.bottom, 20) }]}>
          <View style={[styles.grabber, { backgroundColor: grabberColor }]} />
          <View style={styles.heading}>
            <Text accessibilityRole="header" style={[styles.title, { color: textColor }]}>{title}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="Fechar" onPress={onClose}
              style={({ pressed }) => [styles.close, pressed && styles.pressed]}>
              <Ionicons name="close" color={mutedColor} size={22} accessible={false} />
            </Pressable>
          </View>
          {description ? <Text style={[styles.description, { color: mutedColor }]}>{description}</Text> : null}
          {header}
          {height === undefined && !hasForm ? children : (
            <FormScrollView key={title} contentContainerStyle={styles.scrollContent}
              keyboardDismissMode={footer ? "none" : "on-drag"}
              keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false} style={height === undefined ? styles.compactScroll : styles.scroll}>
              {children}
            </FormScrollView>
          )}
          {footer}
        </View>
      </View>
    </TransitionModal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(22, 18, 15, 0.42)' },
  sheet: {
    maxHeight: '88%',
    paddingTop: 10,
    paddingHorizontal: 22,
    borderTopLeftRadius: radii.large,
    borderTopRightRadius: radii.large,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    borderCurve: 'continuous',
  },
  grabber: { width: 44, height: 5, alignSelf: 'center', marginBottom: 14, borderRadius: 3, backgroundColor: 'rgba(120, 108, 98, 0.36)' },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 5 },
  close: controls.iconButton,
  pressed: controls.buttonPressed,
  title: { flex: 1, fontFamily: typography.editorial, fontSize: 25, fontWeight: '600', lineHeight: 32 },
  description: { marginBottom: 18, fontSize: 14, lineHeight: 20 },
  scroll: { flex: 1, flexShrink: 1 },
  compactScroll: { flexGrow: 0, flexShrink: 1 },
  scrollContent: { paddingBottom: 8 },
});
