import { hasPlusAccess } from '@/src/config/features';
import { useCollectionPurchases } from '@/src/services/collection-access';
import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import { memo, useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  useWindowDimensions,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import { showAlert } from '@/src/components/app-dialog';
import { BookCover } from '@/src/components/book-cover';
import { chooseProfile } from '@/src/components/community-access';
import { LibrarySheet } from '@/src/components/library-sheet';
import { PrimaryButton } from '@/src/components/primary-button';
import { isGoldTheme, profileIsDark, profilePalette, type ProfileTheme } from '@/src/profile-theme';
import { EditionStats, ProfileAvatar, ProfileCard, profileBadges, useProfilePhoto } from '@/src/components/profile-avatar';
import { useAuth } from '@/src/providers/auth-provider';
import { postRoom, useCommunity } from '@/src/services/community';
import { captureShareImage, shareToInstagramOrSystem } from '@/src/services/share-room';
import type { Profile } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import type { Book } from '@/src/types/book';
import { buildAppCommunityShareMessage } from '@/src/utils/deep-links';

export const PROFILE_METRIC_TONES = {
  completed: {
    light: { bg: '#E4EBE0', iconBg: '#FAF5EE', accent: '#4D6344', border: '#D1DEC9' },
    dark: { bg: '#2A3429', iconBg: '#364335', accent: '#B6D0A8', border: '#3E4D3C' },
  },
  collection: {
    light: { bg: '#F3E5DB', iconBg: '#FAF5EE', accent: '#9A4B31', border: '#E5CEBE' },
    dark: { bg: '#3B2C24', iconBg: '#4A382E', accent: '#E5A385', border: '#594236' },
  },
  memories: {
    light: { bg: '#E3EAEF', iconBg: '#FAF5EE', accent: '#425E74', border: '#CCD8E0' },
    dark: { bg: '#26313A', iconBg: '#313F4A', accent: '#A8C5DB', border: '#3E4E5C' },
  },
} as const;

type ShareableBook = Pick<Book, 'id' | 'title' | 'coverUrl' | 'coverColor' | 'artwork'>;

export function ProfileShareSheet({
  visible,
  edition,
  isNight,
  profile,
  username,
  totalPages,
  completedBooks,
  totalBooks,
  noteCount,
  favoriteBooks,
  onClose,
}: {
  visible: boolean;
  edition: ProfileTheme;
  isNight: boolean;
  profile: Profile;
  username?: string;
  totalPages: number;
  completedBooks: number;
  totalBooks: number;
  noteCount: number;
  favoriteBooks: ShareableBook[];
  onClose: () => void;
}) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  const { user } = useAuth();
  const communityProfile = useCommunity((state) => state.profile);
  const cardRef = useRef<View>(null);
  const pendingActionRef = useRef<(() => Promise<void>) | undefined>(undefined);

  const [busy, setBusy] = useState<'image' | 'feed' | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const palette = profilePalette(edition);
  const dark = profileIsDark(edition, isNight);
  const surface = palette?.surface ?? (dark ? darkTheme.surface : colors.paper);
  const ink = palette?.ink ?? (dark ? darkTheme.text : colors.ink);
  const muted = palette?.muted ?? (dark ? darkTheme.textMuted : colors.muted);
  const line = palette?.line ?? (dark ? darkTheme.border : colors.line);
  const accent = palette?.accent ?? (dark ? darkTheme.selectionText : colors.sageDark);

  const isPublic = Boolean(user && communityProfile?.visible);

  const runAfterDismiss = useCallback((action: () => Promise<void>) => {
    if (Platform.OS === 'ios') {
      pendingActionRef.current = action;
      onClose();
    } else {
      void action();
    }
  }, [onClose]);

  const handleShareImage = async () => {
    if (busy || !cardRef.current) return;
    if (Platform.OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setFeedback(null);
    setBusy('image');
    try {
      const capturedUri = await captureShareImage(() =>
        captureRef(cardRef, {
          format: 'png',
          quality: 1,
          width: 1080,
          result: 'tmpfile',
        }),
      );
      setBusy(null);
      runAfterDismiss(async () => {
        try {
          await shareToInstagramOrSystem({
            imageUri: capturedUri,
            dialogTitle: `Perfil de ${profile.name.trim() || 'Leitor(a)'} · Nookly`,
          });
        } finally {
          releaseCapture(capturedUri);
        }
      });
    } catch {
      setBusy(null);
      setFeedback({ kind: 'error', text: 'Não foi possível gerar a imagem agora. Tente novamente.' });
    }
  };

  const handleShareLink = () => {
    if (busy) return;
    if (Platform.OS === 'ios') void Haptics.selectionAsync();
    setFeedback(null);
    if (!user) {
      onClose();
      router.push('/account');
      return;
    }
    const sharePayload = username ? buildAppCommunityShareMessage(username, 'profile') : undefined;
    if (!sharePayload) {
      showAlert(
        'Escolha seu @',
        'Defina um @ no perfil para compartilhar o link direto do seu perfil.',
        [
          { text: 'Cancelar', style: 'cancel' },
          {
            text: 'Definir @',
            onPress: () => {
              onClose();
              router.push('/edit-profile');
            },
          },
        ],
      );
      return;
    }
    runAfterDismiss(async () => {
      try {
        await Share.share(
          { message: sharePayload.message, title: sharePayload.title },
          { subject: sharePayload.title },
        );
      } catch {
        // Cancelado ou indisponível no dispositivo.
      }
    });
  };

  const handlePostToFeed = () => {
    if (busy) return;
    if (Platform.OS === 'ios') void Haptics.selectionAsync();
    setFeedback(null);
    if (!user) {
      onClose();
      router.push('/account');
      return;
    }
    if (!isPublic) {
      onClose();
      chooseProfile(true);
      return;
    }
    showAlert(
      'Publicar perfil no feed?',
      'Seu perfil e cantinho vão aparecer no feed da comunidade.',
      [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Publicar',
          onPress: () => {
            setBusy('feed');
            void postRoom()
              .then(() => {
                if (Platform.OS === 'ios') {
                  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                }
                setFeedback({ kind: 'success', text: 'Publicado no feed da comunidade.' });
              })
              .catch(() => {
                setFeedback({ kind: 'error', text: 'Não foi possível publicar agora. Tente novamente.' });
              })
              .finally(() => setBusy(null));
          },
        },
      ],
    );
  };

  const handleDismiss = () => {
    setFeedback(null);
    const pending = pendingActionRef.current;
    pendingActionRef.current = undefined;
    if (pending) void pending();
  };

  return (
    <LibrarySheet
      visible={visible}
      title="Compartilhar perfil"
      onClose={onClose}
      onDismiss={handleDismiss}
      hasForm
      footer={visible && (
        <View style={styles.actionsWrap}>
          <PrimaryButton
            label={busy === 'image' ? 'Preparando imagem…' : 'Compartilhar imagem'}
            loading={busy === 'image'}
            disabled={Boolean(busy)}
            isNight={dark}
            backgroundColor={palette?.accent}
            textColor={palette?.bg}
            onPress={() => {
              void handleShareImage();
            }}
          />

          <View style={styles.secondaryRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Compartilhar link do perfil"
              disabled={Boolean(busy)}
              onPress={handleShareLink}
              style={({ pressed }) => [
                styles.secondaryAction,
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="link-outline" size={16} color={accent} accessible={false} />
              <Text numberOfLines={1} style={[styles.secondaryBtnText, { color: ink }]}>
                Enviar link
              </Text>
            </Pressable>

            <View style={[styles.secondaryDivider, { backgroundColor: line }]} accessible={false} />

            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Publicar perfil no feed da comunidade"
              disabled={Boolean(busy)}
              onPress={handlePostToFeed}
              style={({ pressed }) => [
                styles.secondaryAction,
                pressed && styles.pressed,
              ]}
            >
              {busy === 'feed' ? (
                <ActivityIndicator size="small" color={accent} />
              ) : (
                <Ionicons name="paper-plane-outline" size={15} color={accent} accessible={false} />
              )}
              <Text numberOfLines={1} style={[styles.secondaryBtnText, { color: ink }]}>
                Postar no feed
              </Text>
            </Pressable>
          </View>
        </View>
      )}
      borderColor={palette?.line}
      backgroundColor={surface}
      textColor={ink}
      mutedColor={muted}
    >
      {visible ? (
        <View style={styles.body}>
          <View ref={cardRef} collapsable={false} style={styles.posterShadowWrap}>
            <ProfileSharePoster
              profile={profile}
              edition={edition}
              dark={dark}
              username={username}
              totalPages={totalPages}
              completedBooks={completedBooks}
              totalBooks={totalBooks}
              noteCount={noteCount}
              favoriteBooks={favoriteBooks}
            />
          </View>

          {feedback ? (
            <Text
              style={[
                styles.feedback,
                { color: feedback.kind === 'error' ? (dark ? darkTheme.danger : colors.danger) : accent },
              ]}
            >
              {feedback.text}
            </Text>
          ) : null}
        </View>
      ) : null}
    </LibrarySheet>
  );
}

const ProfileSharePoster = memo(function ProfileSharePoster({
  edition,
  dark,
  profile,
  username,
  totalPages,
  completedBooks,
  totalBooks,
  noteCount,
  favoriteBooks,
}: {
  edition: ProfileTheme;
  dark: boolean;
  profile: Profile;
  username?: string;
  totalPages: number;
  completedBooks: number;
  totalBooks: number;
  noteCount: number;
  favoriteBooks: ShareableBook[];
}) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  const banner = useProfilePhoto(profile.banner);
  const { width, fontScale } = useWindowDimensions();
  const plus = useCollectionPurchases(state => hasPlusAccess(state.plus));
  const palette = profilePalette(edition);
  const bg = palette?.bg ?? (dark ? darkTheme.bg : colors.cream);
  const ink = palette?.ink ?? (dark ? darkTheme.text : colors.ink);
  const muted = palette?.muted ?? (dark ? darkTheme.textMuted : colors.muted);
  const accent = palette?.accent ?? (dark ? darkTheme.selectionText : colors.sageDark);
  const line = palette?.line ?? (dark ? darkTheme.border : colors.line);
  const portrait = (
    <ProfileAvatar avatar={profile.avatar} name={profile.name} size={60}
      fallbackColor={palette?.surface ?? (dark ? darkTheme.selection : colors.sageSoft)}
      fallbackTextColor={accent} />
  );
  const metrics = [
    [PROFILE_METRIC_TONES.completed, completedBooks, completedBooks === 1 ? 'concluído' : 'concluídos'],
    [PROFILE_METRIC_TONES.collection, totalBooks, 'no acervo'],
    [PROFILE_METRIC_TONES.memories, noteCount, noteCount === 1 ? 'memória' : 'memórias'],
  ] as const;

  return (
    <View style={[styles.poster, { backgroundColor: bg, borderColor: line }]}>
      <View style={[styles.posterBanner, { backgroundColor: palette?.surface ?? (dark ? darkTheme.inputBg : colors.softFill) }]}>
        {banner.uri ? (
          <Image
            source={{ uri: banner.uri }}
            onError={banner.onError}
            contentFit="cover"
            style={StyleSheet.absoluteFill}
          />
        ) : null}
      </View>

      <View style={styles.posterContent}>
        {palette ? (
          <>
            <View style={{ marginTop: -26 }}>
              <ProfileCard edition={edition} isNight={dark} name={profile.name.trim() || 'Leitor(a)'}
                username={username} bio={profile.bio} bioAttribution={profile.bioAttribution}
                plus={plus} avatar={profileBadges(portrait, plus, dark).avatar} />
            </View>
            <EditionStats edition={edition} palette={palette} large={width < 390 || fontScale > 1.15}
              stats={[
                [edition === 'notebook' || isGoldTheme(edition) ? 'Páginas lidas' : 'Páginas', totalPages],
                ['Concluídos', completedBooks], ['Acervo', totalBooks], ['Memórias', noteCount],
              ]} />
          </>
        ) : (
          <>
            <View style={styles.posterHeader}>
              <View style={[styles.posterAvatarRing, { borderColor: bg, backgroundColor: bg }]}>{portrait}</View>
              <View style={styles.posterIdentityText}>
                <Text numberOfLines={1} style={[styles.posterName, { color: ink }]}>
                  {profile.name.trim() || 'Leitor(a)'}
                </Text>
                {username ? (
                  <Text numberOfLines={1} style={[styles.posterHandle, { color: muted }]}>
                    @{username}
                  </Text>
                ) : null}
              </View>
            </View>

            {/* Editorial margin-ruled quote */}
            {profile.bio.trim() ? (
              <View style={[styles.posterQuoteWrap, dark && { borderLeftColor: darkTheme.accent }]}>
                <Text numberOfLines={3} style={[styles.posterQuote, { color: ink }]}>
                  “{profile.bio.trim()}”
                </Text>
                {profile.bioAttribution.trim() ? (
                  <Text numberOfLines={1} style={[styles.posterAttribution, { color: muted }]}>
                    — {profile.bioAttribution.trim()}
                  </Text>
                ) : null}
              </View>
            ) : null}

            {/* Unified reading stats block */}
            <View style={styles.posterStats}>
              <View style={[styles.posterPagesBar, dark && { backgroundColor: darkTheme.selection }]}>
                <View style={[styles.posterPagesIcon, dark && { backgroundColor: darkTheme.surface }]}>
                  <Ionicons name="book-outline" size={14} color={accent} accessible={false} />
                </View>
                <Text style={[styles.posterPagesValue, { color: ink }]}>
                  {totalPages.toLocaleString('pt-BR')}
                </Text>
                <Text style={[styles.posterPagesLabel, { color: muted }]}>
                  {totalPages === 1 ? 'página lida' : 'páginas lidas'}
                </Text>
              </View>

              <View style={styles.posterMetricsRow}>
                {metrics.map(([tones, value, label]) => {
                  const tone = tones[dark ? 'dark' : 'light'];
                  return (
                    <View key={label} style={[styles.posterMetricTile, { backgroundColor: tone.bg, borderColor: tone.border }]}>
                      <Text style={[styles.posterMetricNum, { color: tone.accent }]}>{value.toLocaleString('pt-BR')}</Text>
                      <Text numberOfLines={1} style={[styles.posterMetricLabel, { color: muted }]}>{label}</Text>
                    </View>
                  );
                })}
              </View>
            </View>
          </>
        )}

        {/* Featured books strip if present */}
        {favoriteBooks.length > 0 ? (
          <View style={[styles.posterFavorites,
            edition === 'notebook' && { justifyContent: 'flex-start' },
            edition === 'bound' && { borderBottomWidth: 4, borderColor: line },
          ]}>
            {favoriteBooks.slice(0, 3).map((book, index) => (
              <BookCover
                quality="shelf"
                key={book.id}
                color={book.coverColor}
                coverUrl={book.coverUrl}
                artwork={book.artwork}
                style={[styles.posterFavCover, edition === 'night' && {
                  transform: [{ rotate: `${(index - (favoriteBooks.length - 1) / 2) * 8}deg` }],
                }]}
              />
            ))}
          </View>
        ) : null}

        {/* Editorial colophon */}
        <View style={[styles.posterFooter, { borderTopColor: line }]}>
          <Text style={[styles.posterBrand, { color: ink }]}>Nookly</Text>
          <Text numberOfLines={1} style={[styles.posterUrl, { color: muted }]}>
            nooklyapp.site
          </Text>
        </View>
      </View>
    </View>
  );
});

const useStyles = makeThemeStyles(({ colors }) => StyleSheet.create({
  body: {
    gap: 16,
    paddingTop: 4,
    paddingBottom: 8,
  },
  posterShadowWrap: {
    borderRadius: radii.large,
    elevation: 4,
    boxShadow: '0px 8px 22px rgba(32, 22, 16, 0.11)',
  },
  poster: {
    backgroundColor: colors.cream,
    borderColor: colors.line,
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  posterBanner: {
    height: 70,
    width: '100%',
    backgroundColor: colors.softFill,
    overflow: 'hidden',
  },
  posterContent: {
    paddingHorizontal: 18,
    paddingBottom: 16,
    gap: 15,
  },
  posterHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginTop: -26,
  },
  posterAvatarRing: {
    borderRadius: 36,
    borderWidth: 3.5,
    borderColor: colors.cream,
    backgroundColor: colors.paper,
    padding: 1,
  },
  posterIdentityText: {
    flex: 1,
    paddingTop: 34,
    gap: 2,
  },
  posterName: {
    color: colors.ink,
    fontFamily: typography.editorial,
    fontSize: 22,
    lineHeight: 27,
  },
  posterHandle: {
    color: colors.muted,
    fontFamily: typography.ui,
    fontSize: 13,
    includeFontPadding: false,
  },
  posterQuoteWrap: {
    borderLeftWidth: 2,
    borderLeftColor: colors.terracotta,
    paddingLeft: 12,
    paddingVertical: 2,
    gap: 4,
  },
  posterQuote: {
    color: colors.ink,
    fontFamily: typography.editorial,
    fontSize: 15.5,
    lineHeight: 22,
  },
  posterAttribution: {
    color: colors.muted,
    fontFamily: typography.ui,
    fontSize: 12,
    includeFontPadding: false,
  },
  posterStats: {
    gap: 9,
  },
  posterPagesBar: {
    backgroundColor: colors.sageSoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
  },
  posterPagesIcon: {
    backgroundColor: colors.paper,
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  posterPagesValue: {
    color: colors.ink,
    fontFamily: typography.editorial,
    fontSize: 21,
    lineHeight: 25,
    fontVariant: ['tabular-nums'],
  },
  posterPagesLabel: {
    color: colors.muted,
    fontFamily: typography.ui,
    fontSize: 13,
    fontWeight: '500',
    includeFontPadding: false,
  },
  posterMetricsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  posterMetricTile: {
    flex: 1,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 9,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 2,
  },
  posterMetricNum: {
    fontFamily: typography.editorial,
    fontSize: 20,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
  },
  posterMetricLabel: {
    color: colors.muted,
    fontFamily: typography.ui,
    fontSize: 11,
    fontWeight: '500',
    includeFontPadding: false,
  },
  posterFavorites: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    paddingTop: 2,
  },
  posterFavCover: {
    width: 44,
    height: 62,
    borderRadius: 4,
  },
  posterFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    gap: 8,
  },
  posterBrand: {
    color: colors.ink,
    fontFamily: typography.editorial,
    fontSize: 14,
  },
  posterUrl: {
    color: colors.muted,
    fontFamily: typography.ui,
    fontSize: 11.5,
    flexShrink: 1,
    includeFontPadding: false,
  },
  feedback: {
    fontFamily: typography.ui,
    fontSize: 13,
    textAlign: 'center',
    fontWeight: '500',
  },
  actionsWrap: {
    paddingTop: 6,
    gap: 8,
  },
  secondaryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryAction: {
    flex: 1,
    minHeight: 40,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  secondaryDivider: {
    width: StyleSheet.hairlineWidth,
    height: 18,
  },
  secondaryBtnText: {
    fontFamily: typography.ui,
    fontSize: 13.5,
    fontWeight: '600',
    includeFontPadding: false,
  },
  pressed: controls.buttonPressed,
}));
