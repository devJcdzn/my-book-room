import { resolveSceneAmbience } from '@/src/types/ambience';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { router } from 'expo-router';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { IsometricScene, resolveAmbience } from './isometric-skia-scene';
import { RoomLoading } from './room-loading';
import { ScreenBackButton } from '../screen-header';
import { type PublicSharedRoomSnapshot, sanitizePublicCoverUrl } from '@/src/services/shared-room-hub';
import { normalizeRoomLayout } from '@/src/types/room-layout';
import type { Book } from '@/src/types/book';
import { BookCover } from '../book-cover';
import { openCommunity, useCommunityPalette } from '../community';

import { LibraryWallpaper } from '../library-wallpaper';
import { resolveActiveLibraryPalette } from '@/src/library-palette';
import { typography } from '@/src/theme';
import { visitorPhoto, visitorArtwork, type SharedScan } from '@/src/utils/community';

export type CommunitySnapshot = PublicSharedRoomSnapshot & {
  frames?: Record<string, string>;
  scans?: Record<string, SharedScan>;
};

export function CommunityRoom({ room, target }: { room: CommunitySnapshot; target: string }) {
  const p = useCommunityPalette();
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [phase, setPhase] = useState<'loading' | 'ready' | 'error'>('loading');
  const [version, retry] = useState(0);
  const visit = useMemo(() => {
    const layout = normalizeRoomLayout(room.layout);
    for (const piece of layout.pieces) {
      piece.photo = !piece.bookId && ['frame', 'poster'].includes(piece.category)
        ? visitorPhoto(target, room.frames?.[piece.id])
        : undefined;
      delete piece.photoUri;
    }
    delete layout.legacyPhoto;
    const books: Book[] = room.displayedBooks.map((b) => ({
      id: b.id,
      artwork: visitorArtwork(target, room.scans?.[b.id]),
      title: b.title,
      author: b.author,
      coverColor: b.coverColor,
      totalPages: b.totalPages,
      source: 'manual',
      currentPage: b.currentPage ?? 0,
      coverUrl: sanitizePublicCoverUrl(b.coverUrl),
      status: b.status === 'finished' ? 'completed' : b.status === 'reading' ? 'reading' : 'want-to-read',
    }));
    return { room: { ...room, layout }, books, onBack: () => (router.canGoBack() ? router.back() : router.replace('/(tabs)')) };
  }, [room, target]);
  const visible = room.libraryVisible !== false;
  const appearance = room.libraryAppearance;
  const theme =
    appearance &&
    resolveActiveLibraryPalette(
      appearance.backgroundId,
      resolveAmbience(room.roomAppearance.ambienceMode),
      appearance,
    );
  const palette = theme?.tokens;
  const open = () => {
    if (visible) openCommunity('library', target);
  };
  const ambience = resolveSceneAmbience(room.roomAppearance.ambienceMode);
  return (
    <View style={{ flex: 1 }}>
      <IsometricScene
        key={version}
        visit={visit}
        isPro={false}
        fitBounds={{ top: insets.top + 68, bottom: height - insets.bottom - (visible ? 112 : 30) }}
        onOpenLibrary={open}
        onOpenBook={(id) => {
          const book = visit.books.find((b) => b.id === id);
          if (visible && book)
            router.push({ pathname: '/community', params: { view: 'library', target, bookTitle: book.title } });
        }}
        onSceneReady={() => setPhase('ready')}
        onSceneError={() => setPhase('error')}
      />
      {phase !== 'ready' && (
        <>
          <RoomLoading
            ambience={ambience}
            phase="furniture"
            isSlow={phase === 'error'}
            onRetry={() => {
              setPhase('loading');
              retry((n) => n + 1);
            }}
          />
          <View style={{ position: 'absolute', left: 18, top: insets.top + 8, zIndex: 1000 }}>
            <ScreenBackButton isNight={ambience === 'night'} onPress={visit.onBack} />
          </View>
        </>
      )}
      {visible && phase === 'ready' && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Abrir biblioteca"
          onPress={open}
          style={({ pressed }) => [
            styles.dock,
            {
              bottom: insets.bottom + 20,
              backgroundColor: palette?.background ?? p.surface,
              overflow: 'hidden',
              borderColor: palette?.border ?? p.border,
              opacity: pressed ? 0.8 : 1,
            },
          ]}
        >
          {theme && appearance && (
            <LibraryWallpaper
              compact
              animated={false}
              effectId={appearance.wallpaperId}
              ambience={theme.sceneAmbience}
              isDarkSurface={theme.isDarkSurface}
              lightsOn={appearance.lightsOn}
              fairyLights={appearance.fairyLights}
            />
          )}
          <View style={{ flexDirection: 'row', paddingRight: 8 }}>
            {visit.books.slice(0, 3).map((b) => (
              <BookCover
                key={b.id}
                artwork={b.artwork}
                color={b.coverColor}
                coverUrl={b.coverUrl}
                style={styles.cover}
              />
            ))}
            {!visit.books.length && (
              <Ionicons name="library-outline" color={palette?.accent ?? p.accent} size={24} />
            )}
          </View>
          <Text
            numberOfLines={1}
            style={{ flex: 1, fontSize: 23, fontFamily: typography.editorial, color: palette?.text ?? p.text }}
          >
            {room.libraryAppearance?.libraryName || 'Biblioteca'}
          </Text>
          <Ionicons name="chevron-forward" size={21} color={palette?.accent ?? p.accent} />
        </Pressable>
      )}
    </View>
  );
}
const styles = StyleSheet.create({
  dock: {
    position: 'absolute',
    alignSelf: 'center',
    width: '91%',
    maxWidth: 480,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 26,
    paddingHorizontal: 20,
    paddingVertical: 14,
  },
  cover: { width: 34, height: 50, borderRadius: 4, marginRight: -8 },
});
