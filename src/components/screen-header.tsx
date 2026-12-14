import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { controls, typography } from '@/src/theme';

export function ScreenHeader({ title, isNight, onBack, right, rightWidth, compactTop = false }: {
  title: string;
  isNight: boolean;
  onBack: () => void;
  right?: ReactNode;
  rightWidth?: number;
  compactTop?: boolean;
}) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const sideWidth = rightWidth ? Math.max(controls.iconButton.width, rightWidth) : undefined;
  const line = isNight ? darkTheme.border : colors.line;
  const dot = isNight ? darkTheme.accent : colors.terracotta;
  return (
    <View style={[styles.header, { paddingTop: (compactTop ? 0 : insets.top) + 8 }]}>
      <View style={[styles.left, sideWidth ? { width: sideWidth } : undefined]}>
        <ScreenBackButton isNight={isNight} onPress={onBack} />
      </View>
      <View style={styles.titleWrap}>
        <Text accessibilityRole="header" numberOfLines={1} style={[styles.title, isNight && styles.nightText]}>{title}</Text>
        <View style={styles.ornament} accessible={false}>
          <View style={[styles.ornamentLine, { backgroundColor: line }]} />
          <View style={[styles.ornamentDot, { backgroundColor: dot }]} />
          <View style={[styles.ornamentLine, { backgroundColor: line }]} />
        </View>
      </View>
      <View style={[styles.right, sideWidth ? { width: sideWidth } : undefined]}>{right}</View>
    </View>
  );
}

export function ScreenBackButton({ isNight, onPress, palette }: { isNight: boolean; onPress: () => void; palette?: { surface: string; line: string; accent: string } }) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  return (
    <Pressable
      accessibilityLabel="Voltar"
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.back,
        isNight && styles.nightBack,
        !isNight && !palette && styles.dayShadow,
        palette && { backgroundColor: palette.surface, borderColor: palette.line },
        pressed && styles.pressed,
      ]}
    >
      <Ionicons color={palette?.accent ?? (isNight ? darkTheme.text : colors.ink)} name="chevron-back" size={22} />
    </Pressable>
  );
}

const useStyles = makeThemeStyles(({ colors, darkTheme }) => StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingBottom: 14 },
  back: {
    width: controls.iconButton.width,
    height: controls.iconButton.height,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.paper,
    borderWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: 2,
    borderColor: colors.line,
  },
  dayShadow: { boxShadow: '0 2px 6px rgba(50, 37, 31, 0.05)' },
  nightBack: { backgroundColor: darkTheme.surface, borderColor: darkTheme.border },
  titleWrap: { flex: 1, alignItems: 'center', gap: 3 },
  title: { fontFamily: typography.editorial, fontSize: 24, lineHeight: 30, textAlign: 'center', color: colors.ink },
  nightText: { color: darkTheme.text },
  ornament: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  ornamentLine: { width: 20, height: StyleSheet.hairlineWidth },
  ornamentDot: { width: 4, height: 4, borderRadius: 2 },
  left: { width: controls.iconButton.width, height: controls.iconButton.height, alignItems: 'flex-start', justifyContent: 'center' },
  right: { width: controls.iconButton.width, height: controls.iconButton.height, alignItems: 'flex-end', justifyContent: 'center' },
  pressed: { opacity: 0.78, transform: [{ translateY: 1 }] },
}));
