import { appTheme, useAppTheme } from '@/src/app-theme';
import { isProfileTheme, themeNames } from '@/src/profile-theme';
import { extractCoverPalette } from '@/src/services/cover-color';
import { typography } from '@/src/theme';
import type { Book } from '@/src/types/book';
import { hexToRgba, sessionCardPalette } from '@/src/utils/book-details-palette';
import type { CardStyle, SessionTone } from '@/src/utils/community';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { Platform, Switch, Pressable, StyleSheet, Text, View } from 'react-native';
import { tactileReliefStyle } from './tactile-card';
import { useBookCoverUri } from './use-book-cover-uri';

export type ShareImageMode = 'story' | 'card' | 'horizontal';
export const FORMAT_TABS: readonly {
  id: ShareImageMode;
  label: string;
  icon: 'phone-portrait-outline' | 'grid-outline' | 'phone-landscape-outline';
}[] = [
  { id: 'story', label: 'Story', icon: 'phone-portrait-outline' },
  { id: 'card', label: 'Card', icon: 'grid-outline' },
  { id: 'horizontal', label: 'Horizontal', icon: 'phone-landscape-outline' },
];

export function useBookCardTheme(book?: Pick<Book, 'coverUrl' | 'artwork' | 'dominantCoverColor' | 'coverColor'>, saved?: CardStyle) {
  const app = useAppTheme();
  const colors = useSessionColors(book);
  const [override, onSelect] = useState<SessionTone>();
  const selected = override ?? (saved?.sessionColor ? 'cover' :
    saved?.sessionTone === 'paper' || saved?.sessionTone === 'dark' ? saved.sessionTone :
    app.id !== 'default' ? app.id : app.isNight ? 'dark' : 'paper');
  const tint = selected === 'cover' ? sessionCardPalette(colors.color, colors.accent) : undefined;
  const theme = sessionTheme(selected) ?? app;
  const style: CardStyle = tint
    ? { sessionColor: colors.color, sessionAccent: colors.accent }
    : { sessionTone: selected === 'cover' ? 'default' : selected };
  return {
    style, tint, night: tint?.isDark ?? theme.isNight,
    palette: tint ? { ...theme.reading, ...tint, surfaceAlt: tint.surfaceStrong } : theme.reading,
    controls: { selected, onSelect, color: colors.color, coverUri: colors.coverUri },
  };
}

export type SessionCoverTint = NonNullable<ReturnType<typeof sessionCardPalette>>;

export function sessionTheme(tone?: SessionTone) {
  if (tone === 'paper' || tone === 'dark') return appTheme('default', tone === 'dark');
  if (isProfileTheme(tone) && tone !== 'default') return appTheme(tone, false);
}

export function useSessionColors(book?: Pick<Book, 'coverUrl' | 'artwork' | 'dominantCoverColor' | 'coverColor'>) {
  const uri = useBookCoverUri(book);
  const [sample, setSample] = useState<{ uri: string; base?: string; accent?: string }>();
  useEffect(() => {
    if (!uri) return;
    let active = true;
    void extractCoverPalette(uri).then(colors => {
      if (active) setSample({ uri, ...colors });
    });
    return () => { active = false; };
  }, [uri]);
  const current = sample?.uri === uri ? sample : undefined;
  return {
    color: current?.base ?? book?.dominantCoverColor ?? book?.coverColor,
    accent: current?.accent,
    coverUri: uri,
  };
}

export function SessionThemes({ selected, onSelect, community, disabled, color, coverUri }: {
  selected: SessionTone;
  onSelect: (tone: SessionTone) => void;
  community?: boolean;
  disabled?: boolean;
  color?: string;
  coverUri?: string;
}) {
  const { id, reading: p, isNight } = useAppTheme();
  const options: SessionTone[] = community ? ['default'] : [];
  if (!community && id !== 'default') options.push(id);
  if (!community || id !== 'default' || isNight) options.push('paper');
  if (!community || id !== 'default' || !isNight) options.push('dark');
  options.push('cover');

  return (
    <View style={styles.options} accessibilityLabel="Tema do card">
      {options.map(tone => {
        const active = tone === selected;
        const isCover = tone === 'cover';
        const swatch = sessionTheme(tone)?.reading ?? p;
        const label = tone === 'paper'
          ? 'Papel'
          : tone === 'dark'
            ? 'Noite'
            : isCover
              ? 'Da capa'
              : tone === 'default'
                ? (id === 'default' ? (isNight ? 'Noite' : 'Papel') : themeNames[id])
                : themeNames[tone];
        const a11yLabel = isCover ? 'Da capa · Personalizado com a capa do livro' : label;

        const props = {
          accessibilityRole: 'radio' as const,
          accessibilityLabel: a11yLabel,
          accessibilityState: { checked: active, disabled },
          disabled,
          onPress: () => {
            if (active) return;
            if (Platform.OS === 'ios') void Haptics.selectionAsync();
            onSelect(tone);
          },
        };

        if (!isCover) {
          return (
            <Pressable key={tone} {...props} style={({ pressed }) => [
              styles.swatchButton, pressed && styles.pillPressed, disabled && styles.pillDisabled,
            ]}>
              <View style={[styles.ring, { borderColor: active ? p.accent : 'transparent' }]}>
                <View style={[styles.swatchDot, { backgroundColor: swatch.surface, borderColor: swatch.accent }]} />
              </View>
            </Pressable>
          );
        }

        return (
          <View key={tone} style={styles.coverOption}>
            <View style={[styles.divider, { backgroundColor: p.muted }]} />
            <Pressable {...props} hitSlop={4} style={({ pressed }) => [
              styles.pill,
              active
                ? [
                    { backgroundColor: p.selection },
                    tactileReliefStyle(isNight, { borderColor: p.accent, compact: true, flatShadow: true }),
                    styles.pillActiveBorder,
                  ]
                : [styles.pillInactive, { backgroundColor: p.surface, borderColor: p.border }],
              pressed && styles.pillPressed,
              disabled && styles.pillDisabled,
            ]}>
              <View style={[styles.miniCoverFrame, { borderColor: active ? p.accent : p.border, backgroundColor: color ?? p.accent }]}>
                {coverUri ? (
                  <Image source={coverUri} recyclingKey={coverUri} contentFit="cover" style={StyleSheet.absoluteFill} accessible={false} />
                ) : (
                  <View style={styles.miniCoverSpine} />
                )}
              </View>
              <Text numberOfLines={1} style={[styles.pillLabel, { color: active ? p.accent : p.text }]}>{label}</Text>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

export function CoverAtmosphereBackdrop({
  coverUri,
  tint,
  variant,
}: {
  coverUri?: string;
  tint: SessionCoverTint;
  variant: 'story' | 'card';
}) {
  const angle = variant === 'story' ? 165 : 125;
  const { surfaceStrong, background, end } = tint;

  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: background }]}>
      {coverUri && (
        <Image
          source={coverUri}
          recyclingKey={coverUri}
          accessible={false}
          contentFit="cover"
          blurRadius={16}
          style={styles.atmosphereImage}
        />
      )}
      <View
        style={[
          StyleSheet.absoluteFill,
          {
            experimental_backgroundImage: `linear-gradient(${angle}deg, ${hexToRgba(surfaceStrong, 0.96)} 0%, ${hexToRgba(background, 0.52)} 34%, ${hexToRgba(surfaceStrong, 0.94)} 64%, ${end} 100%)`,
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
  },
  swatchButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  ring: { padding: 3, borderRadius: 20, borderWidth: 2 },
  coverOption: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  divider: { width: 20, height: StyleSheet.hairlineWidth, opacity: 0.55 },
  pill: {
    height: 36,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  pillActiveBorder: {
    borderWidth: 1.5,
  },
  pillInactive: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  pillPressed: {
    opacity: 0.82,
    transform: [{ translateY: 1 }],
  },
  pillDisabled: {
    opacity: 0.48,
  },
  swatchDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    borderWidth: 1.25,
  },
  miniCoverFrame: {
    width: 15,
    height: 21,
    borderRadius: 3,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  miniCoverSpine: {
    position: 'absolute',
    left: 2.5,
    top: 0,
    bottom: 0,
    width: 1.5,
    backgroundColor: 'rgba(255, 255, 255, 0.35)',
  },
  pillLabel: {
    fontFamily: typography.ui,
    fontSize: 12.5,
    fontWeight: '600',
  },
  atmosphereImage: {
    ...StyleSheet.absoluteFill,
    opacity: 0.78,
    transform: [{ scale: 1.12 }],
  },
});

export function PublicationSwitch({ value, disabled, onValueChange }: {
  value: boolean;
  disabled: boolean;
  onValueChange: (enabled: boolean) => void;
}) {
  const { reading } = useAppTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, gap: 12 }}>
      <Text style={{ flex: 1, color: reading.text, fontSize: 16 }}>Publicar na comunidade</Text>
      <View style={{ justifyContent: 'center', height: Platform.OS === 'ios' ? 28 : 44 }}>
        <Switch accessibilityLabel="Publicar na comunidade" value={value} disabled={disabled}
          trackColor={{ true: reading.accent }} onValueChange={onValueChange} />
      </View>
    </View>
  );
}
