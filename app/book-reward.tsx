import { useAppTheme } from '@/src/app-theme';
import { RatingStars } from '@/src/components/book-rating';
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
import { PrimaryButton } from '@/src/components/primary-button';
import { TactileCard, tactileReliefStyle } from '@/src/components/tactile-card';
import { useBookCoverUri } from '@/src/components/use-book-cover-uri';
import { extractDominantCoverColor } from '@/src/services/cover-color';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import {
  buildBookCelebrationPalette,
  hasScannedBookArtwork,
} from '@/src/utils/book-celebration-palette';

export default function BookRewardScreen() {
  const pathname = usePathname();
  const { bookId, completionId } = useLocalSearchParams<{
    bookId: string;
    completionId?: string;
  }>();
  const book = useLibraryStore((state) => state.books.find((item) => item.id === bookId));
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const { isNight, reading } = useAppTheme();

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
    () => buildBookCelebrationPalette(resolvedBookColor, isNight, reading),
    [resolvedBookColor, isNight, reading],
  );

  const isScanned = hasScannedBookArtwork(book);
  const completion = completionId
    ? book?.completions?.find((item) => item.id === completionId)
    : book?.completions?.at(-1);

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
    }, reducedMotion ? 0 : 850);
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
                { backgroundColor: palette.stageSurface },
                tactileReliefStyle(isNight, { borderColor: palette.stageBorder, compact: true }),
                pressed && styles.pressed,
              ]}
            >
              <Ionicons name="share-outline" size={19} color={palette.ink} />
            </Pressable>
          ) : null}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Fechar apresentação"
            onPress={() => router.back()}
            style={({ pressed }) => [
              styles.iconAction,
              { backgroundColor: palette.stageSurface },
              tactileReliefStyle(isNight, { borderColor: palette.stageBorder, compact: true }),
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="close" size={20} color={palette.ink} />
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
              entering={reducedMotion ? undefined : FadeIn.delay(560).duration(380)}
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
                  <RatingStars rating={book.rating} color={palette.accent} size={17} />
                ) : null}
              </View>

              {/* Interactive Reading Choice Card -> opens /sticker-rewards */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ver suas escolhas. Você ganhou 1 escolha livre para seu cantinho"
                onPress={() => router.push('/sticker-rewards')}
                style={({ pressed }) => [styles.rewardWrap, pressed && styles.pressed]}
              >
                <TactileCard
                  compact
                  isNight={isNight}
                  radius={20}
                  backgroundColor={palette.stageSurface}
                  borderColor={palette.stageBorder}
                  style={styles.rewardCard}
                >
                  <View
                    style={[
                      styles.rewardIconWell,
                      { backgroundColor: palette.selectionBg },
                      tactileReliefStyle(isNight, { borderColor: palette.stageBorder, compact: true }),
                    ]}
                  >
                    <Ionicons
                      name="gift-outline"
                      size={19}
                      color={palette.accent}
                      accessible={false}
                    />
                  </View>
                  <View style={styles.rewardCopy}>
                    <Text style={[styles.rewardTitle, { color: palette.ink }]}>
                      +1 escolha para seu cantinho
                    </Text>
                    <Text style={[styles.rewardSubtitle, { color: palette.muted }]}>
                      Use em qualquer peça 3D da sala ou pacote de stickers
                    </Text>
                  </View>
                  <Ionicons
                    name="chevron-forward"
                    size={18}
                    color={palette.muted}
                    accessible={false}
                  />
                </TactileCard>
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
          <PrimaryButton
            label="Personalizar pôster na sala"
            backgroundColor={palette.actionBg}
            textColor={palette.actionText}
            isNight={isNight}
            onPress={() =>
              router.dismissTo({ pathname: '/', params: { posterBookId: book.id } })
            }
          />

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
    width: 38,
    height: 38,
    borderRadius: 13,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  replay: {
    minHeight: 36,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: -10,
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
  rewardWrap: {
    alignSelf: 'stretch',
    marginTop: 6,
  },
  rewardCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  rewardIconWell: {
    width: 38,
    height: 38,
    borderRadius: 13,
    borderCurve: 'continuous',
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
