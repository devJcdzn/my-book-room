import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { controls, radii, typography } from '@/src/theme';

export function ReadingEmptyState({
  isNight,
  artwork,
  emblemIcon,
  title,
  description,
  label,
  icon,
  onPress,
  compact = false,
}: {
  isNight: boolean;
  artwork?: number;
  emblemIcon?: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  label?: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress?: () => void;
  compact?: boolean;
}) {
  const { colors, darkTheme } = useAppTheme();
  const surface = isNight ? darkTheme.surface : colors.paper;
  const well = isNight ? darkTheme.surfaceElevated : colors.softFill;
  const border = isNight ? darkTheme.border : colors.line;
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const ornamentColor = isNight ? darkTheme.accent : colors.terracotta;
  const buttonBg = isNight ? darkTheme.primary : colors.ink;
  const buttonInk = isNight ? darkTheme.actionText : colors.paper;

  return (
    <View
      style={[
        styles.card,
        compact && styles.cardCompact,
        { backgroundColor: surface, borderColor: border },
      ]}
    >
      <View style={styles.emblemRow} accessible={false}>
        <View style={[styles.rule, { backgroundColor: border }]} />
        <View style={[styles.emblemWell, { backgroundColor: well, borderColor: border }]}>
          {artwork ? (
            <Image
              source={artwork}
              contentFit="contain"
              style={styles.artwork}
              accessible={false}
            />
          ) : (
            <Ionicons
              name={emblemIcon ?? 'book-outline'}
              size={28}
              color={accent}
              accessible={false}
            />
          )}
        </View>
        <View style={[styles.rule, { backgroundColor: border }]} />
      </View>

      <Text accessibilityRole="header" style={[styles.title, { color: ink }]}>
        {title}
      </Text>

      <Text style={[styles.description, { color: muted }]}>
        {description}
      </Text>

      {label && onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={label}
          onPress={onPress}
          style={({ pressed }) => [
            styles.button,
            { backgroundColor: buttonBg },
            pressed && styles.pressed,
          ]}
        >
          {icon ? (
            <Ionicons name={icon} size={17} color={buttonInk} accessible={false} />
          ) : null}
          <Text style={[styles.label, { color: buttonInk }]}>{label}</Text>
        </Pressable>
      ) : (
        <View style={styles.fleuronRow} accessible={false}>
          <View style={[styles.fleuronDot, { backgroundColor: ornamentColor }]} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingVertical: 30,
    marginVertical: 8,
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  cardCompact: {
    paddingHorizontal: 20,
    paddingVertical: 24,
  },
  emblemRow: {
    width: '100%',
    maxWidth: 210,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 18,
  },
  rule: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
  },
  emblemWell: {
    width: 78,
    height: 78,
    borderRadius: 39,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
  },
  artwork: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontFamily: typography.editorial,
    fontSize: 22,
    lineHeight: 29,
    textAlign: 'center',
    letterSpacing: -0.2,
    marginBottom: 8,
  },
  description: {
    maxWidth: 272,
    fontFamily: typography.ui,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
  },
  button: {
    minHeight: 46,
    paddingHorizontal: 22,
    paddingVertical: 11,
    borderRadius: radii.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    marginTop: 20,
  },
  label: {
    fontFamily: typography.ui,
    fontSize: 15,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'center',
  },
  fleuronRow: {
    marginTop: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fleuronDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    opacity: 0.45,
  },
  pressed: controls.buttonPressed,
});
