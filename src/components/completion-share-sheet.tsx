import { useShareExport } from '@/src/hooks/use-share-export';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { RatingStars } from '@/src/components/book-rating';
import { LibrarySheet } from '@/src/components/library-sheet';
import { NooklyWatermark } from '@/src/components/nookly-watermark';
import { useBookCoverUri } from '@/src/components/use-book-cover-uri';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
import type { Book, BookCompletion } from '@/src/types/book';
import { buildBookCelebrationPalette } from '@/src/utils/book-celebration-palette';
import { displayReadingDate } from '@/src/utils/reading-days';

const CARD_WIDTH = 320;
const CARD_HEIGHT = (CARD_WIDTH * 16) / 9;

type InkId = 'cover' | 'sage' | 'terracotta' | 'ocean' | 'honey';

const INK_PRESETS: readonly {
  id: InkId;
  label: string;
  light: string;
  dark: string;
}[] = [
  { id: 'cover', label: 'Cor da capa', light: colors.sageDark, dark: darkTheme.selectionText },
  { id: 'sage', label: 'Sálvia', light: '#5E6E54', dark: '#AEC4A2' },
  { id: 'terracotta', label: 'Terracota', light: '#A6543C', dark: '#E29880' },
  { id: 'ocean', label: 'Azul', light: '#3D6478', dark: '#92BDD2' },
  { id: 'honey', label: 'Mel', light: '#966F2E', dark: '#E2BD78' },
];

export function CompletionShareSheet({
  book,
  completion,
  isNight,
  onClose,
}: {
  book: Book;
  completion: Pick<BookCompletion, 'rating' | 'notes'> & { date?: string };
  isNight: boolean;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const sheetHeight = Math.min(Math.round(height * 0.88), 720);
  const scale = Math.min(
    1,
    (width - 52) / CARD_WIDTH,
    Math.max(190, sheetHeight - 238) / CARD_HEIGHT,
  );
  const card = useRef<View>(null);

  const sharing = useShareExport('Não foi possível compartilhar a imagem. Tente novamente.', onClose);
  const { busy, error } = sharing;
  const [tone, setTone] = useState<'light' | 'dark'>(isNight ? 'dark' : 'light');
  const [inkId, setInkId] = useState<InkId>('cover');

  const coverUri = useBookCoverUri(book, 'cover');
  const [coverState, setCoverState] = useState<{ uri: string; failed: boolean }>();

  const dark = tone === 'dark';
  const cardBg = dark ? darkTheme.bg : colors.cream;
  const cardSurface = dark ? darkTheme.surface : colors.paper;
  const cardBorder = dark ? darkTheme.border : colors.lineSubtle;
  const text = dark ? darkTheme.text : colors.ink;
  const muted = dark ? darkTheme.textMuted : colors.muted;

  const coverPalette = useMemo(
    () => buildBookCelebrationPalette(book.dominantCoverColor ?? book.coverColor, dark),
    [book.coverColor, book.dominantCoverColor, dark],
  );
  const coverSwatchDot = useMemo(
    () => buildBookCelebrationPalette(book.dominantCoverColor ?? book.coverColor, false).primary,
    [book.coverColor, book.dominantCoverColor],
  );

  const accent = useMemo(() => {
    if (inkId === 'cover') return coverPalette.accent;
    const preset = INK_PRESETS.find((item) => item.id === inkId) ?? INK_PRESETS[1];
    return dark ? preset.dark : preset.light;
  }, [coverPalette.accent, dark, inkId]);

  const sheetSurface = isNight ? darkTheme.surface : colors.paper;
  const sheetSoft = isNight ? darkTheme.surfaceElevated : colors.softFill;
  const sheetText = isNight ? darkTheme.text : colors.ink;
  const sheetMuted = isNight ? darkTheme.textMuted : colors.muted;
  const sheetBorder = isNight ? darkTheme.border : colors.line;
  const actionBg = isNight ? darkTheme.primary : colors.ink;
  const actionText = isNight ? darkTheme.actionText : colors.paper;

  const coverReady = !coverUri || coverState?.uri === coverUri;
  const hasNotes = Boolean(completion.notes?.trim());

  const share = async () => {
    if (!card.current || !coverReady || busy) return;
    await sharing.share(() => captureRef(card, { format: 'png', result: 'tmpfile', width: 1080, height: 1920 }), { dialogTitle: 'Compartilhar conclusão' });
  };

  return (
    <LibrarySheet
      onDismiss={() => void sharing.onDismiss()}
      visible={!sharing.hidden}
      height={sheetHeight}
      title="Compartilhar"
      onClose={onClose}
      backgroundColor={sheetSurface}
      textColor={sheetText}
      mutedColor={sheetMuted}
      footer={
        <View style={styles.shareFooter}>
          {error ? (
            <Text
              accessibilityRole="alert"
              style={[styles.errorText, { color: isNight ? darkTheme.danger : colors.danger }]}
            >
              {error}
            </Text>
          ) : null}

          {/* Tactile Ink Swatches + Claro / Escuro Toggle */}
          <View style={styles.paletteRow}>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Cor de destaque"
              style={styles.swatchesGroup}
            >
              {INK_PRESETS.map((preset) => {
                const selected = inkId === preset.id;
                const dotColor = preset.id === 'cover' ? coverSwatchDot : preset.light;
                return (
                  <Pressable
                    key={preset.id}
                    accessibilityRole="radio"
                    accessibilityLabel={preset.label}
                    accessibilityState={{ selected }}
                    onPress={() => {
                      if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                      setInkId(preset.id);
                    }}
                    style={({ pressed }) => [styles.swatchHit, pressed && controls.buttonPressed]}
                  >
                    <View
                      style={[
                        styles.swatchDot,
                        {
                          backgroundColor: dotColor,
                          borderWidth: selected ? 2.5 : 1,
                          borderColor: selected ? sheetText : sheetBorder,
                        },
                      ]}
                    >
                      {selected ? (
                        <Ionicons name="checkmark" size={13} color={colors.white} accessible={false} />
                      ) : preset.id === 'cover' ? (
                        <Ionicons name="book-outline" size={11} color={colors.white} accessible={false} />
                      ) : null}
                    </View>
                  </Pressable>
                );
              })}
            </View>

            <Pressable
              accessibilityRole="button"
              accessibilityLabel={dark ? 'Mudar cartão para tema claro' : 'Mudar cartão para tema escuro'}
              onPress={() => {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                setTone((current) => (current === 'dark' ? 'light' : 'dark'));
              }}
              style={({ pressed }) => [
                styles.toneToggle,
                { backgroundColor: sheetSoft, borderColor: sheetBorder },
                pressed && controls.buttonPressed,
              ]}
            >
              <Ionicons
                name={dark ? 'moon' : 'sunny-outline'}
                size={16}
                color={sheetText}
                accessible={false}
              />
              <Text style={[styles.toneToggleText, { color: sheetText }]}>
                {dark ? 'Escuro' : 'Claro'}
              </Text>
            </Pressable>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityState={{ busy, disabled: busy || !coverReady }}
            disabled={busy || !coverReady}
            onPress={() => void share()}
            style={({ pressed }) => [
              controls.button,
              styles.action,
              { backgroundColor: actionBg },
              (busy || !coverReady) && controls.buttonDisabled,
              pressed && controls.buttonPressed,
            ]}
          >
            {busy ? (
              <ActivityIndicator color={actionText} />
            ) : (
              <Ionicons name="share-outline" size={19} color={actionText} />
            )}
            <Text style={[controls.buttonText, { color: actionText }]}>
              {!coverReady ? 'Carregando capa…' : 'Compartilhar imagem'}
            </Text>
          </Pressable>
        </View>
      }
    >
      <View style={styles.content}>
        <View style={[styles.preview, { height: CARD_HEIGHT * scale }]}>
          <View style={[styles.scaledCard, { transform: [{ scale }] }]}>
            <View
              ref={card}
              collapsable={false}
              style={[styles.card, { width: CARD_WIDTH, backgroundColor: cardBg }]}
            >
              {/* Top Date / Milestone Header */}
              <View style={styles.cardHeader}>
                <Text allowFontScaling={false} style={[styles.headerTitle, { color: accent }]}>
                  Leitura concluída
                </Text>
                {completion.date ? (
                  <Text allowFontScaling={false} style={[styles.headerDate, { color: muted }]}>
                    {displayReadingDate(completion.date)}
                  </Text>
                ) : null}
              </View>

              {/* Framed Cover Centerpiece */}
              <View style={styles.artworkStage}>
                <View
                  style={[
                    styles.frame,
                    hasNotes ? styles.frameWithNotes : styles.frameSolo,
                    { backgroundColor: cardSurface, borderColor: cardBorder },
                  ]}
                >
                  <View style={[styles.cover, { backgroundColor: book.coverColor }]}>
                    {coverUri && !(coverState?.uri === coverUri && coverState.failed) ? (
                      <Image
                        key={coverUri}
                        source={coverUri}
                        contentFit="cover"
                        transition={0}
                        style={StyleSheet.absoluteFill}
                        onDisplay={() => setCoverState({ uri: coverUri, failed: false })}
                        onError={() => setCoverState({ uri: coverUri, failed: true })}
                      />
                    ) : (
                      <Text allowFontScaling={false} numberOfLines={4} style={styles.fallback}>
                        {book.title}
                      </Text>
                    )}
                  </View>
                </View>
              </View>

              {/* Book Identity & Rating */}
              <View style={styles.bookMeta}>
                <Text
                  allowFontScaling={false}
                  numberOfLines={2}
                  adjustsFontSizeToFit
                  style={[styles.title, { color: text }]}
                >
                  {book.title}
                </Text>
                {book.author ? (
                  <Text allowFontScaling={false} numberOfLines={1} style={[styles.author, { color: muted }]}>
                    {book.author}
                  </Text>
                ) : null}
                {completion.rating ? (
                  <View style={styles.starsWrap}>
                    <RatingStars rating={completion.rating} color={accent} />
                  </View>
                ) : null}
              </View>

              {/* Editorial Review Note */}
              {hasNotes ? (
                <View
                  style={[
                    styles.reviewCard,
                    { backgroundColor: cardSurface, borderColor: cardBorder },
                  ]}
                >
                  <Text
                    allowFontScaling={false}
                    numberOfLines={4}
                    style={[styles.reviewText, { color: text }]}
                  >
                    “{completion.notes!.trim()}”
                  </Text>
                </View>
              ) : null}

              <NooklyWatermark
                color={text}
                mutedColor={muted}
                size={15}
                showDomain
                style={[styles.footer, { borderTopColor: cardBorder }]}
              />
            </View>
          </View>
        </View>
      </View>
    </LibrarySheet>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingTop: 4,
    alignItems: 'center',
  },
  preview: {
    width: '100%',
    overflow: 'hidden',
  },
  scaledCard: {
    position: 'absolute',
    left: '50%',
    marginLeft: -CARD_WIDTH / 2,
    transformOrigin: 'center top',
    borderRadius: 18,
    overflow: 'hidden',
    boxShadow: '0px 8px 24px rgba(0, 0, 0, 0.14)',
  },
  card: {
    aspectRatio: 9 / 16,
    paddingHorizontal: 22,
    paddingTop: 24,
    paddingBottom: 14,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  cardHeader: {
    alignItems: 'center',
    gap: 2,
  },
  headerTitle: {
    fontFamily: typography.editorial,
    fontSize: 19,
    lineHeight: 24,
  },
  headerDate: {
    fontSize: 11.5,
  },
  artworkStage: {
    flex: 1,
    width: '100%',
    minHeight: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  frame: {
    aspectRatio: 0.68,
    padding: 5,
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    boxShadow: '0px 10px 24px rgba(24, 18, 14, 0.18)',
  },
  frameSolo: {
    height: '88%',
  },
  frameWithNotes: {
    height: '82%',
  },
  cover: {
    flex: 1,
    borderRadius: 6,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallback: {
    color: colors.white,
    fontFamily: typography.editorial,
    textAlign: 'center',
    padding: 10,
  },
  bookMeta: {
    width: '100%',
    alignItems: 'center',
    gap: 3,
  },
  title: {
    fontFamily: typography.editorial,
    fontSize: 21,
    lineHeight: 26,
    textAlign: 'center',
  },
  author: {
    fontSize: 12.5,
    textAlign: 'center',
  },
  starsWrap: {
    paddingTop: 3,
  },
  reviewCard: {
    width: '100%',
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 13,
    paddingVertical: 9,
  },
  reviewText: {
    fontSize: 12.5,
    lineHeight: 17.5,
    textAlign: 'center',
  },
  footer: {
    width: '100%',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 8,
  },
  shareFooter: {
    paddingTop: 10,
    gap: 10,
  },
  errorText: {
    fontSize: 13,
    textAlign: 'center',
  },
  paletteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  swatchesGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  swatchHit: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchDot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toneToggle: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  toneToggleText: {
    fontSize: 13,
    fontWeight: '600',
  },
  action: {
    flexDirection: 'row',
    gap: 8,
  },
});
