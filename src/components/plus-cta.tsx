import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import type { PropsWithChildren } from 'react';
import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { PlusFeature } from '@/src/utils/plus-paywall';
import { useAuth } from '@/src/providers/auth-provider';
import { openPlusPaywall } from '@/src/services/collection-purchases';
import { colors, controls, darkTheme, typography } from '@/src/theme';

export function useOpenPlus(feature?: PlusFeature) {
  const { user, isLoading } = useAuth();
  return () => {
    if (isLoading) return;
    if (user) void openPlusPaywall(feature);
    else router.push({ pathname: '/plus', params: feature ? { feature } : {} });
  };
}

export function PlusPreview({ children, locked, night, label, title, calendar = false, style }: PropsWithChildren<{
  locked: boolean;
  night: boolean;
  label: string;
  title: string;
  calendar?: boolean;
  style: StyleProp<ViewStyle>;
}>) {
  const openPlus = useOpenPlus(calendar ? 'activity' : 'estimate');
  const actionText = night ? darkTheme.bg : colors.paper;
  if (!locked) return <View style={style}>{children}</View>;

  return (
    <View style={style}>
      <Text accessibilityRole="header" style={[styles.title, { color: night ? darkTheme.text : colors.ink }]}>{title}</Text>
      <View style={styles.preview}>
        <Image
          accessible={false}
          source={calendar ? require('@/assets/images/plus-activity-preview.png') : require('@/assets/images/plus-estimate-preview.png')}
          contentFit="fill"
          tintColor={night ? darkTheme.selectionText : colors.sageDark}
          style={[styles.pattern, { aspectRatio: calendar ? 660 / 400 : 660 / 192 }]}
        />
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, styles.overlay]}>
          <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={openPlus}
            style={({ pressed }) => [controls.button, styles.button, {
              backgroundColor: night ? darkTheme.selectionText : colors.sageDark,
            }, pressed && controls.buttonPressed]}>
            <Ionicons name="lock-closed-outline" size={15} color={actionText} />
            <Text style={[controls.buttonText, { color: actionText, fontWeight: '600' }]}>Desbloquear com Nookly+</Text>
            <Ionicons name="chevron-forward" size={14} color={actionText} />
          </Pressable>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  preview: { borderRadius: 24, borderCurve: 'continuous', overflow: 'hidden' },
  title: { fontFamily: typography.editorial, fontSize: 22 },
  pattern: { width: '100%', opacity: 0.62 },
  overlay: { alignItems: 'center', justifyContent: 'center', padding: 12 },
  button: { flexDirection: 'row', gap: 8, maxWidth: '100%' },
});
