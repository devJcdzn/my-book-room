import { resolveCatalogCover } from '@/src/services/cover-quality';
import { WIDGET_SIZES, type WidgetSize } from '@/src/utils/home-widgets';
import { Image } from 'expo-image';
import { forwardRef, useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { BookshelfPlank } from '@/src/components/bookshelf-plank';
import { LibraryWallpaper } from '@/src/components/library-wallpaper';
import { ShelfProp } from '@/src/components/books/shelf-props';
import { NooklyWatermark } from '@/src/components/nookly-watermark';
import {
  SHELF_PROP_DIMENSIONS,
  resolveActiveLibraryPalette,
  type LibraryLightingMode,
  type LibraryPaletteAdaptMode,
  type LibraryWallpaperEffect,
  shelfPropHang,
  type ShelfPropId,
} from '@/src/library-palette';
import { resolveBookTexture } from '@/src/services/book-textures';
import {
  layoutRealLibraryShareShelves,
  layoutShareShelves,
  selectLibraryShareBooks,
  type LibraryShareDisplayMode,
  type LibraryShareFilter,
  type LibraryShareFormat,
  type ShareBookSlot,
} from '@/src/services/share-library';
import { computeReadingStats } from '@/src/services/share-room';
import { supabase } from '@/src/services/supabase';
import { useLibraryStore, type ShelfBooks, type ShelfEdits } from '@/src/store/library-store';
import { radii, typography } from '@/src/theme';
import type { SceneAmbience } from '@/src/types/ambience';
import type { Book } from '@/src/types/book';

export const SHARE_CARD_WIDTH = 320;
export const SHARE_CARD_RADIUS = 28;
export const SHARE_CARD_HEIGHT: Record<LibraryShareFormat, number> = {
  story: Math.round((SHARE_CARD_WIDTH * 16) / 9),
  feed: Math.round((SHARE_CARD_WIDTH * 5) / 4),
};

const FILTER_SUBTITLE: Record<LibraryShareFilter, string> = {
  all: 'Estante completa',
  reading: 'Lendo agora',
  completed: 'Livros concluídos',
  'want-to-read': 'Lista de desejos',
};

const cardText = { allowFontScaling: false } as const;

type Props = {
  books: readonly Book[];
  favoriteBookIds: readonly string[];
  activeBookId?: string;
  readerName: string;
  libraryName?: string;
  subtitle?: string;
  layout?: ShelfBooks;
  placements?: ShelfEdits['placements'];
  format: LibraryShareFormat;
  filter: LibraryShareFilter;
  displayMode: LibraryShareDisplayMode;
  showStats: boolean;
  backgroundId: string;
  shelfStyleId: string;
  wallpaperId: LibraryWallpaperEffect['id'];
  lightingMode: LibraryLightingMode;
  adaptMode: LibraryPaletteAdaptMode;
  globalAmbience: SceneAmbience;
  lightsOn: boolean;
  fairyLightsActive: boolean;
  shelfProps: readonly ShelfPropId[];
  onReadyChange?: (ready: boolean) => void;
  widgetSize?: WidgetSize;
};

export const LibraryShareCard = forwardRef<View, Props>(function LibraryShareCard(
  {
    books,
    favoriteBookIds,
    activeBookId,
    readerName,
    libraryName,
    subtitle,
    layout,
    placements,
    format,
    filter,
    displayMode,
    showStats,
    backgroundId,
    shelfStyleId,
    wallpaperId,
    lightingMode,
    adaptMode,
    globalAmbience,
    lightsOn,
    fairyLightsActive,
    shelfProps,
    onReadyChange,
    widgetSize,
  },
  ref,
) {
  const widget = widgetSize ? WIDGET_SIZES[widgetSize] : undefined;
  const cardHeight = widget?.height ?? SHARE_CARD_HEIGHT[format];
  const { tokens: palette, isDarkSurface, sceneAmbience } = resolveActiveLibraryPalette(
    backgroundId,
    globalAmbience,
    { adaptMode, lightingMode },
  );

  const readingShelves = useLibraryStore((state) => layout?.readingShelves ?? state.readingShelves);
  const completedShelves = useLibraryStore((state) => layout?.completedShelves ?? state.completedShelves);
  const wantToReadShelves = useLibraryStore((state) => layout?.wantToReadShelves ?? state.wantToReadShelves);
  const propPlacements = useLibraryStore((state) => placements ?? state.libraryPropPlacements);

  const selectedBooks = useMemo(
    () => selectLibraryShareBooks(books, filter, favoriteBookIds, activeBookId, format === 'story' ? 30 : 22),
    [books, filter, favoriteBookIds, activeBookId, format],
  );

  const { rows } = useMemo(() => {
    if (filter === 'all' && displayMode === 'mixed') {
      return layoutRealLibraryShareShelves({
        books,
        readingShelves,
        completedShelves,
        wantToReadShelves,
        shelfProps,
        propPlacements,
        format,
        rowWidth: (widget?.width ?? SHARE_CARD_WIDTH) - 54,
        rowLimit: widget?.rows,
      });
    }
    return layoutShareShelves({
      books: selectedBooks,
      shelfProps,
      format,
      displayMode,
      rowWidth: 266,
    });
  }, [
    filter,
    displayMode,
    books,
    readingShelves,
    completedShelves,
    wantToReadShelves,
    shelfProps,
    propPlacements,
    format,
    selectedBooks,
    widget,
  ]);

  const stats = useMemo(
    () => computeReadingStats([...books], readerName, activeBookId),
    [books, readerName, activeBookId],
  );

  const visibleSlots = useMemo(() => rows.flatMap((r) => r.items), [rows]);
  const scope = useLibraryStore.persist.getOptions().name?.split('user:')[1] ?? 'guest';

  const [resolvedTextures, setResolvedTextures] = useState<{
    key: string;
    urls: Map<string, string>;
  }>();
  const [imageStates, setImageStates] = useState<ReadonlyMap<string, 'ready' | 'failed'>>(() => new Map());

  const slotSignature = useMemo(
    () =>
      visibleSlots
        .map((s) => {
          const photo = s.face === 'spine' ? s.book.artwork?.faces.spine : s.book.artwork?.faces.cover;
          return `${s.book.id}:${s.face}:${photo?.version ?? ''}:${s.book.coverUrl ?? ''}`;
        })
        .join('|'),
    [visibleSlots],
  );

  useEffect(() => {
    let live = true;
    void Promise.all(
      visibleSlots.map(async (slot) => {
        const photo = slot.face === 'spine' ? slot.book.artwork?.faces.spine : slot.book.artwork?.faces.cover;
        const scan = photo && (await resolveBookTexture(supabase, scope, photo).catch(() => undefined) ?? photo.localUri);
        const uri = scan ?? (slot.face === 'cover' ? await resolveCatalogCover(slot.book.coverUrl, 'shelf', () => !live) : undefined);
        return [`${slot.book.id}:${slot.face}`, uri] as const;
      }),
    ).then((entries) => {
      if (!live) return;
      const urls = new Map<string, string>();
      for (const [k, uri] of entries) {
        if (uri) urls.set(k, uri);
      }
      setResolvedTextures({ key: slotSignature, urls });
    });
    return () => { live = false; };
  }, [slotSignature, visibleSlots, scope]);

  const slotUrls = useMemo(() => {
    if (resolvedTextures?.key !== slotSignature) return new Map<string, string>();
    return resolvedTextures.urls;
  }, [resolvedTextures, slotSignature]);

  const texturesResolved = resolvedTextures?.key === slotSignature;
  const allImagesSettled = texturesResolved && visibleSlots.every((slot) => {
    const uri = slotUrls.get(`${slot.book.id}:${slot.face}`);
    return !uri || imageStates.has(uri);
  });

  useEffect(() => {
    onReadyChange?.(allImagesSettled);
  }, [allImagesSettled, onReadyChange]);

  const markImage = (uri: string, failed = false) => {
    setImageStates((prev) => {
      if (prev.get(uri) === (failed ? 'failed' : 'ready')) return prev;
      return new Map(prev).set(uri, failed ? 'failed' : 'ready');
    });
  };

  const dividerColor = isDarkSurface ? 'rgba(255, 248, 238, 0.22)' : 'rgba(50, 37, 31, 0.16)';
  const statsCardBg = isDarkSurface ? 'rgba(18, 15, 13, 0.56)' : 'rgba(255, 251, 245, 0.74)';
  const cardOutline = isDarkSurface ? 'rgba(255, 248, 238, 0.14)' : 'rgba(50, 37, 31, 0.10)';

  const shelfCount = rows.length;
  const widestRow = Math.max(1, ...rows.map(row => (row.ordered ?? row.items.map(slot => ({ kind: 'book' as const, slot })))
    .reduce((width, entry) => width + (entry.kind === 'book' ? entry.slot.width : SHELF_PROP_DIMENSIONS[entry.propId].width * 0.65) + 5, 0)));
  const maxHangingHeight = Math.max(0, ...rows.flatMap(row => row.props.map(id => shelfPropHang(id, 0.65))));
  const widgetScale = widget ? Math.max(0.6, Math.min(2, (widget.width - 44) / widestRow,
    ((widget.height - 48 - Math.max(0, shelfCount - 1) * 4) / Math.max(1, shelfCount) - 10) / (72 + maxHangingHeight))) : 1;
  const baseItemScale = shelfCount <= 1
    ? (format === 'story' ? 1.32 : 1.24)
    : shelfCount === 2
      ? (format === 'story' ? 1.22 : 1.12)
      : shelfCount === 3
        ? (format === 'story' ? 1.04 : 0.96)
        : 0.9;
  const basePropSize = widget ? 'share' : shelfCount <= 2 ? 'preview' : 'share';
  const basePropScale = basePropSize === 'preview' ? 0.72 : 0.65;
  const shelfGap = widget ? 4 : shelfCount <= 2
    ? (format === 'story' ? 16 : 10)
    : shelfCount === 3
      ? (format === 'story' ? 10 : 6)
      : 5;
  const headerReserve = format === 'story' ? 76 : 62;
  const footerReserve = format === 'story'
    ? (showStats ? 116 : 54)
    : (showStats ? 106 : 48);
  const stageBudget = Math.max(120, cardHeight - headerReserve - footerReserve - 12);
  const plankHeight = (shelfCount <= 2 ? 22 : 16) + (fairyLightsActive ? 8 : 0);
  const totalHang = rows.reduce(
    (sum, row) => sum + Math.max(0, ...row.props.map((id) => shelfPropHang(id, basePropScale))),
    0,
  );
  const fixedOverhead = shelfCount * plankHeight + Math.max(0, shelfCount - 1) * shelfGap + totalHang;
  const maxVerticalScale = (stageBudget - fixedOverhead) / (Math.max(1, shelfCount) * 72);
  const itemScale = widget
    ? widgetScale
    : Math.min(baseItemScale, Math.max(0.68, maxVerticalScale));
  const cardPropFit = widget ? widgetScale : Math.min(1, itemScale / baseItemScale);
  const propSize = basePropSize;
  const propScale = basePropScale * cardPropFit;

  return (
    <View
      ref={ref}
      collapsable={false}
      style={[
        styles.captureShell,
        {
          width: widget?.width ?? SHARE_CARD_WIDTH,
          height: cardHeight,
        },
      ]}
    >
      <View
        style={[
          styles.card,
          {
            backgroundColor: palette.background,
            borderColor: cardOutline,
            ...(widget ? { borderWidth: 0, borderRadius: 0, paddingHorizontal: 12 } : {}),
          },
        ]}
      >
        <LibraryWallpaper
          effectId={wallpaperId}
          isDarkSurface={isDarkSurface}
          ambience={sceneAmbience}
          lightsOn={lightsOn}
          fairyLights={fairyLightsActive}
          animated={false}
        />

        {/* Top Editorial Header */}
        {!widget && <View style={[styles.topHeader, format === 'story' ? styles.topHeaderStory : styles.topHeaderFeed]}>
          <Text {...cardText} numberOfLines={1} style={[styles.eyebrow, { color: palette.mutedText }]}>
            {(subtitle ?? FILTER_SUBTITLE[filter]).toUpperCase()}
          </Text>
          <Text {...cardText} numberOfLines={1} style={[styles.title, { color: palette.text }]}>
            {libraryName?.trim() ? libraryName.trim() : `Biblioteca de ${stats.readerName}`}
          </Text>
        </View>}

        {/* Multi-shelf Bookcase Stage */}
        <View style={[styles.shelvesStage, { gap: shelfGap }]}>
          {rows.map((row) => {
            const hangingHeight = Math.max(0, ...row.props.map(id => shelfPropHang(id, propScale)));
            return (
            <View key={`share-row-${row.index}`} style={[styles.shelfRow, { marginBottom: hangingHeight }]}>
              <View
                style={[
                  styles.booksCluster,
                  { minHeight: Math.round(72 * itemScale), paddingBottom: hangingHeight },
                  displayMode === 'covers' && styles.booksClusterCovers,
                ]}
              >
                {row.ordered ? (
                  row.ordered.map((entry) => {
                    if (entry.kind === 'prop') {
                      return (
                        <View key={`row-${row.index}-${entry.key}`} style={[styles.propWrapper, { top: shelfPropHang(entry.propId, propScale) }]}>
                          <ShelfProp propId={entry.propId} displayScale={cardPropFit} size={propSize} lightsOn={lightsOn} animated={false} />
                        </View>
                      );
                    }
                    const { slot } = entry;
                    const uri = slotUrls.get(`${slot.book.id}:${slot.face}`);
                    const failed = uri ? imageStates.get(uri) === 'failed' : true;
                    return (
                      <ShareBookItem
                        key={`${slot.book.id}-${slot.face}`}
                        slot={slot}
                        itemScale={itemScale}
                        uri={!failed ? uri : undefined}
                        rawUri={uri}
                        onSettled={markImage}
                      />
                    );
                  })
                ) : (
                  <>
                    {row.items.map((slot) => {
                      const uri = slotUrls.get(`${slot.book.id}:${slot.face}`);
                      const failed = uri ? imageStates.get(uri) === 'failed' : true;
                      return (
                        <ShareBookItem
                          key={`${slot.book.id}-${slot.face}`}
                          slot={slot}
                          itemScale={itemScale}
                          uri={!failed ? uri : undefined}
                          rawUri={uri}
                          onSettled={markImage}
                        />
                      );
                    })}
                    {row.props.map((propId, idx) => (
                      <View key={`row-${row.index}-prop-${propId}-${idx}`} style={[styles.propWrapper, { top: shelfPropHang(propId, propScale) }]}>
                        <ShelfProp propId={propId} displayScale={cardPropFit} size={propSize} lightsOn={lightsOn} animated={false} />
                      </View>
                    ))}
                  </>
                )}
              </View>
              <View style={[styles.plankOverlap, { marginTop: -4 - hangingHeight }]}>
                <BookshelfPlank
                  ambience={sceneAmbience}
                  backgroundId={backgroundId}
                  shelfStyleId={shelfStyleId}
                  lightingMode={lightingMode}
                  adaptMode={adaptMode}
                  showFairyLights={fairyLightsActive}
                  lightsOn={lightsOn}
                  animated={false}
                  size={widget ? 'mini' : shelfCount <= 2 ? 'regular' : 'compact'}
                />
              </View>
            </View>
            );
          })}
        </View>

        {/* Bottom Stats Strip (Slow Read + Nookly Editorial Style) */}
        {!widget && <View style={[styles.footerWrap, format === 'story' ? styles.footerStory : styles.footerFeed]}>
          {showStats ? (
            <View style={[styles.statsPanel, { backgroundColor: statsCardBg, borderColor: palette.border }]}>
              <View style={styles.statCell}>
                <Text {...cardText} style={[styles.statNumber, { color: palette.text }]}>
                  {stats.totalBooks.toLocaleString('pt-BR')}
                </Text>
                <Text {...cardText} style={[styles.statLabel, { color: palette.mutedText }]}>
                  {stats.totalBooks === 1 ? 'LIVRO' : 'LIVROS'}
                </Text>
              </View>
              <View style={[styles.statDivider, { backgroundColor: dividerColor }]} />
              <View style={styles.statCell}>
                <Text {...cardText} style={[styles.statNumber, { color: palette.text }]}>
                  {stats.completedCount.toLocaleString('pt-BR')}
                </Text>
                <Text {...cardText} style={[styles.statLabel, { color: palette.mutedText }]}>
                  {stats.completedCount === 1 ? 'LIDO' : 'LIDOS'}
                </Text>
              </View>
              <View style={[styles.statDivider, { backgroundColor: dividerColor }]} />
              <View style={styles.statCell}>
                <Text {...cardText} style={[styles.statNumber, { color: palette.text }]}>
                  {stats.totalPagesRead.toLocaleString('pt-BR')}
                </Text>
                <Text {...cardText} style={[styles.statLabel, { color: palette.mutedText }]}>
                  PÁGINAS
                </Text>
              </View>
            </View>
          ) : null}

          <NooklyWatermark color={palette.text} size={15} opacity={0.86} />
        </View>}
      </View>
    </View>
  );
});

function ShareBookItem({
  slot,
  itemScale = 1,
  uri,
  rawUri,
  onSettled,
}: {
  slot: ShareBookSlot;
  itemScale?: number;
  uri?: string;
  rawUri?: string;
  onSettled: (uri: string, failed?: boolean) => void;
}) {
  const isSpine = slot.face === 'spine';
  const radius = isSpine ? 2 : 4;
  const scaledHeight = Math.round(slot.height * itemScale);
  const scaledDefaultWidth = Math.round(slot.width * itemScale);
  const [loadedSize, setLoadedSize] = useState<{ uri: string; aspect: number }>();
  const aspect = loadedSize && loadedSize.uri === uri ? loadedSize.aspect : undefined;
  const resolvedWidth = isSpine && aspect
    ? Math.min(Math.round(24 * itemScale), Math.max(Math.round(12 * itemScale), Math.round(scaledHeight * aspect)))
    : scaledDefaultWidth;

  return (
    <View
      style={[
        styles.bookFrame,
        {
          width: resolvedWidth,
          height: scaledHeight,
          borderRadius: radius,
          backgroundColor: isSpine && uri ? 'transparent' : (slot.book.dominantCoverColor ?? slot.book.coverColor),
          transform: slot.lean ? [{ rotate: `${slot.lean}deg` }] : undefined,
        },
        slot.lean ? styles.leaningOffset : undefined,
      ]}
    >
      {uri && rawUri ? (
        <Image
          source={uri}
          contentFit={isSpine ? 'fill' : 'cover'}
          onLoad={({ source }) => {
            if (isSpine && source.width > 0 && source.height > 0) {
              setLoadedSize({ uri, aspect: source.width / source.height });
            }
          }}
          onDisplay={() => onSettled(rawUri, false)}
          onError={() => onSettled(rawUri, true)}
          style={StyleSheet.absoluteFill}
        />
      ) : (
        <View style={styles.fallbackBookInner}>
          {!isSpine ? (
            <View style={styles.fallbackCoverTag}>
              <Text {...cardText} numberOfLines={3} style={styles.fallbackCoverTitle}>
                {slot.book.title}
              </Text>
            </View>
          ) : (
            <View style={styles.spineStripe} />
          )}
        </View>
      )}
      {!(isSpine && uri) ? (
        <View pointerEvents="none" style={[styles.bookSheen, { borderRadius: radius }]} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  captureShell: {
    backgroundColor: 'transparent',
  },
  card: {
    flex: 1,
    borderRadius: SHARE_CARD_RADIUS,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
  },
  topHeader: {
    alignItems: 'center',
    gap: 2,
    zIndex: 2,
  },
  topHeaderStory: {
    paddingTop: 28,
    paddingBottom: 6,
  },
  topHeaderFeed: {
    paddingTop: 14,
    paddingBottom: 4,
  },
  eyebrow: {
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 1.5,
  },
  title: {
    fontFamily: typography.editorial,
    fontSize: 21,
    lineHeight: 26,
    textAlign: 'center',
  },
  shelvesStage: {
    flex: 1,
    justifyContent: 'center',
    zIndex: 2,
  },
  shelfRow: {
    width: '100%',
  },
  shelfCaption: {
    fontSize: 9.5,
    fontWeight: '600',
    letterSpacing: 0.4,
    paddingHorizontal: 10,
    marginBottom: 4,
    opacity: 0.78,
  },
  booksCluster: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
    zIndex: 2,
  },
  booksClusterCovers: {
    gap: 8,
  },
  plankOverlap: {
    marginTop: -4,
    zIndex: 1,
  },
  propWrapper: {
    marginLeft: 2,
    alignSelf: 'flex-end',
  },
  bookFrame: {
    overflow: 'hidden',
    borderCurve: 'continuous',
    boxShadow: '1px 2px 3px rgba(24, 15, 10, 0.25)',
  },
  leaningOffset: {
    marginLeft: 3,
  },
  fallbackBookInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 3,
  },
  fallbackCoverTag: {
    backgroundColor: 'rgba(250, 245, 238, 0.92)',
    borderRadius: 2,
    paddingHorizontal: 3,
    paddingVertical: 4,
    width: '100%',
  },
  fallbackCoverTitle: {
    color: '#32251F',
    fontFamily: typography.editorial,
    fontSize: 6.5,
    lineHeight: 8,
    textAlign: 'center',
  },
  spineStripe: {
    width: 2,
    height: '62%',
    borderRadius: 1,
    backgroundColor: 'rgba(255, 250, 240, 0.42)',
  },
  bookSheen: {
    ...StyleSheet.absoluteFill,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  footerWrap: {
    alignItems: 'center',
    gap: 8,
    zIndex: 2,
  },
  footerStory: {
    paddingBottom: 24,
  },
  footerFeed: {
    paddingBottom: 14,
  },
  statsPanel: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    gap: 1,
  },
  statNumber: {
    fontFamily: typography.editorial,
    fontSize: 18,
    lineHeight: 22,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    fontSize: 8.5,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 22,
  },
});
