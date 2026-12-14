import { resolveCatalogCover } from '@/src/services/cover-quality';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { forwardRef, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { RatingStars } from '@/src/components/book-rating';
import { LibraryWallpaper } from '@/src/components/library-wallpaper';
import { NooklyWatermark } from '@/src/components/nookly-watermark';
import { StickerRow } from '@/src/components/sticker-picker';
import { resolveBookTexture } from '@/src/services/book-textures';
import {
  computeBookJournalSummary,
  formatJournalDurationCompact,
  resolveJournalSharePalette,
  selectJournalShareTimeline,
  type BookJournalAccentId,
  type BookJournalPaperTexture,
  type BookJournalShareFormat,
  type BookJournalShareTone,
  type BookJournalSortOrder,
} from '@/src/services/share-book-journal';
import { supabase } from '@/src/services/supabase';
import { useLibraryStore } from '@/src/store/library-store';
import { getReadingNotePalette, radii, typography } from '@/src/theme';
import type { Book, ReadingSession } from '@/src/types/book';

export const JOURNAL_SHARE_WIDTH = 320;
export const JOURNAL_SHARE_RADIUS = 28;
export const JOURNAL_SHARE_HEIGHT: Record<BookJournalShareFormat, number> = {
  story: Math.round((JOURNAL_SHARE_WIDTH * 16) / 9),
  feed: Math.round((JOURNAL_SHARE_WIDTH * 5) / 4),
};

const cardText = { allowFontScaling: false } as const;
const weekdayFmt = new Intl.DateTimeFormat('pt-BR', { weekday: 'short' });
const monthFmt = new Intl.DateTimeFormat('pt-BR', { month: 'long' });

function parseEntryDate(dayKey: string) {
  const date = new Date(`${dayKey}T12:00:00`);
  if (Number.isNaN(date.getTime())) return { dayNum: '', weekday: '', month: '' };
  return {
    dayNum: String(date.getDate()),
    weekday: weekdayFmt.format(date).replace(/\.$/, ''),
    month: monthFmt.format(date),
  };
}

type Props = {
  book: Book;
  sessions: readonly ReadingSession[];
  readerName: string;
  format?: BookJournalShareFormat;
  tone: BookJournalShareTone;
  accentId: BookJournalAccentId;
  paperTexture: BookJournalPaperTexture;
  sortOrder: BookJournalSortOrder;
  includeSessions: boolean;
  showStickers: boolean;
  showStats: boolean;
  selectedIds?: readonly string[];
  onReadyChange?: (ready: boolean) => void;
};

export const BookJournalShareCard = forwardRef<View, Props>(function BookJournalShareCard(
  {
    book,
    sessions,
    readerName,
    format = 'story',
    tone,
    accentId,
    paperTexture,
    sortOrder,
    includeSessions,
    showStickers,
    showStats,
    selectedIds,
    onReadyChange,
  },
  ref,
) {
  const cardHeight = JOURNAL_SHARE_HEIGHT[format];
  const palette = useMemo(
    () => resolveJournalSharePalette(tone, accentId, book.dominantCoverColor ?? book.coverColor),
    [tone, accentId, book.dominantCoverColor, book.coverColor],
  );
  const scope = useLibraryStore.persist.getOptions().name?.split('user:')[1] ?? 'guest';

  const summary = useMemo(
    () => computeBookJournalSummary(book, sessions),
    [book, sessions],
  );
  const timeline = useMemo(
    () =>
      selectJournalShareTimeline(book, sessions, format, {
        includeSessions,
        showStats,
        sortOrder,
        selectedIds,
      }),
    [book, sessions, format, includeSessions, showStats, sortOrder, selectedIds],
  );

  // Resolve real cover texture so PNG capture always includes the book cover
  const coverPhoto = book.artwork?.faces.cover;
  const coverKey = `${book.id}:${coverPhoto?.version ?? ''}:${book.coverUrl ?? ''}`;
  const [resolvedCover, setResolvedCover] = useState<{ key: string; uri?: string }>();
  const [coverSettledUri, setCoverSettledUri] = useState<string>();

  useEffect(() => {
    let live = true;
    if (!coverPhoto) {
      void resolveCatalogCover(book.coverUrl, 'detail', () => !live).then(uri => {
        if (live) setResolvedCover({ key: coverKey, uri });
      });
      return () => { live = false; };
    }
    void resolveBookTexture(supabase, scope, coverPhoto)
      .then((uri) => {
        if (live) setResolvedCover({ key: coverKey, uri: uri ?? coverPhoto.localUri ?? book.coverUrl });
      })
      .catch(() => {
        if (live) setResolvedCover({ key: coverKey, uri: coverPhoto.localUri ?? book.coverUrl });
      });
    return () => { live = false; };
  }, [coverKey, coverPhoto, book.coverUrl, scope]);

  const coverResolved = resolvedCover?.key === coverKey;
  const coverUri = coverResolved ? resolvedCover.uri : undefined;
  const isReady = coverResolved && (!coverUri || coverSettledUri === coverUri);

  useEffect(() => {
    onReadyChange?.(isReady);
  }, [isReady, onReadyChange]);

  const firstName = readerName.trim().split(/\s+/)[0];
  const isFeed = format === 'feed';

  const statsItems = useMemo(() => {
    const col1 =
      summary.totalMemories > 0
        ? { value: String(summary.totalMemories), label: summary.totalMemories === 1 ? 'Memória' : 'Memórias' }
        : { value: String(summary.totalSessions), label: summary.totalSessions === 1 ? 'Sessão' : 'Sessões' };
    const col2 =
      summary.totalDurationSeconds >= 60
        ? { value: formatJournalDurationCompact(summary.totalDurationSeconds), label: 'Lendo' }
        : { value: String(summary.readingDaysCount), label: summary.readingDaysCount === 1 ? 'Dia' : 'Dias' };
    const col3 =
      summary.pagesRead > 0
        ? { value: String(summary.pagesRead), label: 'Páginas' }
        : { value: `${summary.progressPercent}%`, label: 'Progresso' };
    return [col1, col2, col3];
  }, [summary]);

  const distinctMonths = useMemo(
    () => new Set(timeline.items.map((item) => item.day.slice(0, 7))).size,
    [timeline.items],
  );

  return (
    <View
      ref={ref}
      collapsable={false}
      style={[
        styles.captureShell,
        { width: JOURNAL_SHARE_WIDTH, height: cardHeight },
      ]}
    >
      <View style={[styles.card, { backgroundColor: palette.background }]}>
        {/* Authentic bookish paper texture rendered via Skia when selected */}
        {paperTexture !== 'solid' ? (
          <LibraryWallpaper
            effectId={paperTexture}
            isDarkSurface={palette.isDark}
            ambience={palette.isDark ? 'night' : 'day'}
            lightsOn={false}
            fairyLights={false}
            compact
            animated={false}
          />
        ) : null}

        {/* Book Hero — generous top breathing room, zero cramped eyebrows */}
        <View style={[styles.hero, { borderBottomColor: palette.border }]}>
          <View
            style={[
              styles.coverFrame,
              {
                width: isFeed ? 44 : 52,
                height: isFeed ? 64 : 76,
                backgroundColor: coverUri && coverPhoto ? 'transparent' : book.coverColor,
              },
            ]}
          >
            {coverUri ? (
              <Image
                source={coverUri}
                cachePolicy="memory-disk"
                contentFit={coverPhoto ? 'contain' : 'cover'}
                transition={0}
                onLoad={() => setCoverSettledUri(coverUri)}
                onError={() => setCoverSettledUri(coverUri)}
                style={StyleSheet.absoluteFill}
              />
            ) : (
              <Text {...cardText} numberOfLines={3} style={styles.coverFallbackText}>
                {book.title}
              </Text>
            )}
          </View>

          <View style={styles.heroCopy}>
            <Text
              {...cardText}
              numberOfLines={2}
              style={[
                styles.bookTitle,
                isFeed && styles.bookTitleFeed,
                { color: palette.text },
              ]}
            >
              {book.title}
            </Text>
            <Text {...cardText} numberOfLines={1} style={[styles.bookAuthor, { color: palette.muted }]}>
              {book.author}
            </Text>
            <View style={styles.heroMetaRow}>
              {summary.rating ? (
                <RatingStars rating={summary.rating} color={palette.accent} />
              ) : summary.progressPercent > 0 && summary.progressPercent < 100 ? (
                <View style={styles.progressRow}>
                  <View style={[styles.progressTrack, { backgroundColor: palette.surfaceMuted }]}>
                    <View
                      style={[
                        styles.progressFill,
                        { width: `${summary.progressPercent}%`, backgroundColor: palette.accent },
                      ]}
                    />
                  </View>
                  <Text {...cardText} style={[styles.progressLabel, { color: palette.muted }]}>
                    {summary.progressPercent}%
                  </Text>
                </View>
              ) : (
                <Text {...cardText} style={[styles.statusCaption, { color: palette.accent }]}>
                  {summary.statusLabel}
                </Text>
              )}
            </View>
            {summary.dateRangeLabel || firstName ? (
              <Text {...cardText} numberOfLines={1} style={[styles.heroDateSpan, { color: palette.muted }]}>
                {summary.dateRangeLabel ?? `Diário de ${firstName}`}
              </Text>
            ) : null}
          </View>
        </View>

        {/* Timeline Section — starts immediately below the book hero */}
        <View style={styles.timelineSection}>
          {timeline.items.length > 0 ? (
            <View style={styles.timelineList}>
              {timeline.items.map((item, index) => {
                const prev = timeline.items[index - 1];
                const isFirst = index === 0;
                const isLast = index === timeline.items.length - 1;
                const showDay = prev?.day !== item.day;
                const showMonth = distinctMonths > 1 && prev?.day.slice(0, 7) !== item.day.slice(0, 7);
                const dt = parseEntryDate(item.day);
                const notePalette = item.kind === 'note' ? getReadingNotePalette(item.color) : undefined;
                const noteLines = timeline.items.length <= 2 ? 4 : isFeed ? 2 : 3;

                return (
                  <View key={item.id}>
                    {showMonth ? (
                      <Text {...cardText} style={[styles.monthHeader, { color: palette.muted }]}>
                        {dt.month}
                      </Text>
                    ) : null}
                    <View style={styles.timelineRow}>
                      {/* Left Date Column */}
                      <View style={styles.dayCol}>
                        {showDay ? (
                          <>
                            <Text {...cardText} style={[styles.dayNumber, { color: palette.text }]}>
                              {dt.dayNum}
                            </Text>
                            <Text {...cardText} style={[styles.weekday, { color: palette.muted }]}>
                              {dt.weekday}
                            </Text>
                          </>
                        ) : null}
                      </View>

                      {/* Center Vertical Rail & Refined Node */}
                      <View style={styles.railCol}>
                        <View
                          style={[
                            styles.railTop,
                            { backgroundColor: isFirst ? 'transparent' : palette.rail },
                          ]}
                        />
                        {item.kind === 'completion' ? (
                          <View style={[styles.nodeSolid, { backgroundColor: palette.accent }]} />
                        ) : item.kind === 'note' ? (
                          <View
                            style={[
                              styles.nodeRing,
                              {
                                borderColor: palette.accent,
                                backgroundColor: palette.background,
                              },
                            ]}
                          />
                        ) : (
                          <View style={[styles.nodeDot, { backgroundColor: palette.muted }]} />
                        )}
                        <View
                          style={[
                            styles.railBottom,
                            {
                              backgroundColor:
                                isLast && timeline.extraCount === 0 ? 'transparent' : palette.rail,
                            },
                          ]}
                        />
                      </View>

                      {/* Right Entry Content */}
                      <View style={[styles.entryCol, !isLast && styles.entryColSpaced]}>
                        {item.kind === 'note' ? (
                          <View
                            style={[
                              styles.noteCard,
                              {
                                backgroundColor: notePalette?.surface ?? palette.surface,
                              },
                            ]}
                          >
                            <View style={styles.noteHeader}>
                              <View style={styles.noteHeaderLeft}>
                                <Ionicons
                                  name={item.isFavorite ? 'star' : 'bookmark-outline'}
                                  size={10}
                                  color={notePalette?.accent ?? palette.accent}
                                  accessible={false}
                                />
                                <Text {...cardText} numberOfLines={1} style={[styles.noteLabel, { color: notePalette?.muted ?? palette.muted }]}>
                                  {item.title}
                                </Text>
                              </View>
                              {item.page !== undefined ? (
                                <Text {...cardText} style={[styles.notePage, { color: notePalette?.muted ?? palette.muted }]}>
                                  p. {item.page}
                                </Text>
                              ) : null}
                            </View>
                            <Text
                              {...cardText}
                              numberOfLines={noteLines}
                              style={[styles.noteText, { color: notePalette?.text ?? palette.text }]}
                            >
                              “{item.text}”
                            </Text>
                            {showStickers && item.stickerIds.length > 0 ? (
                              <View style={styles.noteStickers}>
                                <StickerRow ids={item.stickerIds} size={40} gap={8} scrapbook />
                              </View>
                            ) : null}
                          </View>
                        ) : item.kind === 'completion' ? (
                          <View style={styles.milestoneBlock}>
                            <Text {...cardText} style={[styles.milestoneTitle, { color: palette.text }]}>
                              Leitura concluída
                            </Text>
                            {item.rating ? <RatingStars rating={item.rating} color={palette.accent} /> : null}
                            {item.notes ? (
                              <Text {...cardText} numberOfLines={2} style={[styles.milestoneSub, { color: palette.muted }]}>
                                {item.notes}
                              </Text>
                            ) : null}
                          </View>
                        ) : (
                          <View style={styles.milestoneBlock}>
                            <Text {...cardText} numberOfLines={1} style={[styles.milestoneTitle, { color: palette.text }]}>
                              {item.title}
                            </Text>
                            <Text {...cardText} numberOfLines={1} style={[styles.milestoneSub, { color: palette.muted }]}>
                              {item.pagesRead === 1 ? '1 página lida' : `${item.pagesRead} páginas lidas`}
                              {item.durationSeconds && item.durationSeconds >= 60
                                ? ` · ${formatJournalDurationCompact(item.durationSeconds)}`
                                : ''}
                            </Text>
                          </View>
                        )}
                      </View>
                    </View>
                  </View>
                );
              })}

              {timeline.extraCount > 0 ? (
                <View style={styles.moreRow}>
                  <View style={styles.dayCol} />
                  <View style={styles.railCol}>
                    <View style={[styles.moreDot, { backgroundColor: palette.rail }]} />
                  </View>
                  <Text {...cardText} style={[styles.moreCaption, { color: palette.muted }]}>
                    + {timeline.extraCount}{' '}
                    {timeline.extraCount === 1 ? 'registro no diário' : 'registros no diário'}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : (
            <View style={[styles.emptyCard, { backgroundColor: palette.surface }]}>
              <Ionicons name="reader-outline" size={18} color={palette.accent} accessible={false} />
              <Text {...cardText} style={[styles.emptyTitle, { color: palette.text }]}>
                {summary.statusLabel === 'Concluído' ? 'Leitura registrada' : 'Diário iniciado'}
              </Text>
              <Text {...cardText} style={[styles.emptySub, { color: palette.muted }]}>
                Suas próximas memórias e sessões aparecerão nesta linha do tempo.
              </Text>
            </View>
          )}
        </View>

        {/* Bottom Block: Optional Metrics Strip + Unified Watermark */}
        <View style={styles.bottomBlock}>
          {showStats ? (
            <View style={[styles.statsStrip, { backgroundColor: palette.surface }]}>
              {statsItems.map((item, idx) => (
                <View key={item.label} style={styles.statGroup}>
                  {idx > 0 ? <View style={[styles.statDivider, { backgroundColor: palette.border }]} /> : null}
                  <View style={styles.statCell}>
                    <Text {...cardText} style={[styles.statValue, { color: palette.text }]}>
                      {item.value}
                    </Text>
                    <Text {...cardText} style={[styles.statLabel, { color: palette.muted }]}>
                      {item.label}
                    </Text>
                  </View>
                </View>
              ))}
            </View>
          ) : null}

          <NooklyWatermark color={palette.text} size={13} opacity={0.84} />
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  captureShell: {
    backgroundColor: 'transparent',
  },
  card: {
    flex: 1,
    borderRadius: JOURNAL_SHARE_RADIUS,
    borderCurve: 'continuous',
    overflow: 'hidden',
    paddingHorizontal: 22,
    paddingTop: 28,
    paddingBottom: 18,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingBottom: 18,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  coverFrame: {
    borderRadius: 6,
    borderCurve: 'continuous',
    overflow: 'hidden',
    justifyContent: 'center',
    padding: 3,
    boxShadow: '0px 4px 10px rgba(24, 16, 10, 0.16)',
  },
  coverFallbackText: {
    fontFamily: typography.editorial,
    fontSize: 8.5,
    color: '#2B221D',
    textAlign: 'center',
  },
  heroCopy: {
    flex: 1,
    gap: 2.5,
  },
  bookTitle: {
    fontFamily: typography.editorial,
    fontSize: 18.5,
    lineHeight: 23,
  },
  bookTitleFeed: {
    fontSize: 16,
    lineHeight: 20,
  },
  bookAuthor: {
    fontSize: 11.5,
    lineHeight: 15,
  },
  heroMetaRow: {
    paddingTop: 3,
  },
  heroDateSpan: {
    fontSize: 10,
    lineHeight: 14,
    paddingTop: 2,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  progressTrack: {
    flex: 1,
    maxWidth: 96,
    height: 3.5,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radii.full,
  },
  progressLabel: {
    fontSize: 10,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  statusCaption: {
    fontSize: 10.5,
    fontWeight: '600',
  },
  timelineSection: {
    flex: 1,
    justifyContent: 'flex-start',
    paddingTop: 20,
  },
  timelineList: {
    flex: 1,
  },
  monthHeader: {
    marginLeft: 44,
    marginBottom: 6,
    fontSize: 10,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  timelineRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  dayCol: {
    width: 28,
    paddingTop: 1,
    alignItems: 'flex-start',
  },
  dayNumber: {
    fontFamily: typography.editorial,
    fontSize: 15,
    lineHeight: 17,
    fontVariant: ['tabular-nums'],
  },
  weekday: {
    fontSize: 8,
    fontWeight: '600',
    textTransform: 'uppercase',
  },
  railCol: {
    width: 16,
    alignItems: 'center',
  },
  railTop: {
    width: 1,
    height: 6,
  },
  railBottom: {
    width: 1,
    flex: 1,
  },
  nodeSolid: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  nodeRing: {
    width: 7.5,
    height: 7.5,
    borderRadius: 3.75,
    borderWidth: 1.6,
  },
  nodeDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    marginVertical: 1.5,
  },
  entryCol: {
    flex: 1,
    paddingLeft: 9,
  },
  entryColSpaced: {
    paddingBottom: 14,
  },
  noteCard: {
    borderRadius: 13,
    borderCurve: 'continuous',
    paddingHorizontal: 12,
    paddingVertical: 11,
    gap: 6,
  },
  noteHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  noteHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  noteLabel: {
    fontSize: 9.5,
    fontWeight: '600',
    flexShrink: 1,
  },
  notePage: {
    fontSize: 9.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  noteText: {
    fontFamily: typography.editorial,
    fontSize: 12.5,
    lineHeight: 16.5,
  },
  noteStickers: {
    paddingTop: 4,
    paddingBottom: 2,
  },
  milestoneBlock: {
    paddingTop: 1,
    gap: 2,
  },
  milestoneTitle: {
    fontSize: 11.5,
    fontWeight: '600',
    lineHeight: 15,
  },
  milestoneSub: {
    fontSize: 10.5,
    lineHeight: 14,
  },
  moreRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 2,
  },
  moreDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
  },
  moreCaption: {
    paddingLeft: 8,
    fontSize: 10,
    fontWeight: '500',
  },
  emptyCard: {
    borderRadius: 14,
    borderCurve: 'continuous',
    padding: 16,
    alignItems: 'center',
    gap: 5,
    marginTop: 12,
  },
  emptyTitle: {
    fontFamily: typography.editorial,
    fontSize: 14.5,
  },
  emptySub: {
    fontSize: 11,
    lineHeight: 15,
    textAlign: 'center',
  },
  bottomBlock: {
    paddingTop: 14,
    gap: 12,
    alignItems: 'center',
  },
  statsStrip: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    borderCurve: 'continuous',
    paddingVertical: 8,
    paddingHorizontal: 6,
  },
  statGroup: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 20,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    gap: 1,
  },
  statValue: {
    fontFamily: typography.editorial,
    fontSize: 14.5,
    lineHeight: 18,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: 8.5,
    fontWeight: '600',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
  },
});
