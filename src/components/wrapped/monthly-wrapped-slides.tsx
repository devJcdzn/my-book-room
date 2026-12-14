import { useAdaptiveCover } from '@/src/components/use-book-cover-uri';
import { Image } from 'expo-image';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeInUp, ReduceMotion, ZoomIn } from 'react-native-reanimated';

import { RatingStars } from '@/src/components/book-rating';
import { NooklyWatermark } from '@/src/components/nookly-watermark';
import { STICKER_ASSETS } from '@/src/components/sticker-assets';
import { StickerRow } from '@/src/components/sticker-picker';
import {
  WrappedArchPortalGraphic,
  WrappedEdgeBarsBackdrop,
  WrappedOpArtBackdrop,
  WrappedPaperGrain,
  WrappedStarburstFrame,
  WrappedSwirlBackdrop,
} from '@/src/components/wrapped/wrapped-graphics';
import type {
  MonthlyWrappedData,
  WrappedSlideId,
  WrappedThemeId,
} from '@/src/services/monthly-wrapped';
import { deriveCoverAccentHex } from '@/src/services/share-book-journal';
import { getReadingNotePalette, typography } from '@/src/theme';
import type { Book } from '@/src/types/book';
import { formatReadingDuration } from '@/src/utils/reading-session';

export const WRAPPED_CAPTURE_WIDTH = 360;
export const WRAPPED_CAPTURE_HEIGHT = 640;

export type WrappedPosterPalette = {
  isDark: boolean;
  background: string;
  surface: string;
  text: string;
  muted: string;
  accent: string;
  secondaryAccent: string;
  border: string;
  stripe: string;
  ribbon: string;
  starburstOuter: string;
  starburstMid: string;
  starburstInner: string;
};

export const WRAPPED_THEMES: readonly {
  id: WrappedThemeId;
  label: string;
  swatch: string;
}[] = [
  { id: 'night', label: 'Clássico', swatch: '#E8C547' },
  { id: 'cover', label: 'Capa', swatch: '#536149' },
  { id: 'sage', label: 'Botânico', swatch: '#B8D98C' },
  { id: 'terracotta', label: 'Papel', swatch: '#E04F33' },
  { id: 'paper', label: 'Lavanda', swatch: '#B4AFF8' },
];

export function getWrappedCoverSwatch(featuredBook?: Book | null): string {
  return deriveCoverAccentHex(featuredBook?.dominantCoverColor ?? featuredBook?.coverColor, false);
}

export function resolveSummaryPosterPalette(
  themeId: WrappedThemeId,
  featuredBook?: Book | null,
): WrappedPosterPalette {
  if (themeId === 'terracotta') {
    return {
      isDark: false,
      background: '#F4EFE6',
      surface: '#FCF9F3',
      text: '#1B1816',
      muted: '#665D56',
      accent: '#E04F33',
      secondaryAccent: '#3C5482',
      border: 'rgba(27, 24, 22, 0.14)',
      stripe: '#1E1B18',
      ribbon: 'rgba(27, 24, 22, 0.36)',
      starburstOuter: '#3C5482',
      starburstMid: '#E04F33',
      starburstInner: '#F2C94C',
    };
  }
  if (themeId === 'sage') {
    return {
      isDark: true,
      background: '#152019',
      surface: '#203026',
      text: '#F5F4EC',
      muted: '#B4C4B6',
      accent: '#C9E58B',
      secondaryAccent: '#E67E4C',
      border: 'rgba(245, 244, 236, 0.16)',
      stripe: '#E9EFE4',
      ribbon: 'rgba(233, 239, 228, 0.42)',
      starburstOuter: '#355E43',
      starburstMid: '#E67E4C',
      starburstInner: '#E7E978',
    };
  }
  if (themeId === 'paper') {
    return {
      isDark: true,
      background: '#19181C',
      surface: '#25232A',
      text: '#F7F4F0',
      muted: '#B8B4C2',
      accent: '#B4AFF8',
      secondaryAccent: '#F2A359',
      border: 'rgba(247, 244, 240, 0.16)',
      stripe: '#F2EFEA',
      ribbon: 'rgba(242, 239, 234, 0.42)',
      starburstOuter: '#5D4EB5',
      starburstMid: '#F28241',
      starburstInner: '#DFDCFF',
    };
  }
  if (themeId === 'cover') {
    const coverAccent = deriveCoverAccentHex(
      featuredBook?.dominantCoverColor ?? featuredBook?.coverColor,
      true,
    );
    const coverDeep = deriveCoverAccentHex(
      featuredBook?.dominantCoverColor ?? featuredBook?.coverColor,
      false,
    );
    return {
      isDark: true,
      background: '#181615',
      surface: '#262220',
      text: '#F8F4EC',
      muted: '#C3BAB0',
      accent: coverAccent,
      secondaryAccent: '#F0B94D',
      border: 'rgba(248, 244, 236, 0.16)',
      stripe: '#F3EEE5',
      ribbon: 'rgba(243, 238, 229, 0.42)',
      starburstOuter: coverDeep,
      starburstMid: '#EB7D3B',
      starburstInner: '#F4DF6B',
    };
  }
  return {
    isDark: true,
    background: '#141414',
    surface: '#222120',
    text: '#F7F5EE',
    muted: '#B8B5AC',
    accent: '#E9F266',
    secondaryAccent: '#F07228',
    border: 'rgba(247, 245, 238, 0.16)',
    stripe: '#F5F2EB',
    ribbon: 'rgba(245, 242, 235, 0.42)',
    starburstOuter: '#6D22C7',
    starburstMid: '#F57C20',
    starburstInner: '#EEF24E',
  };
}

export function resolveSlideChromeTheme(
  slide: WrappedSlideId,
  themeId: WrappedThemeId,
  featuredBook?: Book | null,
): { isDark: boolean; background: string; text: string; muted: string; accent: string; border: string; surface: string } {
  if (slide === 'summary') {
    const p = resolveSummaryPosterPalette(themeId, featuredBook);
    return {
      isDark: p.isDark,
      background: p.background,
      text: p.text,
      muted: p.muted,
      accent: p.accent,
      border: p.border,
      surface: p.surface,
    };
  }
  if (slide === 'time-evolution' || slide === 'memories-genres') {
    return {
      isDark: false,
      background: '#F4F0E8',
      text: '#1C1917',
      muted: '#665E56',
      accent: '#E04F33',
      border: 'rgba(28, 25, 23, 0.18)',
      surface: '#FFFFFF',
    };
  }
  if (slide === 'consistency') {
    return {
      isDark: false,
      background: '#171618',
      text: '#F7F4EE',
      muted: '#B9B5C2',
      accent: '#171618',
      border: 'rgba(23, 22, 24, 0.24)',
      surface: '#252429',
    };
  }
  return {
    isDark: true,
    background: '#171514',
    text: '#F7F4EC',
    muted: '#B7B0A7',
    accent: '#B4AFF8',
    border: 'rgba(247, 244, 236, 0.24)',
    surface: '#242120',
  };
}

const cardText = { allowFontScaling: false } as const;
const shortDateFmt = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });

function formatShortDay(dateKey?: string): string {
  if (!dateKey) return '';
  const d = new Date(`${dateKey}T12:00:00`);
  if (Number.isNaN(d.getTime())) return dateKey;
  return shortDateFmt.format(d).replace(/\.$/, '');
}

function enterUp(delay: number, capture: boolean) {
  if (capture) return undefined;
  return FadeInUp.delay(delay).duration(420).reduceMotion(ReduceMotion.System);
}

function enterFade(delay: number, capture: boolean) {
  if (capture) return undefined;
  return FadeIn.delay(delay).duration(380).reduceMotion(ReduceMotion.System);
}

function enterZoom(delay: number, capture: boolean) {
  if (capture) return undefined;
  return ZoomIn.delay(delay).duration(440).reduceMotion(ReduceMotion.System);
}

function resolveClubIdentity(wrapped: MonthlyWrappedData): {
  clubName: string;
  roleTitle: string;
  roleDescription: string;
  bannerColor: string;
  portalColor: string;
  artwork: number;
} {
  if (wrapped.peakHour !== null && (wrapped.peakHour >= 21 || wrapped.peakHour < 5)) {
    return {
      clubName: 'Clube da\nMadrugada',
      roleTitle: wrapped.persona.title,
      roleDescription: `${wrapped.persona.subtitle} · ${wrapped.activeDaysCount} dias de leitura no mês.`,
      bannerColor: '#B4AFF8',
      portalColor: '#B4AFF8',
      artwork: require('@/assets/onboarding/niko-reading.webp'),
    };
  }
  if (wrapped.peakHour !== null && wrapped.peakHour >= 5 && wrapped.peakHour < 12) {
    return {
      clubName: 'Clube do\nAmanhecer',
      roleTitle: wrapped.persona.title,
      roleDescription: `${wrapped.persona.subtitle} · abrindo o dia entre páginas.`,
      bannerColor: '#F0C969',
      portalColor: '#F3D88C',
      artwork: require('@/assets/onboarding/niko-moment.webp'),
    };
  }
  if (wrapped.longestStreak >= 5) {
    return {
      clubName: 'Clube da\nConstância',
      roleTitle: `${wrapped.longestStreak} dias seguidos`,
      roleDescription: `Você manteve o ritmo vivo em ${wrapped.activeDaysCount} de ${wrapped.daysInMonth} dias do mês.`,
      bannerColor: '#BEDB97',
      portalColor: '#C9E3A6',
      artwork: require('@/assets/onboarding/niko-rhythm.webp'),
    };
  }
  if (wrapped.completedBooks.length > 0 && wrapped.totalPages === 0) {
    return {
      clubName: 'Clube das\nCapas Fechadas',
      roleTitle: wrapped.readingStatus.title,
      roleDescription: wrapped.readingStatus.phrase,
      bannerColor: '#F0C969',
      portalColor: '#F3D88C',
      artwork: require('@/assets/onboarding/niko-reading.webp'),
    };
  }
  return {
    clubName: 'Clube do\nRefúgio',
    roleTitle: wrapped.persona.title,
    roleDescription: `${wrapped.activeDaysCount} ${wrapped.activeDaysCount === 1 ? 'dia ativo' : 'dias ativos'} no mês, lendo no seu ritmo.`,
    bannerColor: '#B4AFF8',
    portalColor: '#C7C3FA',
    artwork: require('@/assets/onboarding/niko-reading.webp'),
  };
}

function PosterBookCover({
  book,
  uri: original,
  width,
  height,
  borderRadius = 4,
}: {
  book: Book;
  uri?: string;
  width: number;
  height: number;
  borderRadius?: number;
}) {
  const uri = useAdaptiveCover(original, width >= 180 ? 'detail' : 'shelf');
  const hasScanned = Boolean(book.artwork?.faces.cover && original && original !== book.coverUrl);
  return (
    <View
      style={[
        styles.coverBox,
        {
          width,
          height,
          borderRadius,
          backgroundColor: hasScanned ? 'transparent' : book.coverColor,
        },
      ]}
    >
      {uri ? (
        <Image
          source={uri}
          cachePolicy="memory-disk"
          contentFit={hasScanned ? 'contain' : 'cover'}
          transition={0}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <Text {...cardText} numberOfLines={3} style={styles.coverFallback}>
          {book.title}
        </Text>
      )}
    </View>
  );
}

export function WrappedSlideCanvas({
  slide,
  wrapped,
  readerName,
  themeId,
  coverUris,
  capture = false,
  contentPaddingTop,
  contentPaddingBottom,
}: {
  slide: WrappedSlideId;
  wrapped: MonthlyWrappedData;
  readerName: string;
  themeId: WrappedThemeId;
  coverUris: ReadonlyMap<string, string>;
  capture?: boolean;
  contentPaddingTop?: number;
  contentPaddingBottom?: number;
}) {
  const win = useWindowDimensions();
  const canvasW = capture ? WRAPPED_CAPTURE_WIDTH : win.width;
  const canvasH = capture ? WRAPPED_CAPTURE_HEIGHT : win.height;
  const firstName = readerName.trim().split(/\s+/)[0];
  const textProps = capture ? cardText : undefined;

  if (slide === 'cover') {
    return (
      <CoverPosterSlide
        wrapped={wrapped}
        firstName={firstName}
        coverUris={coverUris}
        canvasW={canvasW}
        canvasH={canvasH}
        capture={capture}
        topPad={contentPaddingTop}
        bottomPad={contentPaddingBottom}
        textProps={textProps}
      />
    );
  }
  if (slide === 'time-evolution') {
    return (
      <TimeEvolutionPosterSlide
        wrapped={wrapped}
        canvasW={canvasW}
        canvasH={canvasH}
        capture={capture}
        topPad={contentPaddingTop}
        bottomPad={contentPaddingBottom}
        textProps={textProps}
      />
    );
  }
  if (slide === 'consistency') {
    return (
      <ClubConsistencyPosterSlide
        wrapped={wrapped}
        coverUris={coverUris}
        canvasW={canvasW}
        canvasH={canvasH}
        capture={capture}
        topPad={contentPaddingTop}
        bottomPad={contentPaddingBottom}
        textProps={textProps}
      />
    );
  }
  if (slide === 'books') {
    return (
      <BooksGalleryPosterSlide
        wrapped={wrapped}
        coverUris={coverUris}
        canvasW={canvasW}
        canvasH={canvasH}
        capture={capture}
        topPad={contentPaddingTop}
        bottomPad={contentPaddingBottom}
        textProps={textProps}
      />
    );
  }
  if (slide === 'memories-genres') {
    return (
      <MemoriesGenrePosterSlide
        wrapped={wrapped}
        canvasW={canvasW}
        canvasH={canvasH}
        capture={capture}
        topPad={contentPaddingTop}
        bottomPad={contentPaddingBottom}
        textProps={textProps}
      />
    );
  }
  return (
    <SummaryStarburstPosterSlide
      wrapped={wrapped}
      themeId={themeId}
      coverUris={coverUris}
      canvasW={canvasW}
      canvasH={canvasH}
      capture={capture}
      topPad={contentPaddingTop}
      bottomPad={contentPaddingBottom}
      textProps={textProps}
    />
  );
}

function PosterFooter({
  color,
  label,
  capture,
}: {
  color: string;
  label: string;
  capture: boolean;
}) {
  if (!capture) return null;
  return (
    <View style={styles.posterFooter}>
      <NooklyWatermark color={color} size={13} opacity={0.92} />
      <Text {...cardText} style={[styles.posterFooterTag, { color }]}>
        {label}
      </Text>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* SLIDE 1: HANDMADE EDITORIAL COVER (Book Details + Edition Stamp + Grain)   */
/* -------------------------------------------------------------------------- */
function CoverPosterSlide({
  wrapped,
  firstName,
  coverUris,
  canvasW,
  canvasH,
  capture,
  topPad,
  bottomPad,
  textProps,
}: {
  wrapped: MonthlyWrappedData;
  firstName?: string;
  coverUris: ReadonlyMap<string, string>;
  canvasW: number;
  canvasH: number;
  capture: boolean;
  topPad?: number;
  bottomPad?: number;
  textProps?: typeof cardText;
}) {
  const heroBooks = wrapped.books.slice(0, 3);
  const singleBook = wrapped.books.length === 1 ? wrapped.books[0] : null;
  const featured = wrapped.featuredBook;
  const monthNum = wrapped.monthKey.slice(5, 7);
  const accent = '#B4AFF8';

  const statLine = [
    wrapped.totalPages > 0 ? `${wrapped.totalPages.toLocaleString('pt-BR')} páginas` : null,
    wrapped.totalSeconds > 0 ? formatReadingDuration(wrapped.totalSeconds) : null,
    wrapped.completedBooks.length > 0
      ? `${wrapped.completedBooks.length} ${wrapped.completedBooks.length === 1 ? 'livro concluído' : 'livros concluídos'}`
      : null,
  ]
    .filter(Boolean)
    .join('  ·  ');

  return (
    <View style={[styles.posterRoot, capture && styles.captureRoot, { backgroundColor: '#171514' }]}>
      <WrappedSwirlBackdrop
        width={canvasW}
        height={canvasH}
        stripeColor="#F3EFE6"
        ribbonColor="rgba(243, 239, 230, 0.36)"
        grainColor="#F5F2EB"
      />
      <View
        style={[
          styles.posterBody,
          capture && styles.posterBodyCapture,
          !capture && topPad !== undefined && { paddingTop: topPad },
          !capture && bottomPad !== undefined && { paddingBottom: bottomPad },
        ]}
      >
        <View style={styles.centerBlock}>
          <Animated.View entering={enterUp(60, capture)} style={styles.centeredHeading}>
            <View style={styles.editionStamp}>
              <Text {...textProps} style={styles.editionStampText}>
                EDIÇÃO Nº {monthNum} · {wrapped.year}
              </Text>
            </View>
            <Text
              {...textProps}
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[styles.coverMonumentalMonth, capture && styles.coverMonumentalMonthCapture, { color: accent }]}
            >
              {wrapped.monthName}
            </Text>
            <Text {...textProps} style={styles.coverKicker}>
              {firstName ? `Caderno de leitura de ${firstName}` : 'Seu caderno de leitura'}
            </Text>
          </Animated.View>

          {heroBooks.length > 0 ? (
            <Animated.View entering={enterZoom(170, capture)} style={styles.coverGalleryRow}>
              {heroBooks.map((item, idx) => {
                const isCenter = heroBooks.length === 1 || (heroBooks.length === 3 && idx === 1);
                const tilt =
                  heroBooks.length === 1
                    ? '-1.5deg'
                    : heroBooks.length === 2
                      ? idx === 0
                        ? '-5deg'
                        : '5deg'
                      : idx === 0
                        ? '-7deg'
                        : idx === 1
                          ? '0deg'
                          : '7deg';
                const w = capture ? (isCenter ? 98 : 76) : isCenter ? 112 : 84;
                const h = capture ? (isCenter ? 144 : 112) : isCenter ? 164 : 124;
                return (
                  <View
                    key={item.book.id}
                    style={[
                      styles.framedCover,
                      {
                        transform: [{ rotate: tilt }, { translateY: isCenter ? -4 : 8 }],
                        marginHorizontal: heroBooks.length > 1 ? -10 : 0,
                        zIndex: isCenter ? 3 : 1,
                      },
                    ]}
                  >
                    <PosterBookCover
                      book={item.book}
                      uri={coverUris.get(item.book.id)}
                      width={w}
                      height={h}
                      borderRadius={3}
                    />
                  </View>
                );
              })}
            </Animated.View>
          ) : null}

          {/* Rich editorial detail about the book(s) present */}
          <Animated.View entering={enterUp(270, capture)} style={styles.coverBookCaptionWrap}>
            {singleBook ? (
              <>
                <Text {...textProps} numberOfLines={2} style={styles.coverBookTitle}>
                  {singleBook.book.title}
                </Text>
                <Text {...textProps} numberOfLines={1} style={styles.coverBookAuthor}>
                  {singleBook.book.author}
                  {singleBook.completionDate ? ` · ${formatShortDay(singleBook.completionDate)}` : ''}
                </Text>
                {singleBook.completionRating ? (
                  <View style={styles.coverStarsWrap}>
                    <RatingStars rating={singleBook.completionRating} color="#E9F266" />
                  </View>
                ) : null}
              </>
            ) : featured ? (
              <>
                <Text {...textProps} numberOfLines={1} style={styles.coverBookTitle}>
                  {featured.book.title}
                </Text>
                <Text {...textProps} style={styles.coverBookAuthor}>
                  {wrapped.books.length > 1
                    ? `e mais ${wrapped.books.length - 1} ${wrapped.books.length - 1 === 1 ? 'livro' : 'livros'} no mês`
                    : featured.book.author}
                </Text>
              </>
            ) : null}

            {statLine ? (
              <View style={styles.coverStatRuleRow}>
                <View style={styles.coverThinRule} />
                <Text {...textProps} style={styles.coverBottomStat}>
                  {statLine}
                </Text>
              </View>
            ) : null}
          </Animated.View>
        </View>

        <PosterFooter color="#F5F2EB" label={`WRAPPED · ${wrapped.year}`} capture={capture} />
      </View>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* SLIDE 2: DYNAMIC STATUS, MARKPOINTS & EVOLUTION (Alabaster Letterpress)    */
/* -------------------------------------------------------------------------- */
function TimeEvolutionPosterSlide({
  wrapped,
  canvasW,
  canvasH,
  capture,
  topPad,
  bottomPad,
  textProps,
}: {
  wrapped: MonthlyWrappedData;
  canvasW: number;
  canvasH: number;
  capture: boolean;
  topPad?: number;
  bottomPad?: number;
  textProps?: typeof cardText;
}) {
  const hasTimed = wrapped.totalSeconds >= 60;
  const hasPages = wrapped.totalPages > 0;

  let heroHeading = 'Tempo lido no mês';
  let heroNumber = formatReadingDuration(wrapped.totalSeconds);
  let subSentence = `${wrapped.totalPages.toLocaleString('pt-BR')} páginas em ${wrapped.sessionCount} ${wrapped.sessionCount === 1 ? 'sessão' : 'sessões'}${wrapped.pagesPerHour !== null ? ` · ${Math.round(wrapped.pagesPerHour)} pág/h` : ''}`;

  if (!hasTimed && hasPages) {
    heroHeading = 'Páginas lidas no mês';
    heroNumber = wrapped.totalPages.toLocaleString('pt-BR');
    subSentence = `Em ${wrapped.sessionCount} ${wrapped.sessionCount === 1 ? 'sessão registrada' : 'sessões registradas'}`;
  } else if (!hasTimed && !hasPages && wrapped.completedBooks.length > 0) {
    heroHeading = wrapped.completedBooks.length === 1 ? 'Livro concluído' : 'Livros concluídos';
    heroNumber = String(wrapped.completedBooks.length);
    const firstCompleted = wrapped.completedBooks[0];
    subSentence = firstCompleted?.completionDate
      ? `${firstCompleted.book.title} · ${formatShortDay(firstCompleted.completionDate)}`
      : firstCompleted?.book.title ?? wrapped.fullLabel;
  } else if (!hasTimed && !hasPages) {
    heroHeading = wrapped.activeDaysCount === 1 ? 'Dia de leitura' : 'Dias de leitura';
    heroNumber = String(wrapped.activeDaysCount);
    subSentence = `Presença registrada em ${wrapped.fullLabel}`;
  }

  const showBars = hasPages || hasTimed;
  const peakWeek = Math.max(
    1,
    ...wrapped.weeklyBuckets.map((b) => (hasPages ? b.pages : b.seconds)),
  );

  return (
    <View style={[styles.posterRoot, capture && styles.captureRoot, { backgroundColor: '#F4F0E8' }]}>
      <WrappedOpArtBackdrop
        width={canvasW}
        height={canvasH}
        waveColor="#1D1A18"
        ribbonColor="rgba(29, 26, 24, 0.5)"
        grainColor="#1C1917"
      />
      <View
        style={[
          styles.posterBody,
          capture && styles.posterBodyCapture,
          !capture && topPad !== undefined && { paddingTop: topPad },
          !capture && bottomPad !== undefined && { paddingBottom: bottomPad },
        ]}
      >
        <View style={styles.monumentalStage}>
          <Animated.View entering={enterUp(40, capture)} style={styles.centeredHeading}>
            <View style={styles.statusStampDark}>
              <Text {...textProps} style={styles.statusStampDarkText}>
                {wrapped.readingStatus.badge}
              </Text>
            </View>
            <Text {...textProps} style={styles.lightPosterLabel}>
              {heroHeading}
            </Text>
            <Text
              {...textProps}
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[styles.monumentalNumber, capture && styles.monumentalNumberCapture]}
            >
              {heroNumber}
            </Text>
            <Text {...textProps} numberOfLines={2} style={styles.lightPosterSub}>
              {subSentence}
            </Text>
          </Animated.View>

          {/* Personalized Editorial Status + Phrase */}
          <Animated.View entering={enterUp(150, capture)} style={styles.statusPhraseBlock}>
            <View style={styles.evolutionRule} />
            <Text {...textProps} style={[styles.statusHeadline, capture && styles.statusHeadlineCapture]}>
              {wrapped.readingStatus.title}
            </Text>
            <Text {...textProps} style={styles.statusPhraseText}>
              {wrapped.readingStatus.phrase}
            </Text>
          </Animated.View>

          {/* Weekly rhythm bars when session volume exists */}
          {showBars ? (
            <Animated.View entering={enterUp(240, capture)} style={styles.posterBarsWrap}>
              {wrapped.weeklyBuckets.map((bucket) => {
                const raw = hasPages ? bucket.pages : bucket.seconds;
                const barH = Math.max(5, Math.round((raw / peakWeek) * (capture ? 48 : 58)));
                return (
                  <View key={bucket.label} style={styles.posterBarCol}>
                    <Text {...textProps} style={styles.posterBarTopVal}>
                      {raw > 0 ? (hasPages ? bucket.pages : `${Math.round(bucket.seconds / 60)}m`) : ''}
                    </Text>
                    <View style={[styles.posterBarTrack, { height: capture ? 52 : 62 }]}>
                      <View
                        style={[
                          styles.posterBarFill,
                          {
                            height: barH,
                            backgroundColor: raw > 0 ? '#1C1917' : 'rgba(28, 25, 23, 0.14)',
                          },
                        ]}
                      />
                    </View>
                    <Text {...textProps} style={styles.posterBarAxis}>
                      {bucket.label}
                    </Text>
                  </View>
                );
              })}
            </Animated.View>
          ) : null}

          {/* Markpoint editorial stamps */}
          {wrapped.markpoints.length > 0 ? (
            <Animated.View entering={enterFade(310, capture)} style={styles.markpointsRow}>
              {wrapped.markpoints.map((mp) => (
                <View key={mp.id} style={styles.markpointStamp}>
                  <Text {...textProps} style={styles.markpointLabel}>
                    {mp.label}
                  </Text>
                  <Text {...textProps} style={styles.markpointValue}>
                    {mp.value}
                  </Text>
                </View>
              ))}
            </Animated.View>
          ) : null}

          {wrapped.hasPreviousData ? (
            <Animated.Text {...textProps} entering={enterFade(360, capture)} style={styles.evolutionSubCaption}>
              {wrapped.evolutionHeadline}
            </Animated.Text>
          ) : null}
        </View>

        <PosterFooter color="#1C1917" label={`NOOKLY · ${wrapped.monthName.toUpperCase()}`} capture={capture} />
      </View>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* SLIDE 3: READING CLUB & CONSISTENCY (Arches + Companion Book Detail)       */
/* -------------------------------------------------------------------------- */
function ClubConsistencyPosterSlide({
  wrapped,
  coverUris,
  canvasW,
  canvasH,
  capture,
  topPad,
  bottomPad,
  textProps,
}: {
  wrapped: MonthlyWrappedData;
  coverUris: ReadonlyMap<string, string>;
  canvasW: number;
  canvasH: number;
  capture: boolean;
  topPad?: number;
  bottomPad?: number;
  textProps?: typeof cardText;
}) {
  const club = resolveClubIdentity(wrapped);
  const archW = capture ? WRAPPED_CAPTURE_WIDTH : canvasW;
  const archH = capture ? 196 : Math.min(232, Math.round(canvasH * 0.275));
  const companion = wrapped.featuredBook;

  return (
    <View style={[styles.posterRoot, capture && styles.captureRoot, { backgroundColor: '#171618' }]}>
      <WrappedPaperGrain width={canvasW} height={canvasH} color="#F7F4EE" seed={13} />

      <View
        style={[
          styles.clubBanner,
          {
            backgroundColor: club.bannerColor,
            paddingTop: capture ? 30 : Math.max(topPad ?? 68, 68),
          },
        ]}
      >
        <Animated.Text
          {...textProps}
          entering={enterUp(40, capture)}
          style={[styles.clubBannerTitle, capture && styles.clubBannerTitleCapture]}
        >
          {club.clubName}
        </Animated.Text>
      </View>

      <Animated.View entering={enterZoom(120, capture)} style={[styles.archStage, { height: archH }]}>
        <WrappedArchPortalGraphic
          width={archW}
          height={archH}
          stripeColor="#F4F0E8"
          portalFill={club.portalColor}
          portalBorder="#171618"
        />
        <View style={[styles.archArtworkWrap, { bottom: Math.round(archH * 0.08) }]}>
          <Image
            source={club.artwork}
            contentFit="contain"
            transition={0}
            style={{
              width: Math.round(archH * 0.6),
              height: Math.round(archH * 0.6),
            }}
          />
        </View>
      </Animated.View>

      <View
        style={[
          styles.clubBottom,
          !capture && bottomPad !== undefined && { paddingBottom: bottomPad },
        ]}
      >
        <Animated.View entering={enterUp(200, capture)} style={styles.centeredHeading}>
          <Text {...textProps} style={styles.clubKicker}>
            Seu estilo em {wrapped.monthName.toLowerCase()}
          </Text>
          <Text {...textProps} style={[styles.clubRoleTitle, capture && styles.clubRoleTitleCapture]}>
            {club.roleTitle}
          </Text>
          <Text {...textProps} numberOfLines={2} style={styles.clubDescription}>
            {club.roleDescription}
          </Text>
        </Animated.View>

        <Animated.View entering={enterFade(270, capture)} style={styles.dotMatrixWrap}>
          {wrapped.calendarDays.map((day) => (
            <View
              key={day.date}
              style={[
                styles.matrixDot,
                {
                  backgroundColor: day.hasCompletion
                    ? '#E9F266'
                    : day.hasActivity
                      ? club.bannerColor
                      : 'rgba(247, 244, 238, 0.14)',
                },
              ]}
            />
          ))}
        </Animated.View>

        {/* Companion book detail present on Slide 3 */}
        {companion ? (
          <Animated.View entering={enterUp(330, capture)} style={styles.companionStrip}>
            <View style={styles.companionCoverFrame}>
              <PosterBookCover
                book={companion.book}
                uri={coverUris.get(companion.book.id)}
                width={26}
                height={38}
                borderRadius={2}
              />
            </View>
            <View style={styles.flexOne}>
              <Text {...textProps} numberOfLines={1} style={styles.companionTitle}>
                {companion.book.title}
              </Text>
              <Text {...textProps} numberOfLines={1} style={styles.companionMeta}>
                {companion.completedInMonth && companion.completionDate
                  ? `Concluído em ${formatShortDay(companion.completionDate)}`
                  : wrapped.bestDay
                    ? `Melhor dia: ${wrapped.bestDay.dayNumber} de ${wrapped.shortMonth}`
                    : companion.book.author}
              </Text>
            </View>
          </Animated.View>
        ) : wrapped.bestDay ? (
          <Animated.Text {...textProps} entering={enterFade(330, capture)} style={styles.bestDayCaption}>
            Melhor dia: {wrapped.bestDay.dayNumber} de {wrapped.shortMonth} ·{' '}
            {wrapped.bestDay.pages > 0
              ? `${wrapped.bestDay.pages} páginas`
              : formatReadingDuration(wrapped.bestDay.seconds)}
          </Animated.Text>
        ) : null}

        <PosterFooter color="#F5F2EB" label="NOOKLY · WRAPPED" capture={capture} />
      </View>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* SLIDE 4: BOOKS GALLERY / SINGLE-BOOK EDITORIAL FEATURE                     */
/* -------------------------------------------------------------------------- */
function BooksGalleryPosterSlide({
  wrapped,
  coverUris,
  canvasW,
  canvasH,
  capture,
  topPad,
  bottomPad,
  textProps,
}: {
  wrapped: MonthlyWrappedData;
  coverUris: ReadonlyMap<string, string>;
  canvasW: number;
  canvasH: number;
  capture: boolean;
  topPad?: number;
  bottomPad?: number;
  textProps?: typeof cardText;
}) {
  const single = wrapped.books.length === 1 ? wrapped.books[0] : null;
  const gallery = wrapped.books.slice(0, 6);
  const completedCount = wrapped.completedBooks.length;
  const heroStat =
    completedCount > 0
      ? `${completedCount} ${completedCount === 1 ? 'concluído' : 'concluídos'}`
      : `${wrapped.books.length} ${wrapped.books.length === 1 ? 'livro' : 'livros'}`;
  const twoCol = gallery.length <= 4;
  const tileW = capture ? (twoCol ? 116 : 94) : twoCol ? 132 : 100;
  const tileH = Math.round(tileW * 1.38);

  return (
    <View style={[styles.posterRoot, capture && styles.captureRoot, { backgroundColor: '#171514' }]}>
      <WrappedEdgeBarsBackdrop
        width={canvasW}
        height={canvasH}
        primaryBar="#B4AFF8"
        secondaryBar="#F3EFE6"
        ribbonColor="rgba(243, 239, 230, 0.36)"
        grainColor="#F5F2EB"
      />
      <View
        style={[
          styles.posterBody,
          capture && styles.posterBodyCapture,
          !capture && topPad !== undefined && { paddingTop: topPad },
          !capture && bottomPad !== undefined && { paddingBottom: bottomPad },
        ]}
      >
        {single ? (
          /* Dedicated handmade single-book editorial feature spread */
          <View style={styles.singleBookStage}>
            <Animated.View entering={enterUp(40, capture)} style={styles.centeredHeading}>
              <View style={styles.editionStamp}>
                <Text {...textProps} style={styles.editionStampText}>
                  {single.completedInMonth ? 'OBRA CONCLUÍDA' : 'LEITURA DO MÊS'}
                </Text>
              </View>
            </Animated.View>

            <Animated.View entering={enterZoom(130, capture)} style={styles.singleBookFrameWrap}>
              <View style={[styles.framedCover, { transform: [{ rotate: '-1.5deg' }] }]}>
                <PosterBookCover
                  book={single.book}
                  uri={coverUris.get(single.book.id)}
                  width={capture ? 120 : 136}
                  height={capture ? 176 : 198}
                  borderRadius={3}
                />
              </View>
            </Animated.View>

            <Animated.View entering={enterUp(220, capture)} style={styles.singleBookCopy}>
              <Text {...textProps} numberOfLines={2} style={[styles.singleBookTitle, capture && styles.singleBookTitleCapture]}>
                {single.book.title}
              </Text>
              <Text {...textProps} numberOfLines={1} style={styles.singleBookAuthor}>
                {single.book.author}
                {single.completionDate ? ` · ${formatShortDay(single.completionDate)}` : ''}
              </Text>
              {single.completionRating ? (
                <View style={styles.coverStarsWrap}>
                  <RatingStars rating={single.completionRating} color="#E9F266" />
                </View>
              ) : null}
              {single.completionNotes ? (
                <Text {...textProps} numberOfLines={3} style={styles.singleBookNote}>
                  “{single.completionNotes}”
                </Text>
              ) : single.pagesInMonth > 0 ? (
                <Text {...textProps} style={styles.singleBookStat}>
                  +{single.pagesInMonth.toLocaleString('pt-BR')} páginas lidas em {wrapped.monthName.toLowerCase()}
                </Text>
              ) : null}
            </Animated.View>
          </View>
        ) : (
          <View style={styles.galleryStage}>
            <Animated.View entering={enterUp(40, capture)} style={styles.galleryHeader}>
              <Text {...textProps} style={styles.coverKicker}>
                Livros que marcaram {wrapped.monthName.toLowerCase()}
              </Text>
              <Text
                {...textProps}
                adjustsFontSizeToFit
                numberOfLines={1}
                style={[styles.galleryHeroStat, capture && styles.galleryHeroStatCapture]}
              >
                {heroStat}
              </Text>
            </Animated.View>

            <Animated.View entering={enterUp(150, capture)} style={styles.polaroidGrid}>
              {gallery.map((item) => (
                <View key={item.book.id} style={[styles.polaroidCard, { width: tileW }]}>
                  <PosterBookCover
                    book={item.book}
                    uri={coverUris.get(item.book.id)}
                    width={tileW - 4}
                    height={tileH}
                    borderRadius={2}
                  />
                  <View style={styles.polaroidLabelStrip}>
                    <Text {...textProps} numberOfLines={1} style={styles.polaroidTitle}>
                      {item.book.title}
                    </Text>
                    <Text {...textProps} numberOfLines={1} style={styles.polaroidMeta}>
                      {item.completedInMonth
                        ? item.completionRating
                          ? `${'★'.repeat(item.completionRating)} Concluído`
                          : 'Concluído'
                        : item.pagesInMonth > 0
                          ? `+${item.pagesInMonth} págs`
                          : `${item.progressPercent}%`}
                    </Text>
                  </View>
                </View>
              ))}
            </Animated.View>

            {wrapped.annualGoal ? (
              <Animated.Text {...textProps} entering={enterFade(280, capture)} style={styles.goalFooterLine}>
                Meta de {wrapped.annualGoal.year}: {wrapped.annualGoal.completedInYear} de {wrapped.annualGoal.target} livros
              </Animated.Text>
            ) : null}
          </View>
        )}

        <PosterFooter color="#F5F2EB" label={`NOOKLY · ${wrapped.year}`} capture={capture} />
      </View>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* SLIDE 5: MEMORIES & GENRES POSTER                                          */
/* -------------------------------------------------------------------------- */
function MemoriesGenrePosterSlide({
  wrapped,
  canvasW,
  canvasH,
  capture,
  topPad,
  bottomPad,
  textProps,
}: {
  wrapped: MonthlyWrappedData;
  canvasW: number;
  canvasH: number;
  capture: boolean;
  topPad?: number;
  bottomPad?: number;
  textProps?: typeof cardText;
}) {
  const memory = wrapped.featuredMemory;
  const notePalette = memory ? getReadingNotePalette(memory.color) : undefined;

  return (
    <View style={[styles.posterRoot, capture && styles.captureRoot, { backgroundColor: '#F4F0E8' }]}>
      <WrappedSwirlBackdrop
        width={canvasW}
        height={canvasH}
        stripeColor="#1D1A18"
        ribbonColor="rgba(29, 26, 24, 0.34)"
        grainColor="#1C1917"
      />
      <View
        style={[
          styles.posterBody,
          capture && styles.posterBodyCapture,
          !capture && topPad !== undefined && { paddingTop: topPad },
          !capture && bottomPad !== undefined && { paddingBottom: bottomPad },
        ]}
      >
        <View style={styles.memoriesStage}>
          <Animated.View entering={enterUp(40, capture)} style={styles.leftHeading}>
            <Text {...textProps} style={styles.lightPosterLabelLeft}>
              Marcas de {wrapped.monthName.toLowerCase()}
            </Text>
          </Animated.View>

          {memory ? (
            <Animated.View
              entering={enterUp(130, capture)}
              style={[
                styles.quoteSlab,
                { backgroundColor: notePalette?.surface ?? '#EBE2D2' },
              ]}
            >
              <Text {...textProps} style={styles.quoteMark}>
                “
              </Text>
              <Text
                {...textProps}
                numberOfLines={5}
                style={[styles.quoteBody, capture && styles.quoteBodyCapture, { color: notePalette?.text ?? '#1C1917' }]}
              >
                {memory.text}
              </Text>
              <View style={styles.quoteMetaRow}>
                <Text
                  {...textProps}
                  numberOfLines={1}
                  style={[styles.quoteSource, { color: notePalette?.muted ?? '#665E56' }]}
                >
                  {memory.bookTitle}
                  {memory.page !== undefined ? ` · p. ${memory.page}` : ''}
                </Text>
                {memory.stickerIds.length > 0 ? (
                  <StickerRow ids={memory.stickerIds} size={capture ? 42 : 48} gap={6} scrapbook />
                ) : null}
              </View>
            </Animated.View>
          ) : null}

          {wrapped.topGenre ? (
            <Animated.View entering={enterUp(230, capture)} style={styles.genreSplitRow}>
              <View style={styles.flexOne}>
                <Text {...textProps} style={styles.lightPosterLabelLeft}>
                  Gênero destaque
                </Text>
                <Text
                  {...textProps}
                  adjustsFontSizeToFit
                  numberOfLines={1}
                  style={[styles.genreMonumental, capture && styles.genreMonumentalCapture]}
                >
                  {wrapped.topGenre.label}
                </Text>
                <Text {...textProps} style={styles.lightPosterSubLeft}>
                  {wrapped.topGenre.bookCount}{' '}
                  {wrapped.topGenre.bookCount === 1 ? 'livro neste gênero' : 'livros neste gênero'}
                  {wrapped.memoriesCount > 0
                    ? ` · ${wrapped.memoriesCount} ${wrapped.memoriesCount === 1 ? 'memória' : 'memórias'}`
                    : ''}
                </Text>
              </View>
              {STICKER_ASSETS[wrapped.topGenre.stickerId] ? (
                <Image
                  source={STICKER_ASSETS[wrapped.topGenre.stickerId]}
                  style={{ width: capture ? 64 : 74, height: capture ? 64 : 74 }}
                  contentFit="contain"
                  transition={0}
                />
              ) : null}
            </Animated.View>
          ) : null}
        </View>

        <PosterFooter color="#1C1917" label={`NOOKLY · ${wrapped.year}`} capture={capture} />
      </View>
    </View>
  );
}

/* -------------------------------------------------------------------------- */
/* SLIDE 6: FINAL SUMMARY POSTER (Beloved Starburst + Handmade Grain Polish)  */
/* -------------------------------------------------------------------------- */
function SummaryStarburstPosterSlide({
  wrapped,
  themeId,
  coverUris,
  canvasW,
  canvasH,
  capture,
  topPad,
  bottomPad,
  textProps,
}: {
  wrapped: MonthlyWrappedData;
  themeId: WrappedThemeId;
  coverUris: ReadonlyMap<string, string>;
  canvasW: number;
  canvasH: number;
  capture: boolean;
  topPad?: number;
  bottomPad?: number;
  textProps?: typeof cardText;
}) {
  const palette = resolveSummaryPosterPalette(themeId, wrapped.featuredBook?.book);
  const burstSize = capture ? 222 : 246;
  const centerCoverW = capture ? 102 : 114;
  const centerCoverH = capture ? 150 : 166;

  const topBooks = wrapped.books.slice(0, 5);
  const highlights: string[] = [];
  if (wrapped.activeDaysCount > 0) {
    highlights.push(`${wrapped.activeDaysCount} de ${wrapped.daysInMonth} dias`);
  }
  if (wrapped.longestStreak > 1) {
    highlights.push(`${wrapped.longestStreak} dias seguidos`);
  }
  if (wrapped.hasPreviousData && wrapped.pagesDeltaPercent !== null) {
    highlights.push(
      `${wrapped.pagesDeltaPercent >= 0 ? '+' : ''}${wrapped.pagesDeltaPercent}% vs ${wrapped.previousMonthName.slice(0, 3).toLowerCase()}`,
    );
  }
  if (wrapped.pagesPerHour !== null) {
    highlights.push(`${Math.round(wrapped.pagesPerHour)} pág/h`);
  }
  highlights.push(wrapped.readingStatus.title);
  if (wrapped.completedBooks.length > 0 && highlights.length < 5) {
    highlights.push(
      `${wrapped.completedBooks.length} ${wrapped.completedBooks.length === 1 ? 'concluído' : 'concluídos'}`,
    );
  }
  const topHighlights = highlights.slice(0, 5);

  const bottomLeftLabel =
    wrapped.totalSeconds >= 60
      ? 'Tempo lido'
      : wrapped.totalPages > 0
        ? 'Páginas lidas'
        : 'Concluídos';
  const bottomLeftVal =
    wrapped.totalSeconds >= 60
      ? formatReadingDuration(wrapped.totalSeconds)
      : wrapped.totalPages > 0
        ? wrapped.totalPages.toLocaleString('pt-BR')
        : String(wrapped.completedBooks.length);

  const bottomRightLabel = wrapped.topGenre
    ? 'Gênero destaque'
    : wrapped.totalSeconds >= 60 && wrapped.totalPages > 0
      ? 'Páginas lidas'
      : 'Status do mês';
  const bottomRightVal = wrapped.topGenre
    ? wrapped.topGenre.label
    : wrapped.totalSeconds >= 60 && wrapped.totalPages > 0
      ? wrapped.totalPages.toLocaleString('pt-BR')
      : wrapped.readingStatus.title;

  return (
    <View style={[styles.posterRoot, capture && styles.captureRoot, { backgroundColor: palette.background }]}>
      <WrappedPaperGrain
        width={canvasW}
        height={canvasH}
        color={palette.isDark ? '#F7F5EE' : '#1B1816'}
        seed={42}
      />

      <View
        style={[
          styles.summaryPosterBody,
          capture && styles.summaryPosterBodyCapture,
          !capture && topPad !== undefined && { paddingTop: topPad },
          !capture && bottomPad !== undefined && { paddingBottom: bottomPad },
        ]}
      >
        {capture ? (
          <Text {...textProps} style={[styles.summaryEditionTag, { color: palette.muted }]}>
            EDIÇÃO DE {wrapped.monthName.toUpperCase()} · {wrapped.year}
          </Text>
        ) : null}

        <Animated.View entering={enterZoom(50, capture)} style={styles.starburstCenterpiece}>
          <WrappedStarburstFrame
            size={burstSize}
            outerColor={palette.starburstOuter}
            midColor={palette.starburstMid}
            innerColor={palette.starburstInner}
          />
          <View style={styles.starburstCoverOverlay}>
            {wrapped.featuredBook ? (
              <View style={styles.starburstCoverFrame}>
                <PosterBookCover
                  book={wrapped.featuredBook.book}
                  uri={coverUris.get(wrapped.featuredBook.book.id)}
                  width={centerCoverW}
                  height={centerCoverH}
                  borderRadius={4}
                />
              </View>
            ) : (
              <Image
                source={require('@/assets/onboarding/niko-reading.webp')}
                style={{ width: centerCoverW, height: centerCoverW }}
                contentFit="contain"
                transition={0}
              />
            )}
          </View>
        </Animated.View>

        <Animated.View entering={enterUp(150, capture)} style={styles.summaryColumns}>
          <View style={styles.summaryCol}>
            <Text {...textProps} style={[styles.summaryColHead, { color: palette.accent }]}>
              Livros do mês
            </Text>
            {topBooks.length > 0 ? (
              topBooks.map((item, idx) => (
                <View key={item.book.id} style={styles.rankRow}>
                  <Text {...textProps} style={[styles.rankNum, { color: palette.accent }]}>
                    {idx + 1}
                  </Text>
                  <Text
                    {...textProps}
                    numberOfLines={1}
                    style={[styles.rankText, capture && styles.rankTextCapture, { color: palette.text }]}
                  >
                    {item.book.title}
                  </Text>
                </View>
              ))
            ) : (
              <Text {...textProps} style={[styles.rankText, { color: palette.muted }]}>
                {wrapped.fullLabel}
              </Text>
            )}
          </View>

          <View style={styles.summaryCol}>
            <Text {...textProps} style={[styles.summaryColHead, { color: palette.accent }]}>
              Destaques
            </Text>
            {topHighlights.map((line, idx) => (
              <View key={`${idx}-${line}`} style={styles.rankRow}>
                <Text {...textProps} style={[styles.rankNum, { color: palette.accent }]}>
                  {idx + 1}
                </Text>
                <Text
                  {...textProps}
                  numberOfLines={1}
                  style={[styles.rankText, capture && styles.rankTextCapture, { color: palette.text }]}
                >
                  {line}
                </Text>
              </View>
            ))}
          </View>
        </Animated.View>

        <Animated.View entering={enterUp(240, capture)} style={styles.summaryBottomRow}>
          <View style={styles.summaryCol}>
            <Text {...textProps} style={[styles.summaryColHead, { color: palette.accent }]}>
              {bottomLeftLabel}
            </Text>
            <Text
              {...textProps}
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[styles.summaryBigStat, capture && styles.summaryBigStatCapture, { color: palette.accent }]}
            >
              {bottomLeftVal}
            </Text>
          </View>

          <View style={styles.summaryCol}>
            <Text {...textProps} style={[styles.summaryColHead, { color: palette.accent }]}>
              {bottomRightLabel}
            </Text>
            <Text
              {...textProps}
              adjustsFontSizeToFit
              numberOfLines={1}
              style={[styles.summaryBigStat, capture && styles.summaryBigStatCapture, { color: palette.accent }]}
            >
              {bottomRightVal}
            </Text>
          </View>
        </Animated.View>

        {wrapped.featuredBook?.completionRating ? (
          <Animated.View entering={enterFade(300, capture)} style={styles.summaryStarsRow}>
            <RatingStars rating={wrapped.featuredBook.completionRating} color={palette.accent} />
          </Animated.View>
        ) : null}

        <PosterFooter
          color={palette.text}
          label={`NOOKLY · ${wrapped.monthName.toUpperCase()} ${wrapped.year}`}
          capture={capture}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  flexOne: { flex: 1 },
  posterRoot: {
    flex: 1,
    overflow: 'hidden',
  },
  captureRoot: {
    width: WRAPPED_CAPTURE_WIDTH,
    height: WRAPPED_CAPTURE_HEIGHT,
  },
  posterBody: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 20,
    justifyContent: 'space-between',
  },
  posterBodyCapture: {
    paddingHorizontal: 24,
    paddingTop: 40,
    paddingBottom: 22,
  },
  posterFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 12,
  },
  posterFooterTag: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1.4,
  },
  coverBox: {
    overflow: 'hidden',
    justifyContent: 'center',
    padding: 2,
  },
  coverFallback: {
    fontFamily: typography.editorial,
    fontSize: 9,
    color: '#2B221D',
    textAlign: 'center',
  },

  /* Slide 1: Handmade Editorial Cover */
  centerBlock: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 22,
  },
  centeredHeading: {
    alignItems: 'center',
    gap: 6,
  },
  editionStamp: {
    paddingHorizontal: 12,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(245, 242, 235, 0.28)',
    marginBottom: 4,
  },
  editionStampText: {
    color: '#D5CFC5',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.6,
  },
  coverKicker: {
    color: '#D5CFC5',
    fontSize: 14,
    fontWeight: '500',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  coverMonumentalMonth: {
    fontFamily: typography.editorial,
    fontSize: 56,
    lineHeight: 62,
    textAlign: 'center',
  },
  coverMonumentalMonthCapture: {
    fontSize: 50,
    lineHeight: 56,
  },
  coverGalleryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  framedCover: {
    backgroundColor: '#F7F4EC',
    padding: 3.5,
    borderRadius: 5,
    boxShadow: '0px 10px 22px rgba(0, 0, 0, 0.45)',
  },
  coverBookCaptionWrap: {
    alignItems: 'center',
    gap: 4,
    maxWidth: 280,
  },
  coverBookTitle: {
    color: '#F7F4EC',
    fontFamily: typography.editorial,
    fontSize: 20,
    lineHeight: 25,
    textAlign: 'center',
  },
  coverBookAuthor: {
    color: '#B8B0A6',
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  coverStarsWrap: {
    paddingTop: 3,
  },
  coverStatRuleRow: {
    alignItems: 'center',
    gap: 8,
    paddingTop: 8,
  },
  coverThinRule: {
    width: 34,
    height: 1,
    backgroundColor: 'rgba(245, 242, 235, 0.28)',
  },
  coverBottomStat: {
    color: '#F5F2EB',
    fontSize: 13.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },

  /* Slide 2: Status, Markpoints & Evolution */
  monumentalStage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 18,
  },
  statusStampDark: {
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#1C1917',
    marginBottom: 4,
  },
  statusStampDarkText: {
    color: '#1C1917',
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  lightPosterLabel: {
    color: '#1C1917',
    fontSize: 15.5,
    fontWeight: '700',
    textAlign: 'center',
  },
  monumentalNumber: {
    color: '#E04F33',
    fontFamily: typography.editorial,
    fontSize: 72,
    lineHeight: 80,
    letterSpacing: -1.5,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  monumentalNumberCapture: {
    fontSize: 62,
    lineHeight: 70,
  },
  lightPosterSub: {
    color: '#4F4740',
    fontSize: 13.5,
    lineHeight: 19,
    fontWeight: '600',
    textAlign: 'center',
    maxWidth: 290,
  },
  statusPhraseBlock: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    maxWidth: 310,
  },
  evolutionRule: {
    width: 38,
    height: 2,
    backgroundColor: '#E04F33',
    borderRadius: 1,
    marginBottom: 2,
  },
  statusHeadline: {
    color: '#1C1917',
    fontFamily: typography.editorial,
    fontSize: 27,
    lineHeight: 33,
    textAlign: 'center',
  },
  statusHeadlineCapture: {
    fontSize: 24,
    lineHeight: 29,
  },
  statusPhraseText: {
    color: '#3A3430',
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  posterBarsWrap: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
    paddingHorizontal: 6,
  },
  posterBarCol: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
  },
  posterBarTopVal: {
    color: '#E04F33',
    fontSize: 11,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    minHeight: 14,
  },
  posterBarTrack: {
    width: '100%',
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  posterBarFill: {
    width: '72%',
    maxWidth: 32,
    borderRadius: 4,
  },
  posterBarAxis: {
    color: '#665E56',
    fontSize: 10.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  markpointsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 8,
    paddingTop: 2,
  },
  markpointStamp: {
    borderWidth: 1,
    borderColor: 'rgba(28, 25, 23, 0.28)',
    borderRadius: 10,
    borderCurve: 'continuous',
    paddingHorizontal: 11,
    paddingVertical: 6,
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.42)',
  },
  markpointLabel: {
    color: '#6E645C',
    fontSize: 9.5,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  markpointValue: {
    color: '#1C1917',
    fontSize: 12.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  evolutionSubCaption: {
    color: '#E04F33',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },

  /* Slide 3: Reading Club + Companion Book */
  clubBanner: {
    paddingHorizontal: 24,
    paddingBottom: 14,
    alignItems: 'center',
  },
  clubBannerTitle: {
    color: '#171618',
    fontFamily: typography.editorial,
    fontSize: 33,
    lineHeight: 37,
    textAlign: 'center',
  },
  clubBannerTitleCapture: {
    fontSize: 29,
    lineHeight: 33,
  },
  archStage: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  archArtworkWrap: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  clubBottom: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 14,
    paddingBottom: 20,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  clubKicker: {
    color: '#B8B4C2',
    fontSize: 12.5,
    fontWeight: '600',
    textAlign: 'center',
  },
  clubRoleTitle: {
    color: '#F7F4EE',
    fontFamily: typography.editorial,
    fontSize: 30,
    lineHeight: 35,
    textAlign: 'center',
  },
  clubRoleTitleCapture: {
    fontSize: 26,
    lineHeight: 31,
  },
  clubDescription: {
    color: '#D5D0DC',
    fontSize: 13.5,
    lineHeight: 19,
    textAlign: 'center',
    maxWidth: 290,
  },
  dotMatrixWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 5.5,
    maxWidth: 254,
  },
  matrixDot: {
    width: 10.5,
    height: 10.5,
    borderRadius: 5.25,
  },
  companionStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(247, 244, 238, 0.16)',
    backgroundColor: 'rgba(255, 255, 255, 0.05)',
    maxWidth: 290,
    width: '100%',
  },
  companionCoverFrame: {
    backgroundColor: '#F7F4EC',
    padding: 1.5,
    borderRadius: 3,
  },
  companionTitle: {
    color: '#F7F4EE',
    fontSize: 13,
    fontWeight: '700',
  },
  companionMeta: {
    color: '#E9F266',
    fontSize: 11.5,
    fontWeight: '600',
  },
  bestDayCaption: {
    color: '#E9F266',
    fontSize: 13,
    fontWeight: '700',
    textAlign: 'center',
  },

  /* Slide 4: Books Gallery / Single Book Spread */
  singleBookStage: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 20,
  },
  singleBookFrameWrap: {
    paddingVertical: 4,
  },
  singleBookCopy: {
    alignItems: 'center',
    gap: 6,
    maxWidth: 290,
  },
  singleBookTitle: {
    color: '#F7F4EC',
    fontFamily: typography.editorial,
    fontSize: 28,
    lineHeight: 34,
    textAlign: 'center',
  },
  singleBookTitleCapture: {
    fontSize: 24,
    lineHeight: 30,
  },
  singleBookAuthor: {
    color: '#B8B0A6',
    fontSize: 14,
    lineHeight: 19,
    textAlign: 'center',
  },
  singleBookNote: {
    color: '#E7E1D7',
    fontFamily: typography.editorial,
    fontSize: 17,
    lineHeight: 24,
    textAlign: 'center',
    paddingTop: 8,
  },
  singleBookStat: {
    color: '#B4AFF8',
    fontSize: 13.5,
    fontWeight: '600',
    paddingTop: 4,
  },
  galleryStage: {
    flex: 1,
    justifyContent: 'center',
    gap: 20,
  },
  galleryHeader: {
    alignItems: 'center',
    gap: 4,
  },
  galleryHeroStat: {
    color: '#B4AFF8',
    fontFamily: typography.editorial,
    fontSize: 48,
    lineHeight: 54,
    textAlign: 'center',
  },
  galleryHeroStatCapture: {
    fontSize: 42,
    lineHeight: 48,
  },
  polaroidGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 10,
  },
  polaroidCard: {
    backgroundColor: '#F7F4EC',
    padding: 2,
    borderRadius: 4,
    overflow: 'hidden',
    boxShadow: '0px 6px 14px rgba(0, 0, 0, 0.35)',
  },
  polaroidLabelStrip: {
    paddingHorizontal: 5,
    paddingVertical: 5,
    gap: 1,
  },
  polaroidTitle: {
    color: '#171514',
    fontSize: 10.5,
    fontWeight: '700',
  },
  polaroidMeta: {
    color: '#635A52',
    fontSize: 9.5,
    fontWeight: '600',
  },
  goalFooterLine: {
    color: '#D7D1C8',
    fontSize: 13.5,
    fontWeight: '600',
    textAlign: 'center',
  },

  /* Slide 5: Memories & Genres */
  memoriesStage: {
    flex: 1,
    justifyContent: 'center',
    gap: 22,
  },
  leftHeading: {
    alignItems: 'flex-start',
  },
  lightPosterLabelLeft: {
    color: '#E04F33',
    fontSize: 14,
    fontWeight: '700',
  },
  lightPosterSubLeft: {
    color: '#574F48',
    fontSize: 13.5,
    lineHeight: 19,
  },
  quoteSlab: {
    borderRadius: 18,
    borderCurve: 'continuous',
    paddingHorizontal: 20,
    paddingVertical: 20,
    gap: 8,
    boxShadow: '0px 10px 24px rgba(28, 25, 23, 0.1)',
  },
  quoteMark: {
    fontFamily: typography.editorial,
    fontSize: 46,
    lineHeight: 38,
    color: '#E04F33',
  },
  quoteBody: {
    fontFamily: typography.editorial,
    fontSize: 23,
    lineHeight: 31,
  },
  quoteBodyCapture: {
    fontSize: 20,
    lineHeight: 27,
  },
  quoteMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 6,
  },
  quoteSource: {
    flex: 1,
    fontSize: 12.5,
    fontWeight: '600',
  },
  genreSplitRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  genreMonumental: {
    color: '#1C1917',
    fontFamily: typography.editorial,
    fontSize: 38,
    lineHeight: 44,
  },
  genreMonumentalCapture: {
    fontSize: 33,
    lineHeight: 39,
  },

  /* Slide 6: Iconic Starburst Summary */
  summaryPosterBody: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 20,
    paddingBottom: 20,
    justifyContent: 'space-between',
  },
  summaryPosterBodyCapture: {
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 22,
  },
  summaryEditionTag: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 1.6,
    textAlign: 'center',
  },
  starburstCenterpiece: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  starburstCoverOverlay: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  starburstCoverFrame: {
    boxShadow: '0px 12px 24px rgba(0, 0, 0, 0.45)',
  },
  summaryColumns: {
    flexDirection: 'row',
    gap: 18,
    paddingTop: 6,
  },
  summaryCol: {
    flex: 1,
    gap: 5,
    minWidth: 0,
  },
  summaryColHead: {
    fontSize: 12.5,
    fontWeight: '700',
    marginBottom: 2,
  },
  rankRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 7,
  },
  rankNum: {
    fontSize: 13.5,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    width: 12,
  },
  rankText: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 19,
  },
  rankTextCapture: {
    fontSize: 13,
    lineHeight: 18,
  },
  summaryBottomRow: {
    flexDirection: 'row',
    gap: 18,
    paddingTop: 8,
  },
  summaryBigStat: {
    fontFamily: typography.editorial,
    fontSize: 27,
    lineHeight: 33,
    fontVariant: ['tabular-nums'],
  },
  summaryBigStatCapture: {
    fontSize: 24,
    lineHeight: 29,
  },
  summaryStarsRow: {
    alignItems: 'center',
    paddingTop: 2,
  },
});
