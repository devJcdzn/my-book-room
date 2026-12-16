import { isGoldTheme, profilePalette, type ProfileTheme } from '@/src/profile-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect, useState } from 'react';
import { StyleSheet, AppState, Text, View } from 'react-native';
import { useAuth } from '@/src/providers/auth-provider';
import { cacheAvatar } from '@/src/services/profile-avatar';
import { supabase } from '@/src/services/supabase';
import type { ProfileAvatar as Avatar } from '@/src/types/profile-avatar';
import { darkTheme, colors, typography } from '@/src/theme';

export function useProfilePhoto(avatar?: Avatar) {
  const { user } = useAuth();
  const [failed, setFailed] = useState<string>();
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setFailed(undefined);
        setRefresh((value) => value + 1);
      }
    });
    return () => listener.remove();
  }, []);
  const [cached, setCached] = useState<{ version: string; uri: string }>();
  useEffect(() => {
    if (!avatar || avatar.source === 'none') return;
    let active = true;
    void cacheAvatar(supabase, user?.id ?? 'guest', avatar)
      .then((uri) => {
        if (active && uri) setCached({ version: avatar.version, uri });
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [avatar, user?.id, refresh]);
  const uri =
    avatar?.source === 'none'
      ? undefined
      : cached?.version === avatar?.version
        ? cached?.uri
        : (avatar?.localUri ?? avatar?.providerUrl);
  return { uri: failed === avatar?.version ? undefined : uri, onError: () => setFailed(avatar?.version) };
}

export function ProfileAvatar({
  avatar,
  name,
  size = 72,
  fallbackColor = colors.terracotta,
  fallbackTextColor = colors.paper,
}: {
  avatar?: Avatar;
  name: string;
  size?: number;
  fallbackColor?: string;
  fallbackTextColor?: string;
}) {
  const { uri, onError } = useProfilePhoto(avatar);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: size / 2,
        backgroundColor: fallbackColor,
        overflow: 'hidden',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      {uri ? (
        <Image
          source={{ uri }}
          contentFit="cover"
          onError={onError}
          style={{ width: size, height: size }}
          accessibilityLabel="Foto de perfil"
        />
      ) : (
        <Text style={{ color: fallbackTextColor, fontFamily: typography.editorial, fontSize: size * 0.44 }}>
          {name.trim().charAt(0).toUpperCase() || 'L'}
        </Text>
      )}
    </View>
  );
}

export function profileBadges(portraitView: React.ReactNode, showPlus: boolean, night: boolean, heading = true) {
  const ribbonSize = heading ? 23 : 16;
  const avatar = showPlus ? (
    <View>
      {portraitView}
      <View pointerEvents="none" style={[
        styles.plusRing,
        { borderColor: night ? colors.plusGoldLight : colors.plusGold },
      ]} />
      <Ionicons
        name="bookmark"
        size={ribbonSize}
        color={colors.terracotta}
        accessible={false}
        style={{ position: 'absolute', alignSelf: 'center', bottom: -ribbonSize / 2 }}
      />
    </View>
  ) : portraitView;
  const badge = showPlus && !heading ? (
    <Text>
      {'\u00a0'}
      <Ionicons name="add-circle" size={18} color={night ? colors.plusGoldLight : colors.plusGoldDark} />
    </Text>
  ) : null;
  return { avatar, badge };
}

export function ProfileCard({
  isNight,
  name,
  username,
  followsYou,
  bio,
  bioAttribution,
  avatar,
  plus,
  edition = 'default',
  action,
}: {
  isNight: boolean;
  name: string;
  username?: string | null;
  followsYou?: boolean;
  bio?: string;
  bioAttribution?: string;
  avatar: React.ReactNode;
  plus?: boolean;
  edition?: ProfileTheme;
  action?: React.ReactNode;
}) {
  const palette = profilePalette(edition);
  const centered = edition === 'night';
  const gold = isGoldTheme(edition);
  const goldPaper = edition === 'goldDark' ? '#D9B66E' : '#E9C880';
  const goldInk = '#30220E';
  const goldRule = '#815821';
  const followInk = gold ? goldInk : palette?.ink ?? (isNight ? darkTheme.text : colors.ink);
  const bound = edition === 'bound';
  const notebook = edition === 'notebook';
  return (
    <View style={[styles.profileCard, isNight && styles.nightCard, palette && {
      backgroundColor: gold ? goldPaper : palette.bg, borderColor: gold ? goldRule : palette.bg,
      borderRadius: gold ? 20 : 22, paddingBottom: gold ? 20 : 10, gap: centered ? 10 : 20,
    }]}>
       {gold && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { margin: 5, borderRadius: 15, borderWidth: StyleSheet.hairlineWidth, borderColor: goldRule }]} />}
      <View style={[styles.profileRow, centered && { flexDirection: 'column', gap: 14, marginTop: -32 }]}>
        {centered && <Text accessible={false} style={{ position: 'absolute', left: 12, top: 45, color: palette?.accent, fontSize: 19 }}>✦ · ✧</Text>}
        {avatar}
        <View style={centered ? { alignItems: 'center', gap: 4, width: '100%' } : styles.profileInfo}>
          <Text numberOfLines={2} selectable accessibilityLabel={plus ? `${name}, Nookly+` : name}
            style={[styles.name, isNight && styles.darkTitle, palette && { color: gold ? goldInk : palette.ink }, centered && { textAlign: 'center' }]}>
            {name}
          </Text>
          <View style={styles.byline}>
            {username && (
              <Text selectable numberOfLines={1} style={[styles.heroSubtitle, isNight && styles.darkMutedText, palette && { color: gold ? goldInk : palette.muted }]}>
                @{username}
              </Text>
            )}
            {followsYou && (
              <Text style={[styles.followLabel, { color: followInk, backgroundColor: followInk + '14' }]}>
                Segue você
              </Text>
            )}
            {plus && <Text accessible={false} style={[styles.plusLabel, gold && { color: goldPaper, backgroundColor: goldInk }]}>Nookly+</Text>}
          </View>
        </View>
        {centered && <View style={{ position: 'absolute', right: action ? 4 : 12, top: action ? 32 : 45 }}>
          {action ?? <Text accessible={false} style={{ color: palette?.accent, fontSize: 19 }}>✧ · ✦</Text>}
        </View>}
        {!centered && action}
      </View>

      {bio ? (
        <View style={[styles.quoteWrap, isNight && styles.darkDividerTop, palette && { borderTopWidth: 0, paddingTop: 4 },
          gold && { borderTopColor: goldRule, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 14 },
          notebook && { borderLeftWidth: 3, borderLeftColor: palette?.line, paddingLeft: 14 },
          bound && { backgroundColor: '#FAEFD6', paddingHorizontal: 16, paddingVertical: 14, borderRadius: 4 }]}>
          {bound && <View pointerEvents="none" style={[StyleSheet.absoluteFill, { margin: 5, borderColor: palette?.line, borderWidth: 1 }]} />}
          {gold && <Ionicons name="diamond" accessible={false} size={12} color={goldInk}
            style={{ position: 'absolute', top: -7, alignSelf: 'center', paddingHorizontal: 8, backgroundColor: goldPaper }} />}
          <Text selectable style={[styles.quoteText, isNight && styles.darkTitle, palette && { color: gold ? goldInk : bound ? '#42242A' : palette.ink, textAlign: notebook ? 'left' : 'center' }]}>
            “{bio}”
          </Text>
          {bioAttribution ? (
            <Text selectable style={[styles.quoteAuthor, isNight && styles.darkMutedText, palette && { color: gold ? goldInk : bound ? '#795446' : palette.accent, textAlign: notebook ? 'left' : 'center' }]}>
              — {bioAttribution}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
export function EditionStats({ edition, palette, stats, large }: {
  edition: ProfileTheme;
  palette: NonNullable<ReturnType<typeof profilePalette>>;
  stats: readonly (readonly [string, number | null | undefined])[];
  large: boolean;
}) {
  const gold = isGoldTheme(edition);
  const notebook = edition === 'notebook';
  const bound = edition === 'bound';
  const items = stats.flatMap(([label, value]) => value == null ? [] : [{ label, value: value.toLocaleString('pt-BR') }]);
  const [pages, ...others] = items;
  if (gold && stats[0][1] != null && pages) {
    return (
      <View style={[styles.goldStats, { backgroundColor: palette.surface, flexDirection: large ? 'column' : 'row' }]}>
        <View style={{ alignItems: 'center', justifyContent: 'center', gap: 4, width: large ? '100%' : '44%' }}>
          <Ionicons name="book-outline" size={20} color={palette.accent} />
          <Text selectable numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: typography.editorial, fontSize: 40, maxWidth: '100%', color: palette.accent }}>{pages.value}</Text>
          <Text style={{ color: palette.muted, fontSize: 13 }}>{pages.label}</Text>
        </View>
        <View style={[!large && { flex: 1, paddingLeft: 16, borderLeftWidth: 1, borderColor: palette.line }, { justifyContent: 'space-evenly' }]}>
          {others.map(({ label, value }) => (
            <View key={label} style={styles.statLine}>
              <Text style={{ color: palette.muted, flexShrink: 1, fontSize: 13 }}>{label}</Text>
              <Text selectable style={{ color: palette.ink, fontSize: 18, fontWeight: '600' }}>{value}</Text>
            </View>
          ))}
        </View>
      </View>
    );
  }
  if (notebook) {
    return (
      <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderColor: palette.line }}>
        {items.map(({ label, value }) => (
          <View key={label} style={[styles.statLine, { paddingHorizontal: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: palette.line }]}>
            <Text style={{ fontSize: 15, color: palette.ink }}>{label}</Text>
            <Text selectable style={{ fontFamily: typography.editorial, fontSize: 20, color: palette.accent }}>{value}</Text>
          </View>
        ))}
      </View>
    );
  }
  return (
    <View style={[styles.editionStats, { borderColor: palette.line },
      bound && { backgroundColor: palette.surface, borderRadius: 14, paddingHorizontal: 12, borderTopWidth: 0, borderBottomWidth: 0 }]}>
      {items.map(({ label, value }, i) => (
        <View key={label} style={{ alignItems: 'center', flexGrow: 1, flexBasis: large || bound ? '50%' : '25%',
          flexDirection: bound && !large ? 'row' : 'column', gap: 6, paddingHorizontal: bound ? 8 : 0,
          borderLeftWidth: bound && i % 2 ? StyleSheet.hairlineWidth : 0, borderColor: palette.line }}>
          <Text selectable numberOfLines={1} adjustsFontSizeToFit style={{ color: palette.accent, fontFamily: typography.editorial, fontSize: 24, maxWidth: bound && !large ? '50%' : '100%' }}>{value}</Text>
          <Text style={{ color: palette.ink, fontSize: 12, flexShrink: 1 }}>{label}</Text>
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  goldStats: { borderRadius: 18, padding: 16, gap: 14 },
  statLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 34, gap: 6 },
  editionStats: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 10, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1 },
  byline: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6 },
  followLabel: { fontSize: 12, fontWeight: '500', borderRadius: 5, overflow: 'hidden', paddingVertical: 2, paddingHorizontal: 6 },
  plusLabel: { color: colors.ink, backgroundColor: colors.plusGoldLight, fontSize: 12, fontWeight: '700',
    borderRadius: 10, overflow: 'hidden', paddingVertical: 2, paddingHorizontal: 8 },
  plusRing: { position: 'absolute', top: -3, bottom: -3, left: -3, right: -3, borderWidth: 2, borderRadius: 50 },
  profileCard: {
    gap: 12,
    padding: 16,
    borderRadius: 26,
    borderCurve: 'continuous',
    backgroundColor: colors.paper,
    borderWidth: 1,
    borderColor: colors.lineSubtle,
  },
  nightCard: { backgroundColor: darkTheme.surface, borderColor: darkTheme.border },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  profileInfo: { flex: 1, gap: 3 },
  name: { color: colors.ink, fontFamily: typography.editorial, fontSize: 26, lineHeight: 34 },
  darkTitle: { color: darkTheme.text },
  heroSubtitle: { maxWidth: '100%', flexShrink: 1, fontFamily: typography.ui, fontSize: 15, color: colors.inkSoft },
  darkMutedText: { color: darkTheme.textMuted },
  quoteWrap: { gap: 8, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  darkDividerTop: { borderTopColor: darkTheme.borderSubtle },
  quoteText: { color: colors.ink, fontFamily: typography.editorial, fontSize: 18, lineHeight: 27 },
  quoteAuthor: { color: colors.muted, fontFamily: typography.ui, fontSize: 13 },
});
