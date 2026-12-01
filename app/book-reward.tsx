import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams, usePathname } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppDialog } from '@/src/components/app-dialog';
import { BookCelebrationStage } from '@/src/components/celebrations/book-celebration-stage';
import { CompletionShareSheet } from '@/src/components/completion-share-sheet';
import { useBookCoverUri } from '@/src/components/use-book-cover-uri';
import { extractDominantCoverColor } from '@/src/services/cover-color';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';
import {
  buildBookCelebrationPalette,
  hasScannedBookArtwork,
} from '@/src/utils/book-celebration-palette';
import { getCreditTypeLabel } from '@/src/utils/sticker-rewards';

export default function BookRewardScreen() {
  const pathname = usePathname();
  const { bookId, completionId } = useLocalSearchParams<{
    bookId: string;
    completionId?: string;
  }>();
  const book = useLibraryStore((state) => state.books.find((item) => item.id === bookId));
  const stickerRewards = useLibraryStore((state) => state.stickerRewards);
  const credit = book
    ? stickerRewards.find((reward) => reward.workId === (book.openLibraryWorkKey || book.id))
    : undefined;
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const isNight = resolveAmbience(ambienceMode) === 'night';

  const [sharing, setSharing] = useState(false);
  const [playCount, setPlayCount] = useState(0);
  const [extractedColor, setExtractedColor] = useState<{ uri: string; color: string }>();

  const coverUri = useBookCoverUri(book, 'cover');

  useEffect(() => {
    if (!coverUri || book?.dominantCoverColor) return;
    let active = true;
    void extractDominantCoverColor(coverUri).then((color) => {
      if (active && color) setExtractedColor({ uri: coverUri, color });
    });
    return () => {
      active = false;
    };
  }, [book?.dominantCoverColor, coverUri]);

  const resolvedBookColor =
    book?.dominantCoverColor ??
    (extractedColor && extractedColor.uri === coverUri ? extractedColor.color : undefined) ??
    book?.coverColor;

  const palette = useMemo(
    () => buildBookCelebrationPalette(resolvedBookColor, isNight),
    [resolvedBookColor, isNight],
  );

  const isScanned = hasScannedBookArtwork(book);
  const completion = completionId
    ? book?.completions?.find((item) => item.id === completionId)
    : book?.completions?.at(-1);

  const creditLabel = !credit || credit.genres.length === 0
    ? 'crédito Universal'
    : `crédito de ${getCreditTypeLabel(credit)}`;

  const replay = () => {
    if (process.env.EXPO_OS === 'ios') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    setPlayCount((n) => n + 1);
  };

  useEffect(() => {
    if (book?.status !== 'completed') return;
    const haptic = setTimeout(() => {
      if (process.env.EXPO_OS === 'ios') {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }, reducedMotion ? 0 : 950);
    return () => clearTimeout(haptic);
  }, [book?.id, book?.status, playCount, reducedMotion]);

  return (
    <View style={{ flex: 1, backgroundColor: palette.stageBg }}>
      <AppDialog enabled={pathname === '/book-reward'} />
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={isNight ? 'light' : 'dark'} />

      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 10, paddingBottom: 16 },
        ]}
        showsVerticalScrollIndicator={false}
        style={{ flex: 1, backgroundColor: palette.stageBg }}
      >
        <View style={styles.topRow}>
          {book?.status === 'completed' ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Compartilhar conquista"
              onPress={() => setSharing(true)}
              style={({ pressed }) => [
                styles.iconAction,
                { backgroundColor: palette.stageSurface, borderColor: palette.stageBorder },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="share-outline" size={20} color={palette.ink} />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar apresentação"
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.iconAction,
              { backgroundColor: palette.stageSurface, borderColor: palette.stageBorder },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="close" size={21} color={palette.ink} />
          </Pressable>
        </View>

        {book?.status === 'completed' ? (
          <>
            <BookCelebrationStage
              book={book}
              palette={palette}
              isScanned={isScanned}
              playCount={playCount}
              reducedMotion={reducedMotion}
              onReplay={replay}
            />

            {!reducedMotion ? (
              <Pressable accessibilityRole="button" onPress={replay} style={styles.replay}>
                <Ionicons name="refresh-outline" size={15} color={palette.muted} />
                <Text style={[styles.replayText, { color: palette.muted }]}>Rever animação</Text>
              </Pressable>
            ) : null}

            <Animated.View
              entering={reducedMotion ? undefined : FadeIn.delay(620).duration(380)}
              style={styles.copy}
            >
              <Text
                accessibilityRole="header"
                numberOfLines={2}
                style={[styles.title, { color: palette.ink }]}
              >
                {book.title}
              </Text>

              {book.author ? (
                <Text numberOfLines={1} style={[styles.author, { color: palette.muted }]}>
                  {book.author}
                </Text>
              ) : null}

              <View style={styles.metaRow}>
                <View style={[styles.statusPill, { backgroundColor: palette.selectionBg }]}>
                  <Ionicons
                    name="checkmark-circle-outline"
                    size={16}
                    color={palette.accent}
                    accessible={false}
                  />
                  <Text style={[styles.statusText, { color: palette.accent }]}>
                    Pôster desbloqueado
                  </Text>
                </View>

                {book.rating ? (
                  <View
                    accessible
                    accessibilityLabel={`Sua avaliação: ${book.rating} de 5 estrelas`}
                    style={styles.rating}
                  >
                    {[1, 2, 3, 4, 5].map((value) => (
                      <Ionicons
                        key={value}
                        name={value <= book.rating! ? 'star' : 'star-outline'}
                        size={17}
                        color={palette.accent}
                      />
                    ))}
                  </View>
                ) : null}
              </View>

              {/* Interactive Reading Credit Card -> opens /sticker-rewards */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`Ver meus stickers. Você ganhou 1 ${creditLabel}`}
                onPress={() => router.push('/sticker-rewards')}
                style={({ pressed }) => [
                  styles.rewardCard,
                  { backgroundColor: palette.stageSurface, borderColor: palette.stageBorder },
                  pressed && styles.pressed,
                ]}
              >
                <View style={[styles.rewardIconWell, { backgroundColor: palette.selectionBg }]}>
                  <Ionicons name="gift-outline" size={20} color={palette.accent} accessible={false} />
                </View>
                <View style={styles.rewardCopy}>
                  <Text style={[styles.rewardTitle, { color: palette.ink }]}>
                    +1 {creditLabel}
                  </Text>
                  <Text style={[styles.rewardSubtitle, { color: palette.muted }]}>
                    Disponível para liberar conjuntos de stickers e peças 3D
                  </Text>
                </View>
                <Ionicons
                  name="chevron-forward"
                  size={18}
                  color={palette.muted}
                  accessible={false}
                />
              </Pressable>
            </Animated.View>
          </>
        ) : (
          <Text style={[styles.description, { color: palette.ink }]}>
            Este livro ainda não tem uma capa desbloqueada.
          </Text>
        )}
      </ScrollView>

      {book?.status === 'completed' ? (
        <View
          style={[
            styles.footer,
            { backgroundColor: palette.stageBg, paddingBottom: Math.max(insets.bottom, 14) },
          ]}
        >
          <Pressable
            accessibilityRole="button"
            onPress={() =>
              router.dismissTo({ pathname: '/', params: { posterBookId: book.id } })
            }
            style={({ pressed }) => [
              styles.action,
              { backgroundColor: palette.actionBg },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="image-outline" size={19} color={palette.actionText} />
            <Text style={[styles.actionLabel, { color: palette.actionText }]}>
              Personalizar pôster na sala
            </Text>
          </Pressable>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Compartilhar conquista"
            onPress={() => setSharing(true)}
            style={({ pressed }) => [styles.quietAction, pressed && styles.pressed]}
          >
            <Text style={[styles.quietActionLabel, { color: palette.muted }]}>
              Compartilhar conquista
            </Text>
          </Pressable>
        </View>
      ) : null}

      {sharing && book?.status === 'completed' ? (
        <CompletionShareSheet
          book={book}
          completion={
            completion ?? {
              rating: book.rating,
              notes: book.notes,
              date: book.completedOn,
            }
          }
          isNight={isNight}
          onClose={() => setSharing(false)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    paddingHorizontal: 24,
    gap: 10,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  iconAction: {
    ...controls.iconButton,
    borderWidth: StyleSheet.hairlineWidth,
  },
  replay: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: -12,
  },
  replayText: {
    fontSize: 12,
  },
  copy: {
    alignItems: 'center',
    gap: 8,
  },
  title: {
    fontFamily: typography.editorial,
    fontSize: 30,
    lineHeight: 37,
    textAlign: 'center',
    maxWidth: 340,
  },
  author: {
    fontSize: 14.5,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: -2,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 2,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderRadius: radii.full,
  },
  statusText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  rating: {
    flexDirection: 'row',
    gap: 4,
  },
  rewardCard: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
    marginTop: 6,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  rewardIconWell: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rewardCopy: {
    flex: 1,
    gap: 2,
  },
  rewardTitle: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  rewardSubtitle: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  description: {
    fontSize: 15,
    lineHeight: 23,
    textAlign: 'center',
    maxWidth: 360,
  },
  footer: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    paddingHorizontal: 24,
    paddingTop: 8,
    gap: 6,
  },
  action: {
    ...controls.button,
    flexDirection: 'row',
    gap: 9,
  },
  actionLabel: {
    ...controls.buttonText,
    flexShrink: 1,
    textAlign: 'center',
  },
  quietAction: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quietActionLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  pressed: controls.buttonPressed,
});
