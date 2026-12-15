import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useCommunityPalette, useCommunityImage } from '@/src/components/community';
import { profileBadges } from '@/src/components/profile-avatar';
import { PaperSurface } from '@/src/components/paper-surface';
import { TactileCard, tactileReliefStyle } from '@/src/components/tactile-card';
import { hasPlusAccess } from '@/src/config/features';
import { useAuth } from '@/src/providers/auth-provider';
import type { Person } from '@/src/services/community';
import { controls, radii, typography } from '@/src/theme';
import { buildAppCommunityShareMessage } from '@/src/utils/deep-links';

const RECENT_READERS_LIMIT = 6;
const recentReadersKey = (account: string) => `community.recent_readers.${account}`;

function isStoredPerson(value: unknown): value is Person {
  return Boolean(
    value
    && typeof value === 'object'
    && typeof (value as Person).id === 'string'
    && typeof (value as Person).name === 'string',
  );
}

export async function loadRecentReaders(account: string): Promise<Person[]> {
  if (!account) return [];
  try {
    const raw = await AsyncStorage.getItem(recentReadersKey(account));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(isStoredPerson).slice(0, RECENT_READERS_LIMIT);
  } catch {
    return [];
  }
}

export async function rememberRecentReader(account: string, person: Person): Promise<Person[]> {
  if (!account) return [];
  const existing = await loadRecentReaders(account);
  const next = [person, ...existing.filter(item => item.id !== person.id)].slice(0, RECENT_READERS_LIMIT);
  try {
    await AsyncStorage.setItem(recentReadersKey(account), JSON.stringify(next));
  } catch {
    // Cache local é melhor-esforço e nunca bloqueia a navegação.
  }
  return next;
}

export async function clearRecentReaders(account: string): Promise<void> {
  if (!account) return;
  try {
    await AsyncStorage.removeItem(recentReadersKey(account));
  } catch {
    // Melhor-esforço.
  }
}

export function ReaderSearchBar({
  value,
  onChangeText,
  onSubmit,
  loading = false,
}: {
  value: string;
  onChangeText: (text: string) => void;
  onSubmit?: () => void;
  loading?: boolean;
}) {
  const p = useCommunityPalette();
  const [focused, setFocused] = useState(false);

  return (
    <View
      style={[
        styles.searchBar,
        { backgroundColor: p.surface },
        tactileReliefStyle(p.night, { borderColor: focused ? p.accent : p.border, compact: true }),
      ]}
    >
      <Ionicons
        name="search-outline"
        size={18}
        color={focused ? p.accent : p.muted}
        accessible={false}
      />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder="Buscar por nome ou @usuário"
        placeholderTextColor={p.muted}
        autoCapitalize="none"
        autoCorrect={false}
        returnKeyType="search"
        keyboardAppearance={p.night ? 'dark' : 'light'}
        selectionColor={p.accent}
        accessibilityLabel="Buscar leitores por nome ou usuário"
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        onSubmitEditing={onSubmit}
        style={[styles.searchInput, { color: p.text }]}
      />
      {loading ? (
        <ActivityIndicator size="small" color={p.accent} />
      ) : value.length > 0 ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Limpar busca"
          hitSlop={8}
          onPress={() => {
            if (Platform.OS === 'ios') void Haptics.selectionAsync();
            onChangeText('');
          }}
          style={({ pressed }) => [styles.clearButton, pressed && controls.buttonPressed]}
        >
          <Ionicons name="close-circle" size={18} color={p.muted} />
        </Pressable>
      ) : null}
    </View>
  );
}

function RecentReaderPill({ person, onSelect }: { person: Person; onSelect: (person: Person) => void }) {
  const p = useCommunityPalette();
  const { source, key, retry } = useCommunityImage(person.id, person.avatar);

  return (
    <TactileCard
      isNight={p.night}
      compact
      backgroundColor={p.surface}
      borderColor={p.border}
      radius={16}
      style={styles.recentPillCard}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`Abrir perfil de ${person.name}`}
        onPress={() => onSelect(person)}
        style={({ pressed }) => [styles.recentPillInner, pressed && controls.buttonPressed]}
      >
        <View style={[styles.recentAvatar, { backgroundColor: p.selection }]}>
          <Text style={[styles.recentInitial, { color: p.accent }]}>{person.name.slice(0, 1).toUpperCase()}</Text>
          {source && (
            <Image
              source={source}
              onError={retry}
              cachePolicy="memory-disk"
              recyclingKey={key}
              style={StyleSheet.absoluteFill}
            />
          )}
        </View>
        <Text numberOfLines={1} style={[styles.recentName, { color: p.text }]}>
          {person.name}
        </Text>
      </Pressable>
    </TactileCard>
  );
}

export function RecentReadersStrip({
  readers,
  onSelect,
  onClear,
}: {
  readers: Person[];
  onSelect: (person: Person) => void;
  onClear: () => void;
}) {
  const p = useCommunityPalette();
  if (readers.length === 0) return null;

  return (
    <View style={styles.recentSection}>
      <View style={styles.sectionHeaderRow}>
        <Text style={[styles.sectionHeaderLabel, { color: p.muted }]}>Visitados recentemente</Text>
        <Pressable accessibilityRole="button" onPress={onClear} hitSlop={8} style={({ pressed }) => pressed && controls.buttonPressed}>
          <Text style={[styles.clearLink, { color: p.accent }]}>Limpar</Text>
        </Pressable>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.recentScrollContent}
      >
        {readers.map(person => (
          <RecentReaderPill key={person.id} person={person} onSelect={onSelect} />
        ))}
      </ScrollView>
    </View>
  );
}

export function ReaderDirectoryCard({
  person,
  onPress,
  actionLabel,
  onAction,
}: {
  person: Person;
  onPress?: () => void;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const p = useCommunityPalette();
  const showPlus = person.visible !== false && hasPlusAccess(person.isPlus === true);
  const { source, key, retry } = useCommunityImage(person.id, person.avatar);

  const portraitView = (
    <View style={[styles.avatar, { backgroundColor: p.selection }]}>
      <Text style={[styles.avatarInitial, { color: p.accent }]}>{person.name.slice(0, 1).toUpperCase()}</Text>
      {source && (
        <Image
          source={source}
          onError={retry}
          cachePolicy="memory-disk"
          recyclingKey={key}
          style={StyleSheet.absoluteFill}
        />
      )}
    </View>
  );
  const { avatar, badge } = profileBadges(portraitView, showPlus, p.night, false);
  const bio = person.visible ? person.bio?.trim() : undefined;

  const content = (
    <View style={styles.readerRow}>
      <View style={styles.avatarWrap}>{avatar}</View>
      <View style={styles.readerCopy}>
        <Text
          accessibilityLabel={badge ? `${person.name}, Nookly+` : person.name}
          numberOfLines={2}
          style={[styles.readerName, { color: p.text }]}
        >
          {person.name}
          {badge}
        </Text>
        <View style={styles.metaRow}>
          <Text numberOfLines={1} style={[styles.readerHandle, { color: p.muted }]}>
            {person.handle ? `@${person.handle}` : 'Perfil privado'}
          </Text>
          {!person.visible && (
            <View style={[styles.privateBadge, { backgroundColor: p.selection }]}>
              <Text style={[styles.privateBadgeText, { color: p.accent }]}>Privado</Text>
            </View>
          )}
        </View>
        {bio ? (
          <Text numberOfLines={2} style={[styles.readerBio, { color: p.muted }]}>
            {bio}
          </Text>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${actionLabel} ${person.name}`}
          onPress={onAction}
          style={({ pressed }) => [
            styles.inlineActionButton,
            { backgroundColor: p.selection },
            tactileReliefStyle(p.night, { borderColor: p.border, compact: true }),
            pressed && controls.buttonPressed,
          ]}
        >
          <Text style={[styles.inlineActionLabel, { color: p.accent }]}>{actionLabel}</Text>
        </Pressable>
      ) : (
        <Ionicons name="chevron-forward" size={17} color={p.muted} accessible={false} />
      )}
    </View>
  );

  return (
    <TactileCard isNight={p.night} compact backgroundColor={p.surface} borderColor={p.border} style={styles.readerCard}>
      {onPress ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Abrir perfil de ${person.name}`}
          onPress={onPress}
          style={({ pressed }) => pressed && controls.buttonPressed}
        >
          {content}
        </Pressable>
      ) : (
        content
      )}
    </TactileCard>
  );
}

export function OwnHandleShareCard() {
  const { username } = useAuth();
  const p = useCommunityPalette();
  const handle = username?.trim().toLowerCase();

  const onShare = async () => {
    if (!handle) {
      router.push('/edit-profile');
      return;
    }
    if (Platform.OS === 'ios') void Haptics.selectionAsync();
    const sharePayload = buildAppCommunityShareMessage(handle, 'profile');
    if (!sharePayload) return;
    try {
      await Share.share(
        { message: sharePayload.message, title: sharePayload.title },
        { subject: sharePayload.title },
      );
    } catch {
      // Cancelado ou indisponível no dispositivo.
    }
  };

  return (
    <PaperSurface isNight={p.night} backgroundColor={p.surface} borderColor={p.border} style={styles.shareCard}>
      <View style={styles.shareRow}>
        <View style={[styles.shareBadge, { backgroundColor: p.selection }]}>
          <Ionicons
            name={handle ? 'at-outline' : 'person-add-outline'}
            size={19}
            color={p.accent}
            accessible={false}
          />
        </View>
        <View style={styles.shareCopy}>
          <Text numberOfLines={1} style={[styles.shareTitle, { color: p.text }]}>
            {handle ? `@${handle}` : 'Escolha seu @'}
          </Text>
          <Text style={[styles.shareSubtitle, { color: p.muted }]}>
            {handle
              ? 'Compartilhe seu @ para amigos te encontrarem por aqui.'
              : 'Defina um @ no perfil para que amigos encontrem você.'}
          </Text>
        </View>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={handle ? `Enviar meu usuário @${handle}` : 'Definir meu usuário'}
          onPress={() => void onShare()}
          style={({ pressed }) => [
            styles.shareButton,
            { backgroundColor: p.selection },
            tactileReliefStyle(p.night, { borderColor: p.border, compact: true }),
            pressed && controls.buttonPressed,
          ]}
        >
          {handle && <Ionicons name="share-outline" size={15} color={p.accent} accessible={false} />}
          <Text style={[styles.shareButtonText, { color: p.accent }]}>{handle ? 'Enviar' : 'Definir'}</Text>
        </Pressable>
      </View>
    </PaperSurface>
  );
}

const styles = StyleSheet.create({
  searchBar: {
    height: 48,
    borderRadius: 16,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 10,
  },
  searchInput: {
    flex: 1,
    height: '100%',
    paddingVertical: 0,
    paddingTop: 0,
    paddingBottom: 0,
    fontFamily: typography.ui,
    fontSize: 15,
    textAlignVertical: 'center',
    includeFontPadding: false,
  },
  clearButton: {
    width: 28,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  recentSection: {
    gap: 8,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionHeaderLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  clearLink: {
    fontSize: 13,
    fontWeight: '600',
  },
  recentScrollContent: {
    gap: 8,
    paddingVertical: 2,
  },
  recentPillCard: {
    padding: 0,
    overflow: 'hidden',
  },
  recentPillInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  recentAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  recentInitial: {
    fontSize: 13,
    fontWeight: '600',
  },
  recentName: {
    maxWidth: 112,
    fontSize: 13,
    fontWeight: '600',
  },
  readerCard: {
    padding: 0,
    overflow: 'hidden',
  },
  readerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
  },
  avatarWrap: {
    paddingVertical: 2,
  },
  avatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarInitial: {
    fontSize: 18,
    fontWeight: '600',
  },
  readerCopy: {
    flex: 1,
    gap: 3,
  },
  readerName: {
    fontSize: 15,
    fontWeight: '700',
    lineHeight: 20,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  readerHandle: {
    flexShrink: 1,
    fontSize: 13,
    lineHeight: 17,
  },
  privateBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radii.full,
  },
  privateBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  readerBio: {
    fontSize: 13,
    lineHeight: 18,
    marginTop: 2,
  },
  inlineActionButton: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: 11,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineActionLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  shareCard: {
    padding: 0,
    overflow: 'hidden',
  },
  shareRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
  },
  shareBadge: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareCopy: {
    flex: 1,
    gap: 2,
  },
  shareTitle: {
    fontFamily: typography.editorial,
    fontSize: 18,
    lineHeight: 22,
  },
  shareSubtitle: {
    fontSize: 12,
    lineHeight: 16,
  },
  shareButton: {
    height: 36,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  shareButtonText: {
    fontSize: 13,
    fontWeight: '600',
  },
});
