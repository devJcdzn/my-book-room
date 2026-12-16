import { useAppTheme } from '@/src/app-theme';
import { RatingStars } from '@/src/components/book-rating';
import { LibrarySheet } from '@/src/components/library-sheet';
import { NooklyWatermark } from '@/src/components/nookly-watermark';
import { PrimaryButton } from '@/src/components/primary-button';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { useAdaptiveCover, useBookCoverUri } from '@/src/components/use-book-cover-uri';
import { useShareExport } from '@/src/hooks/use-share-export';
import { typography } from '@/src/theme';
import type { Book, BookCompletion } from '@/src/types/book';
import { displayReadingDate } from '@/src/utils/reading-days';
import type { getReadingControlsPalette } from '@/src/utils/reading-session';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Platform,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import { postBook, postCompletion, useCommunity } from '@/src/services/community';
import { ActivityBookCard } from './community';
import { CoverAtmosphereBackdrop, FORMAT_TABS, PublicationSwitch, SessionThemes, useBookCardTheme, type SessionCoverTint, type ShareImageMode } from './session-themes';
import { useLibraryStore } from '@/src/store/library-store';

const SHARE_CARD_WIDTH = 320;
const SHARE_CARD_RADIUS = 28;
const SHARE_CARD_HEIGHT: Record<ShareImageMode, number> = {
  story: 569,
  card: 400, horizontal: 204,
};

const cardText = { allowFontScaling: false } as const;

export function CompletionShareSheet({
  book,
  completion: saved,
  communityOnly = false,
  isNight,
  onClose,
}: {
  book: Book;
  completion?: Partial<BookCompletion>;
  communityOnly?: boolean;
  isNight: boolean;
  onClose: () => void;
}) {
  const { id: appThemeId, isNight: appNight, reading: palette } = useAppTheme();
  const night = isNight ?? appNight;
  const completion = saved ?? {};
  const profile = useCommunity(state => state.profile);
  const [period, setPeriod] = useState(communityOnly ? profile?.period : undefined);
  const [posting, setPosting] = useState(false);
  const lock = useRef(false);
  const canPublish = !!period && !!profile?.chosen && profile.visible && profile.period === period;
  const publish = communityOnly || canPublish;
  const action = saved ? 'Terminou de ler' : book.status === 'want-to-read' ? 'Quer ler' : 'Lendo';
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const card = useRef<View>(null);

  const sharing = useShareExport('Não foi possível compartilhar a imagem. Tente novamente.', onClose);
  const { error } = sharing;
  const busy = sharing.busy || posting;

  const [mode, setMode] = useState<ShareImageMode>('story');
  const theme = useBookCardTheme(book, completion.cardStyle);
  const horizontal = publish || mode === 'horizontal';
  const cardWidth = horizontal ? 400 : SHARE_CARD_WIDTH;
  const [previewHeight, setPreviewHeight] = useState(0);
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
  const coverReady = horizontal || !coverUri || coverState?.uri === coverUri || timedOutUri === coverUri;

  const cardHeight = SHARE_CARD_HEIGHT[mode] + (horizontal && completion.notes?.trim() ? 84 : 0);
  const previewScale = Math.min(1, (width - 48) / cardWidth, Math.max(0, previewHeight - 16) / cardHeight);
  const scaledWidth = Math.round(cardWidth * previewScale);
  const scaledHeight = Math.round(cardHeight * previewScale);

  const submit = async () => {
    if (lock.current || !canPublish || !period) return;
    lock.current = true;
    setPosting(true);
    sharing.setError('');
    try {
      if (saved) {
        if (completion.rating == null) return;
        await postCompletion(book, completion.rating, completion.notes, theme.style, completion.id);
      } else {
        await postBook(book, theme.style, period);
      }
      onClose();
    } catch {
      sharing.setError('Não foi possível publicar. Tente novamente.');
    } finally {
      lock.current = false;
      setPosting(false);
    }
  };

  const share = async () => {
    if (communityOnly || !card.current || !coverReady || busy) return;
    await sharing.share(
      async () => {
        const uri = await captureRef(card, {
        format: 'png',
        quality: 1,
        width: 1080,
        height: Math.round(1080 * cardHeight / cardWidth),
        result: 'tmpfile',
        });
        if (completion.id) useLibraryStore.getState().setCardStyle('completion', book.id, completion.id, theme.style);
        return uri;
      },
      { dialogTitle: 'Compartilhar livro' },
    );
  };

  const artwork = horizontal ? (
    <ActivityBookCard exporting local book={book} activity={action} rating={completion.rating}
      favorite={!!saved && book.isFavorite} review={completion.notes} {...theme.style} />
  ) : (
    <CompletionShareCard heading={saved ? 'Leitura concluída' : book.status === 'reading' ? 'Lendo' : 'Quero ler'} book={book} completion={completion} coverFailed={coverFailed} coverUri={coverUri}
      isDark={theme.night} isSpecialTheme={theme.controls.selected === appThemeId} mode={mode}
      onCoverSettled={onCoverSettled} palette={theme.palette} tint={theme.tint} />
  );

  return (
    <>
      {!publish && <View
        ref={card}
        collapsable={false}
        pointerEvents="none"
        style={[styles.exportCanvas, { width: cardWidth, height: cardHeight }]}
      >
        {artwork}
      </View>}

      <LibrarySheet
        onDismiss={() => void sharing.onDismiss()}
        visible={!sharing.hidden}
        fullHeight={!publish} hasForm={publish} height={!publish && horizontal ? cardHeight + 326 + insets.bottom : undefined}
        title={communityOnly ? 'Compartilhar leitura' : 'Compartilhar'}
        onClose={() => { if (!busy) onClose(); }}
        backgroundColor={palette.surface}
        borderColor={palette.border}
        textColor={palette.text}
        mutedColor={palette.muted}
        header={(
          <View style={styles.controlsHeader}>
            {!communityOnly && profile?.visible && profile.chosen && !!completion.rating && (
              <PublicationSwitch value={publish} disabled={busy} onValueChange={on => {
                sharing.setError('');
                setPeriod(on ? profile.period : undefined);
              }} />
            )}
            {!publish && <SegmentedTabs
              stacked={width < 390} items={FORMAT_TABS}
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
            />}
            <SessionThemes {...theme.controls} disabled={busy} />
          </View>
        )}
        footer={(
          <View style={styles.shareFooterWrap}>
            {communityOnly && saved && completion.rating == null && (
              <Text style={{ color: palette.muted }}>Avalie o livro para publicar a conclusão.</Text>
            )}
            {error ? (
              <Text accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.errorText, { color: palette.danger }]}>
                {error}
              </Text>
            ) : null}
            <PrimaryButton
              label={posting ? 'Publicando…' : publish ? 'Publicar no feed' : busy ? 'Preparando...' : !coverReady ? 'Carregando capa…' : 'Compartilhar imagem'}
              loading={busy}
              disabled={busy || !coverReady || (publish && (!canPublish || (!!saved && completion.rating == null)))}
              isNight={night}
              backgroundColor={palette.action}
              textColor={palette.actionText}
              onPress={() => { if (publish) void submit(); else void share(); }}
            />
          </View>
        )}
      >
        {publish ? (
          <View style={{ paddingVertical: 6 }}>
              <ActivityBookCard local book={book} activity={action} rating={completion.rating}
                favorite={!!saved && book.isFavorite} review={completion.notes?.trim().slice(0, 2000)} {...theme.style} />
          </View>
        ) : <View style={styles.previewArea} onLayout={event => setPreviewHeight(event.nativeEvent.layout.height)}>
          <View
            style={[
              styles.previewFrame,
              {
                width: scaledWidth,
                height: scaledHeight,
                borderRadius: Math.round((horizontal ? 16 : SHARE_CARD_RADIUS) * previewScale),
              },
            ]}
          >
            <View
              style={{
                width: cardWidth,
                height: cardHeight,
                transform: [{ scale: previewScale }],
                transformOrigin: 'top left',
              }}
            >
              {artwork}
            </View>
          </View>
        </View>}
      </LibrarySheet>
    </>
  );
}

function CompletionShareCard({
  heading, book,
  completion,
  coverUri,
  coverFailed,
  onCoverSettled,
  palette,
  mode, tint,
  isDark = false,
  isSpecialTheme = false,
}: {
  book: Book;
  completion: Partial<BookCompletion>;
  heading: string;
  coverUri?: string;
  coverFailed: boolean;
  onCoverSettled?: (uri: string, failed: boolean) => void;
  palette: ReturnType<typeof getReadingControlsPalette>;
  mode: 'story' | 'card';
  tint?: SessionCoverTint;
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

  const ratingBlock = heading === 'Leitura concluída' && (completion.rating || book.isFavorite) ? (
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
      {tint && <CoverAtmosphereBackdrop coverUri={coverUri} tint={tint} variant={mode} />}
      <View
        pointerEvents="none"
        style={[styles.cardInnerFrame, { borderColor: palette.border, opacity: isSpecialTheme ? 0.65 : 0.45 }]}
      />

      {isStory ? (
        <>
          <View style={styles.storyHeader}>
            <Text {...cardText} style={[styles.storyHeaderTitle, { color: palette.accent }]}>
              {heading}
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
                {heading}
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
  previewArea: {
    flex: 1,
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
