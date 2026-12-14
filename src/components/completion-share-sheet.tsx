import { appTheme, useAppTheme } from '@/src/app-theme';
import { RatingStars } from '@/src/components/book-rating';
import { LibrarySheet } from '@/src/components/library-sheet';
import { NooklyWatermark } from '@/src/components/nookly-watermark';
import { PrimaryButton } from '@/src/components/primary-button';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { useAdaptiveCover, useBookCoverUri } from '@/src/components/use-book-cover-uri';
import { useShareExport } from '@/src/hooks/use-share-export';
import { themeNames } from '@/src/profile-theme';
import { radii, typography } from '@/src/theme';
import type { Book, BookCompletion } from '@/src/types/book';
import { displayReadingDate } from '@/src/utils/reading-days';
import type { getReadingControlsPalette } from '@/src/utils/reading-session';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

type ShareImageMode = 'story' | 'card';
type ShareCardTone = 'app' | 'light' | 'dark';

const SHARE_CARD_WIDTH = 320;
const SHARE_CARD_RADIUS = 28;
const SHARE_CARD_HEIGHT: Record<ShareImageMode, number> = {
  story: 569,
  card: 400,
};

const FORMAT_TABS: readonly {
  id: ShareImageMode;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'story', label: 'Story', icon: 'phone-portrait-outline' },
  { id: 'card', label: 'Card', icon: 'grid-outline' },
];

const cardText = { allowFontScaling: false } as const;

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
  const { id: appThemeId, isNight: appNight, reading: palette } = useAppTheme();
  const night = isNight ?? appNight;
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const card = useRef<View>(null);

  const sharing = useShareExport('Não foi possível compartilhar a imagem. Tente novamente.', onClose);
  const { busy, error } = sharing;

  const [mode, setMode] = useState<ShareImageMode>('story');
  const hasCustomTheme = appThemeId !== 'default';
  const [cardTone, setCardTone] = useState<ShareCardTone>(() => (hasCustomTheme ? 'app' : night ? 'dark' : 'light'));
  const effectiveTone: ShareCardTone = cardTone === 'app' && !hasCustomTheme ? (night ? 'dark' : 'light') : cardTone;

  const shareTheme = effectiveTone === 'app'
    ? appTheme(appThemeId, night)
    : appTheme('default', effectiveTone === 'dark');
  const sharePalette = shareTheme.reading;
  const shareCardIsSpecial = effectiveTone === 'app' && hasCustomTheme;

  const toneOptions: readonly { id: ShareCardTone; label: string; swatch: string; ring: string }[] = hasCustomTheme
    ? [
        { id: 'app', label: themeNames[appThemeId], swatch: palette.background, ring: palette.accent },
        { id: 'light', label: 'Papel', swatch: '#F6EFE5', ring: '#536149' },
        { id: 'dark', label: 'Noite', swatch: '#191717', ring: '#E9AE7C' },
      ]
    : [
        { id: 'light', label: 'Papel', swatch: '#F6EFE5', ring: '#536149' },
        { id: 'dark', label: 'Noite', swatch: '#191717', ring: '#E9AE7C' },
      ];

  const coverUri = useAdaptiveCover(useBookCoverUri(book, 'cover'), 'detail');
  const [coverState, setCoverState] = useState<{ uri: string; failed: boolean }>();
  const [timedOutUri, setTimedOutUri] = useState<string>();

  useEffect(() => {
    if (!coverUri) return;
    const timeout = setTimeout(() => setTimedOutUri(coverUri), 2500);
    return () => clearTimeout(timeout);
  }, [coverUri]);

  const onCoverSettled = useCallback((uri: string, failed: boolean) => {
    setCoverState((prev) => (prev?.uri === uri && prev.failed === failed ? prev : { uri, failed }));
  }, []);

  const coverFailed = Boolean(coverUri && coverState?.uri === coverUri && coverState.failed);
  const coverReady = !coverUri || coverState?.uri === coverUri || timedOutUri === coverUri;

  const sheetHeight = Math.min(Math.round(height * 0.88), 720);
  const cardHeight = SHARE_CARD_HEIGHT[mode];
  const chromeHeight = 314 + Math.max(0, insets.bottom - 20);
  const availablePreviewHeight = Math.max(200, sheetHeight - chromeHeight);
  const previewScale = Math.min(1, (width - 64) / SHARE_CARD_WIDTH, availablePreviewHeight / cardHeight);
  const scaledWidth = Math.round(SHARE_CARD_WIDTH * previewScale);
  const scaledHeight = Math.round(cardHeight * previewScale);

  const share = async () => {
    if (!card.current || !coverReady || busy) return;
    await sharing.share(
      () => captureRef(card, {
        format: 'png',
        quality: 1,
        width: 1080,
        height: mode === 'story' ? 1920 : 1350,
        result: 'tmpfile',
      }),
      { dialogTitle: 'Compartilhar conclusão' },
    );
  };

  return (
    <>
      <View
        ref={card}
        collapsable={false}
        pointerEvents="none"
        style={[styles.exportCanvas, { width: SHARE_CARD_WIDTH, height: cardHeight }]}
      >
        <CompletionShareCard
          book={book}
          completion={completion}
          coverFailed={coverFailed}
          coverUri={coverUri}
          isDark={shareTheme.isNight}
          isSpecialTheme={shareCardIsSpecial}
          mode={mode}
          onCoverSettled={onCoverSettled}
          palette={sharePalette}
        />
      </View>

      <LibrarySheet
        onDismiss={() => void sharing.onDismiss()}
        visible={!sharing.hidden}
        height={sheetHeight}
        title="Compartilhar"
        onClose={onClose}
        backgroundColor={palette.surface}
        borderColor={palette.border}
        textColor={palette.text}
        mutedColor={palette.muted}
        header={(
          <View style={styles.controlsHeader}>
            <SegmentedTabs
              items={FORMAT_TABS}
              selected={mode}
              isNight={night}
              accentColor={palette.accent}
              mutedColor={palette.muted}
              borderColor={palette.border}
              onSelect={(next) => {
                if (next !== mode && !busy) {
                  if (Platform.OS === 'ios') void Haptics.selectionAsync();
                  setMode(next);
                }
              }}
            />
            <View accessibilityRole="tablist" accessibilityLabel="Tema do card" style={styles.tonePillsRow}>
              {toneOptions.map((option) => {
                const selected = option.id === effectiveTone;
                return (
                  <Pressable
                    key={option.id}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    disabled={busy}
                    onPress={() => {
                      if (selected) return;
                      if (Platform.OS === 'ios') void Haptics.selectionAsync();
                      setCardTone(option.id);
                    }}
                    style={({ pressed }) => [
                      styles.tonePill,
                      {
                        backgroundColor: selected ? palette.selection : palette.surfaceAlt,
                        borderColor: selected ? palette.accent : palette.border,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={[styles.toneSwatch, { backgroundColor: option.swatch, borderColor: option.ring }]} />
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.tonePillLabel,
                        { color: selected ? palette.accent : palette.text },
                        selected && styles.tonePillLabelActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        )}
        footer={(
          <View style={styles.shareFooterWrap}>
            {error ? (
              <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.errorText, { color: palette.danger }]}>
                {error}
              </Text>
            ) : null}
            <PrimaryButton
              label={busy ? 'Preparando...' : !coverReady ? 'Carregando capa…' : 'Compartilhar imagem'}
              loading={busy}
              disabled={busy || !coverReady}
              isNight={night}
              backgroundColor={palette.action}
              textColor={palette.actionText}
              onPress={() => { void share(); }}
            />
          </View>
        )}
      >
        <View style={styles.previewArea}>
          <View
            style={[
              styles.previewFrame,
              {
                width: scaledWidth,
                height: scaledHeight,
                borderRadius: Math.round(SHARE_CARD_RADIUS * previewScale),
              },
            ]}
          >
            <View
              style={{
                width: SHARE_CARD_WIDTH,
                height: cardHeight,
                transform: [{ scale: previewScale }],
                transformOrigin: 'top left',
              }}
            >
              <CompletionShareCard
                book={book}
                completion={completion}
                coverFailed={coverFailed}
                coverUri={coverUri}
                isDark={shareTheme.isNight}
                isSpecialTheme={shareCardIsSpecial}
                mode={mode}
                palette={sharePalette}
              />
            </View>
          </View>
        </View>
      </LibrarySheet>
    </>
  );
}

function CompletionShareCard({
  book,
  completion,
  coverUri,
  coverFailed,
  onCoverSettled,
  palette,
  mode,
  isDark = false,
  isSpecialTheme = false,
}: {
  book: Book;
  completion: Pick<BookCompletion, 'rating' | 'notes'> & { date?: string };
  coverUri?: string;
  coverFailed: boolean;
  onCoverSettled?: (uri: string, failed: boolean) => void;
  palette: ReturnType<typeof getReadingControlsPalette>;
  mode: ShareImageMode;
  isDark?: boolean;
  isSpecialTheme?: boolean;
}) {
  const isStory = mode === 'story';
  const notes = completion.notes?.trim();
  const hasNotes = Boolean(notes);
  const starColor = isDark ? '#E9C478' : '#BE8328';
  const heartColor = isDark ? '#E87363' : '#B65A3D';
  const metaCaption = [
    completion.date ? displayReadingDate(completion.date) : null,
    book.totalPages > 0 ? `${book.totalPages} páginas` : null,
  ].filter(Boolean).join(' · ');

  const coverArtwork = (
    <View
      style={[
        styles.coverBase,
        isStory
          ? (hasNotes ? styles.storyCoverWithNotes : styles.storyCoverLarge)
          : (hasNotes ? styles.compactCoverWithNotes : styles.compactCoverLarge),
        { backgroundColor: book.coverColor },
      ]}
    >
      {coverUri && !coverFailed ? (
        <Image
          key={coverUri}
          cachePolicy="memory-disk"
          contentFit="cover"
          onDisplay={onCoverSettled ? () => onCoverSettled(coverUri, false) : undefined}
          onError={onCoverSettled ? () => onCoverSettled(coverUri, true) : undefined}
          source={coverUri}
          style={StyleSheet.absoluteFill}
          transition={0}
        />
      ) : (
        <Text
          {...cardText}
          numberOfLines={4}
          style={[styles.fallbackCoverTitle, isStory ? styles.fallbackStory : styles.fallbackCompact]}
        >
          {book.title}
        </Text>
      )}
      <View pointerEvents="none" style={styles.coverSheen} />
    </View>
  );

  const ratingBlock = completion.rating || book.isFavorite ? (
    <View style={[styles.ratingBlock, isStory ? styles.ratingBlockStory : styles.ratingBlockCompact]}>
      {completion.rating ? (
        <RatingStars rating={completion.rating} color={starColor} size={isStory ? 22 : 17} />
      ) : null}
      {book.isFavorite ? (
        <View style={[styles.favoriteRow, isStory && styles.favoriteRowCentered]}>
          <Ionicons name="heart" size={isStory ? 13 : 11.5} color={heartColor} accessible={false} />
          <Text
            {...cardText}
            style={[
              styles.favoriteLabel,
              isStory ? styles.favoriteLabelStory : styles.favoriteLabelCompact,
              { color: heartColor },
            ]}
          >
            Favorito
          </Text>
        </View>
      ) : null}
    </View>
  ) : null;

  return (
    <View
      style={[
        styles.shareCardShell,
        isStory ? styles.shareCardStory : styles.shareCardCompact,
        { backgroundColor: palette.background, borderColor: palette.border, height: SHARE_CARD_HEIGHT[mode] },
      ]}
    >
      <View
        pointerEvents="none"
        style={[styles.cardInnerFrame, { borderColor: palette.border, opacity: isSpecialTheme ? 0.65 : 0.45 }]}
      />

      {isStory ? (
        <>
          <View style={styles.storyHeader}>
            <Text {...cardText} style={[styles.storyHeaderTitle, { color: palette.accent }]}>
              Leitura concluída
            </Text>
            {metaCaption ? (
              <Text {...cardText} style={[styles.storyHeaderMeta, { color: palette.muted }]}>
                {metaCaption}
              </Text>
            ) : null}
          </View>

          <View style={styles.storyCenter}>
            {coverArtwork}
            <View style={styles.storyBookCopy}>
              <Text {...cardText} numberOfLines={2} style={[styles.storyTitle, { color: palette.text }]}>
                {book.title}
              </Text>
              {book.author ? (
                <Text {...cardText} numberOfLines={1} style={[styles.storyAuthor, { color: palette.muted }]}>
                  {book.author}
                </Text>
              ) : null}
              {ratingBlock}
            </View>
          </View>

          {hasNotes ? (
            <View style={[styles.quoteBlock, styles.quoteBlockStory, { borderLeftColor: palette.accent }]}>
              <Text {...cardText} numberOfLines={4} style={[styles.quoteText, { color: palette.text }]}>
                {`“${notes}”`}
              </Text>
            </View>
          ) : null}

          <View style={styles.cardFooterGroup}>
            <View style={[styles.cardHairline, { backgroundColor: palette.border }]} />
            <NooklyWatermark color={palette.text} mutedColor={palette.muted} size={14} opacity={0.85} showDomain />
          </View>
        </>
      ) : (
        <>
          <View style={styles.compactTopRow}>
            {coverArtwork}
            <View style={styles.compactBookCopy}>
              <Text {...cardText} numberOfLines={1} style={[styles.compactKicker, { color: palette.accent }]}>
                Leitura concluída
              </Text>
              <Text {...cardText} numberOfLines={3} style={[styles.compactTitle, { color: palette.text }]}>
                {book.title}
              </Text>
              {book.author ? (
                <Text {...cardText} numberOfLines={1} style={[styles.compactAuthor, { color: palette.muted }]}>
                  {book.author}
                </Text>
              ) : null}
              {metaCaption ? (
                <Text {...cardText} numberOfLines={1} style={[styles.compactMeta, { color: palette.muted }]}>
                  {metaCaption}
                </Text>
              ) : null}
              {ratingBlock}
            </View>
          </View>

          {hasNotes ? (
            <View style={[styles.quoteBlock, { borderLeftColor: palette.accent }]}>
              <Text {...cardText} numberOfLines={4} style={[styles.quoteText, { color: palette.text }]}>
                {`“${notes}”`}
              </Text>
            </View>
          ) : null}

          <View style={styles.cardFooterGroup}>
            <View style={[styles.cardHairline, { backgroundColor: palette.border }]} />
            <NooklyWatermark color={palette.text} mutedColor={palette.muted} size={13.5} opacity={0.85} showDomain />
          </View>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  exportCanvas: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: -1,
    backgroundColor: 'transparent',
  },
  controlsHeader: {
    gap: 10,
    paddingTop: 2,
    paddingBottom: 12,
  },
  tonePillsRow: {
    flexDirection: 'row',
    gap: 6,
  },
  tonePill: {
    flexGrow: 1,
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  toneSwatch: {
    width: 11,
    height: 11,
    borderRadius: 6,
    borderWidth: 1.5,
  },
  tonePillLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  tonePillLabelActive: {
    fontWeight: '700',
  },
  previewArea: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  previewFrame: {
    borderCurve: 'continuous',
    overflow: 'hidden',
    boxShadow: '0px 10px 26px rgba(10, 8, 6, 0.24)',
  },
  shareFooterWrap: {
    gap: 8,
    paddingTop: 10,
  },
  errorText: {
    fontSize: 12,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
  shareCardShell: {
    width: SHARE_CARD_WIDTH,
    borderRadius: SHARE_CARD_RADIUS,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  shareCardStory: {
    paddingHorizontal: 26,
    paddingTop: 32,
    paddingBottom: 24,
  },
  shareCardCompact: {
    paddingHorizontal: 22,
    paddingTop: 26,
    paddingBottom: 20,
  },
  cardInnerFrame: {
    position: 'absolute',
    top: 10,
    right: 10,
    bottom: 10,
    left: 10,
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  storyHeader: {
    alignItems: 'center',
    gap: 2,
  },
  storyHeaderTitle: {
    fontFamily: typography.editorial,
    fontSize: 21,
    lineHeight: 26,
    textAlign: 'center',
  },
  storyHeaderMeta: {
    fontSize: 11,
    textAlign: 'center',
  },
  storyCenter: {
    alignItems: 'center',
    gap: 12,
  },
  coverBase: {
    borderRadius: 8,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  storyCoverLarge: {
    width: 122,
    height: 182,
    boxShadow: '0px 12px 24px rgba(10, 6, 4, 0.30)',
  },
  storyCoverWithNotes: {
    width: 104,
    height: 156,
    boxShadow: '0px 12px 24px rgba(10, 6, 4, 0.30)',
  },
  compactCoverLarge: {
    width: 96,
    height: 144,
    boxShadow: '0px 10px 20px rgba(10, 6, 4, 0.26)',
  },
  compactCoverWithNotes: {
    width: 86,
    height: 128,
    boxShadow: '0px 10px 20px rgba(10, 6, 4, 0.26)',
  },
  fallbackCoverTitle: {
    color: '#FAF5EE',
    fontFamily: typography.editorial,
    textAlign: 'center',
    padding: 10,
  },
  fallbackStory: {
    fontSize: 13,
    lineHeight: 17,
  },
  fallbackCompact: {
    fontSize: 11,
    lineHeight: 15,
  },
  coverSheen: {
    ...StyleSheet.absoluteFill,
    borderRadius: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.24)',
  },
  storyBookCopy: {
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 4,
  },
  storyTitle: {
    fontFamily: typography.editorial,
    fontSize: 20,
    lineHeight: 25,
    textAlign: 'center',
  },
  storyAuthor: {
    fontSize: 12.5,
    textAlign: 'center',
  },
  ratingBlock: {
    alignItems: 'flex-start',
  },
  ratingBlockStory: {
    alignItems: 'center',
    gap: 6,
    marginTop: 7,
  },
  ratingBlockCompact: {
    alignItems: 'flex-start',
    gap: 4,
    marginTop: 4,
  },
  favoriteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  favoriteRowCentered: {
    justifyContent: 'center',
  },
  favoriteLabel: {
    fontWeight: '600',
    letterSpacing: 0.25,
  },
  favoriteLabelStory: {
    fontSize: 11.5,
  },
  favoriteLabelCompact: {
    fontSize: 10.5,
  },
  compactTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
  },
  compactBookCopy: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  compactKicker: {
    fontSize: 11,
    fontWeight: '600',
  },
  compactTitle: {
    fontFamily: typography.editorial,
    fontSize: 19,
    lineHeight: 23,
  },
  compactAuthor: {
    fontSize: 12,
  },
  compactMeta: {
    fontSize: 10.5,
    marginTop: 1,
  },
  quoteBlock: {
    borderLeftWidth: 2,
    paddingLeft: 10,
    alignSelf: 'stretch',
  },
  quoteBlockStory: {
    marginHorizontal: 4,
  },
  quoteText: {
    fontFamily: typography.editorial,
    fontSize: 13.5,
    lineHeight: 19.5,
  },
  cardFooterGroup: {
    gap: 10,
  },
  cardHairline: {
    height: StyleSheet.hairlineWidth,
    opacity: 0.5,
  },
});
