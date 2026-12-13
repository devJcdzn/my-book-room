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
  const badge = showPlus ? (
    <Text>
      {'\u00a0'}
      <Ionicons name="add-circle" size={heading ? 23 : 18} color={night ? colors.plusGoldLight : colors.plusGoldDark} />
    </Text>
  ) : null;
  return { avatar, badge };
}

export function ProfileCard({
  isNight,
  name,
  username,
  bio,
  bioAttribution,
  avatar,
  nameBadge,
  action,
}: {
  isNight: boolean;
  name: string;
  username?: string | null;
  bio?: string;
  bioAttribution?: string;
  avatar: React.ReactNode;
  nameBadge?: React.ReactNode;
  action?: React.ReactNode;
}) {
  return (
    <View style={[styles.profileCard, isNight && styles.nightCard]}>
      <View style={styles.profileRow}>
        {avatar}
        <View style={styles.profileInfo}>
          <Text numberOfLines={2} selectable accessibilityLabel={nameBadge ? `${name}, Nookly+` : name}
            style={[styles.name, isNight && styles.darkTitle]}>
            {name}{nameBadge}
          </Text>
          {username && (
            <Text selectable style={[styles.heroSubtitle, isNight && styles.darkMutedText]}>
              @{username}
            </Text>
          )}
        </View>
        {action}
      </View>

      {bio ? (
        <View style={[styles.quoteWrap, isNight && styles.darkDividerTop]}>
          <Text selectable style={[styles.quoteText, isNight && styles.darkTitle]}>
            “{bio}”
          </Text>
          {bioAttribution ? (
            <Text selectable style={[styles.quoteAuthor, isNight && styles.darkMutedText]}>
              — {bioAttribution}
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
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
  heroSubtitle: { fontFamily: typography.ui, fontSize: 15, color: colors.inkSoft },
  darkMutedText: { color: darkTheme.textMuted },
  quoteWrap: { gap: 8, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  darkDividerTop: { borderTopColor: darkTheme.borderSubtle },
  quoteText: { color: colors.ink, fontFamily: typography.editorial, fontSize: 18, lineHeight: 27 },
  quoteAuthor: { color: colors.muted, fontFamily: typography.ui, fontSize: 13 },
});
