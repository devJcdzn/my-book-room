import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { formatWrappedMonthLabel } from '@/src/services/monthly-wrapped';
import { controls, radii, typography } from '@/src/theme';

export function MonthlyWrappedBanner({
  monthKey,
  isNight,
  isNew = false,
  onDismiss,
}: {
  monthKey: string;
  isNight: boolean;
  isNew?: boolean;
  onDismiss?: () => void;
}) {
  const { colors, darkTheme } = useAppTheme();
  const { monthName, year } = formatWrappedMonthLabel(monthKey);
  const surface = isNight ? darkTheme.surface : colors.paper;
  const selection = isNight ? darkTheme.selection : colors.sageSoft;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const border = isNight ? darkTheme.border : colors.lineSubtle;

  const openWrapped = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    router.push({ pathname: '/monthly-wrapped', params: { month: monthKey } });
  };

  return (
    <View style={[styles.card, { backgroundColor: surface, borderColor: border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Abrir Wrapped de ${monthName} ${year}`}
        onPress={openWrapped}
        style={({ pressed }) => [styles.main, pressed && controls.buttonPressed]}
      >
        <View style={[styles.iconWell, { backgroundColor: selection }]}>
          <Ionicons name="sparkles" size={20} color={accent} accessible={false} />
        </View>
        <View style={styles.copy}>
          <Text style={[styles.title, { color: ink }]}>
            {isNew ? `Seu Wrapped de ${monthName} chegou` : `Wrapped de ${monthName}`}
          </Text>
          <Text style={[styles.subtitle, { color: muted }]}>
            Reveja sua evolução, livros e destaques de {year} nos Stories.
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={accent} accessible={false} />
      </Pressable>

      {onDismiss ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Dispensar aviso do Wrapped"
          hitSlop={8}
          onPress={() => {
            if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
            onDismiss();
          }}
          style={({ pressed }) => [styles.dismiss, pressed && controls.buttonPressed]}
        >
          <Ionicons name="close" size={16} color={muted} accessible={false} />
        </Pressable>
      ) : null}
    </View>
  );
}

/** Compact editorial card linking to the past Wrappeds archive (/wrapped-history). */
export function WrappedHistoryLink({
  isNight: nightOverride,
  availableCount,
  hasNewPreviousMonth = false,
  previousMonthName,
  variant = 'profile',
}: {
  isNight?: boolean;
  availableCount: number;
  hasNewPreviousMonth?: boolean;
  previousMonthName?: string;
  variant?: 'profile' | 'insights';
}) {
  const { colors, darkTheme, isNight: appNight } = useAppTheme();
  const isNight = nightOverride ?? appNight;
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const selection = isNight ? darkTheme.selection : colors.sageSoft;
  const surface = isNight ? darkTheme.surface : colors.paper;
  const border = isNight ? darkTheme.border : colors.line;

  const title = variant === 'insights' ? 'Wrappeds anteriores' : 'Retrospectivas';
  const showHighlight = hasNewPreviousMonth && Boolean(previousMonthName);
  const subtitle = showHighlight
    ? `Wrapped de ${previousMonthName} disponível`
    : availableCount > 0
      ? `${availableCount} ${availableCount === 1 ? 'retrospectiva salva' : 'retrospectivas salvas'}`
      : 'Retrospectivas liberadas todo dia 1º';

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Abrir ${title}`}
      onPress={() => {
        if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
        router.push('/wrapped-history');
      }}
      style={({ pressed }) => [
        styles.historyCard,
        { backgroundColor: surface, borderColor: border },
        pressed && controls.buttonPressed,
      ]}
    >
      <View style={[styles.historyIconWell, { backgroundColor: selection }]}>
        <Ionicons
          name={showHighlight ? 'sparkles' : 'sparkles-outline'}
          size={18}
          color={accent}
          accessible={false}
        />
      </View>
      <View style={styles.historyCopy}>
        <Text style={[styles.historyTitle, { color: ink }]}>{title}</Text>
        <Text
          numberOfLines={1}
          style={[
            styles.historySubtitle,
            { color: showHighlight ? accent : muted },
            showHighlight && styles.historySubtitleHighlight,
          ]}
        >
          {subtitle}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={muted} accessible={false} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: 1,
    position: 'relative',
    overflow: 'hidden',
  },
  main: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 15,
    paddingRight: 36,
  },
  iconWell: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontFamily: typography.editorial,
    fontSize: 19,
    lineHeight: 24,
  },
  subtitle: {
    fontSize: 13,
    lineHeight: 18,
  },
  dismiss: {
    position: 'absolute',
    top: 10,
    right: 10,
    width: 26,
    height: 26,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  historyIconWell: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  historyCopy: {
    flex: 1,
    gap: 2,
  },
  historyTitle: {
    fontSize: 16,
    fontWeight: '600',
  },
  historySubtitle: {
    fontSize: 13,
  },
  historySubtitleHighlight: {
    fontWeight: '600',
  },
});
