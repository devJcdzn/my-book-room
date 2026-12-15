import { useAppTheme } from '@/src/app-theme';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { TransitionModal } from '@/src/components/transition-modal';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { ReactNode } from 'react';

import { isHexDark } from '@/src/library-palette';
import { controls, typography } from '@/src/theme';

export function LibrarySheet({
  children,
  description,
  footer,
  header,
  headerAction,
  height,
  fullHeight = false,
  hasForm = false,
  onClose,
  onDismiss,
  onShow,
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
  headerAction?: ReactNode;
  height?: number;
  fullHeight?: boolean;
  hasForm?: boolean;
  onClose: () => void;
  onDismiss?: () => void;
  onShow?: () => void;
  title: string;
  visible: boolean;
  backgroundColor: string;
  borderColor?: string;
  textColor: string;
  mutedColor: string;
}) {
  const { colors, darkTheme } = useAppTheme();
  const insets = useSafeAreaInsets();
  const darkSurface = backgroundColor === darkTheme.surface || isHexDark(backgroundColor);
  const resolvedBorderColor = borderColor ?? (darkSurface ? darkTheme.borderSubtle : colors.lineSubtle);
  const grabberColor = darkSurface ? darkTheme.accent : colors.terracotta;
  const closeBg = darkSurface ? darkTheme.surfaceElevated : colors.softFill;

  const closeButton = (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Fechar"
      hitSlop={6}
      onPress={onClose}
      style={({ pressed }) => [
        styles.close,
        { backgroundColor: closeBg, borderColor: resolvedBorderColor },
        pressed && styles.pressed,
      ]}
    >
      <Ionicons name="close" color={mutedColor} size={18} accessible={false} />
    </Pressable>
  );

  return (
    <TransitionModal sheet onShow={onShow} onDismiss={onDismiss} onRequestClose={onClose} transparent visible={visible}>
      <View style={styles.overlay}>
        <Pressable accessible={false} onPress={onClose} style={StyleSheet.absoluteFill} />
        <View style={[styles.sheet, { backgroundColor, borderColor: resolvedBorderColor, height, paddingBottom: Math.max(insets.bottom, 20) }, fullHeight && styles.fullHeight]}>
          <View style={[styles.grabber, { backgroundColor: grabberColor }]} />
          <View style={[styles.heading, { borderBottomColor: resolvedBorderColor }]}>
            {headerAction ? (
              <>
                <View style={styles.side}>{closeButton}</View>
                <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[styles.compactTitle, { color: textColor }]}>{title}</Text>
                <View style={[styles.side, { alignItems: 'flex-end' }]}>{headerAction}</View>
              </>
            ) : (
              <>
                <Text accessibilityRole="header" style={[styles.title, { color: textColor }]}>{title}</Text>
                {closeButton}
              </>
            )}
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
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 0,
    borderCurve: 'continuous',
  },
  fullHeight: { height: '98%', maxHeight: '98%' },
  grabber: { width: 40, height: 4, alignSelf: 'center', marginBottom: 14, borderRadius: 99, opacity: 0.48 },
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingBottom: 12,
    marginBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  close: {
    width: 36,
    height: 36,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: controls.buttonPressed,
  title: { flex: 1, fontFamily: typography.editorial, fontSize: 25, fontWeight: '600', lineHeight: 32 },
  side: { flex: 1, minWidth: 64, alignItems: 'flex-start' },
  compactTitle: { flexShrink: 1, fontFamily: typography.editorial, textAlign: 'center', fontSize: 20, lineHeight: 28 },
  description: { marginBottom: 18, fontSize: 14, lineHeight: 20 },
  scroll: { flex: 1, flexShrink: 1 },
  compactScroll: { flexGrow: 0, flexShrink: 1 },
  scrollContent: { paddingBottom: 8 },
});
