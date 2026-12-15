import { Image } from 'expo-image';
import { resolveCatalogCover } from '@/src/services/cover-quality';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';
import { Directory, File, Paths } from 'expo-file-system';
import { LibraryShareCard } from '@/src/components/books/library-share-card';
import { mainLibraryBooks, useLibraryStore } from '@/src/store/library-store';
import { resolveActiveLibraryPalette } from '@/src/library-palette';
import { AMBIENCE_THEMES, resolveAmbience } from '@/src/types/ambience';
import { widgetFileUri, widgetReadingData, type WidgetSize } from '@/src/utils/home-widgets';
import { activateHomeWidgets, canPublishHomeWidgets, setHomeWidgetRoomIdentity, homeWidgetScope, homeWidgetsNative, refreshRoomWidget } from '@/src/services/home-widgets';
import { resolveBookTexture } from '@/src/services/book-textures';
import { supabase } from '@/src/services/supabase';

function fingerprint(value: unknown) {
  let hash = 2166136261;
  for (const char of JSON.stringify(value)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  return (hash >>> 0).toString(36);
}

export function HomeWidgetsLifecycle() {
  const state = useLibraryStore();
  const [foreground, setForeground] = useState(AppState.currentState === 'active');
  const [, refresh] = useState(0);
  useEffect(() => {
    const listener = AppState.addEventListener('change', status => { setForeground(status === 'active'); if (status === 'active') refresh(value => value + 1); });
    return () => listener.remove();
  }, []);
  const scope = useLibraryStore.persist.getOptions().name ?? 'guest';
  const ready = state._hasHydrated && Platform.OS !== 'web' && Boolean(homeWidgetsNative());
  const ambience = resolveAmbience(state.ambienceMode);
  const shelfBooks = mainLibraryBooks(state.books);
  const libraryKey = fingerprint(['adaptive-v4', shelfBooks.map(({ id, title, author, totalPages, coverColor, coverUrl, artwork, shelfFace, shelfId, status }) =>
    ({ id, title, author, totalPages, coverColor, coverUrl, artwork, shelfFace, shelfId, status })), state.readingShelves, state.completedShelves,
    state.libraryBackgroundId, state.libraryShelfStyleId, state.libraryWallpaperId, state.libraryLightingMode, state.libraryPaletteAdaptMode,
    state.libraryLightsOn, state.libraryFairyLights, state.libraryShelfProps, state.libraryPropPlacements, ambience]);
  const roomKey = fingerprint([state.roomLayout, state.deskBookIds, state.activeBookId,
    state.books.map(book => [book.id, book.coverUrl, book.coverColor, book.dominantCoverColor, book.artwork?.faces.cover?.version]),
    state.wallPaletteId, state.floorPaletteId, state.rugPaletteId, state.bookcasePaletteId, state.catId, state.pet?.presence,
    state.pictureFramePhotoUri, state.leftWallItem, state.leftWallPosterBookId, ambience, state.isLampOn]);
  const data = widgetReadingData(state.books, state.readingSessions, state.activeBookId, state.profile.annualGoal);
  const palette = resolveActiveLibraryPalette(state.libraryBackgroundId, ambience,
    { adaptMode: state.libraryPaletteAdaptMode, lightingMode: state.libraryLightingMode }).tokens;
  const payload = JSON.stringify({ ...data, libraryKey, roomKey, background: palette.background,
    foreground: palette.text, secondary: palette.mutedText, roomBackground: AMBIENCE_THEMES[ambience].bgColor, roomForeground: ambience === 'night' ? '#F6EFE5' : '#32251F' });
  useEffect(() => {
    if (!ready) return;
    activateHomeWidgets(scope);
    if (!canPublishHomeWidgets(scope)) return;
    setHomeWidgetRoomIdentity(JSON.parse(payload).roomKey);
    try { homeWidgetsNative()?.updateWidgets(scope, payload); }
    catch { /* Local export is retried when the app becomes active again. */ }
  }, [ready, scope, payload, foreground]);
  const activeBook = state.books.find(book => book.id === data.book?.id);
  const coverKey = fingerprint([activeBook?.id, activeBook?.coverUrl, activeBook?.artwork?.faces.cover]);
  useEffect(() => {
    if (!ready || !activeBook || !foreground) return;
    let live = true;
    const book = activeBook;
    const photo = book.artwork?.faces.cover;
    void (async () => {
      const scanned = photo ? await resolveBookTexture(supabase, scope.split('user:')[1] ?? 'guest', photo).catch(() => undefined) : undefined;
      const catalog = !scanned && !photo?.localUri
        ? await resolveCatalogCover(book.coverUrl, 'shelf', () => !live)
        : book.coverUrl;
      const candidates = [...new Set([scanned, photo?.localUri, catalog, book.coverUrl].filter((uri): uri is string => Boolean(uri)))];
      for (const uri of candidates) {
        if (!live || homeWidgetScope() !== scope) return;
        let temporary: File | undefined;
        try {
          const cached = uri.startsWith('https://') ? await Image.getCachePathAsync(uri).catch(() => null) : null;
          let local = cached ? new File(cached.startsWith('file:') ? cached : 'file://' + cached).uri : uri;
          if (!local.startsWith('file:')) {
            const directory = new Directory(Paths.cache, 'home-widgets'); directory.create({ intermediates: true, idempotent: true });
            temporary = await File.downloadFileAsync(uri, new File(directory, `cover-${Date.now()}.jpg`), { idempotent: true });
            local = temporary.uri;
          }
          if (!new File(local).exists) continue;
          const fileUri = widgetFileUri(local);
          if (fileUri && live && canPublishHomeWidgets(scope)) await homeWidgetsNative()?.setWidgetImage(scope, 'cover', fileUri, book.id);
          return;
        } catch { /* Fall back to the official cover, then the native book icon. */ }
        finally { try { temporary?.delete(); } catch { /* Cache cleanup is best effort. */ } }
      }
    })().catch(() => undefined);
    return () => { live = false; };
    // The signature contains every cover input; unrelated book changes do not download it again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, scope, coverKey, foreground]);
  useEffect(() => { if (ready && foreground) refreshRoomWidget(); }, [ready, scope, roomKey, foreground]);
  if (!ready || !foreground) return null;
  return <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
    style={{ position: 'absolute', left: 0, top: 0, width: 320, height: 368, zIndex: -1 }}>
    <LibraryWidgetImages key={`${scope}:${libraryKey}`} scope={scope} identity={libraryKey} />
  </View>;
}

function LibraryWidgetImages({ scope, identity }: { scope: string; identity: string }) {
  const [settled, setSettled] = useState(false);
  const [index, setIndex] = useState(0);
  const complete = useCallback(() => setIndex(value => value + 1), []);
  const sizes: readonly WidgetSize[] = Platform.OS === 'ios' ? ['medium', 'large'] : ['small', 'medium', 'large', 'tall', 'wide'];
  useEffect(() => {
    // Leave the first frames to the room; compose one widget at a time.
    const timer = setTimeout(() => setSettled(true), 1500);
    return () => clearTimeout(timer);
  }, []);
  const size = sizes[index];
  return settled && size ? <LibraryWidgetImage key={size} scope={scope} size={size} identity={identity} onComplete={complete} /> : null;
}

function LibraryWidgetImage({ scope, size, identity, onComplete }: { scope: string; size: WidgetSize; identity: string; onComplete: () => void }) {
  const state = useLibraryStore();
  const shelfBooks = mainLibraryBooks(state.books);
  const ref = useRef<View>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!ready) return;
    let live = true;
    const timer = setTimeout(() => {
      void (async () => {
        let uri: string | undefined;
        try {
          const path = await captureRef(ref, { format: 'png', result: 'tmpfile', quality: 1 });
          uri = widgetFileUri(path);
          if (!uri) throw new Error('A captura do widget não retornou um arquivo local.');
          if (live && canPublishHomeWidgets(scope)) await homeWidgetsNative()?.setWidgetImage(scope, `library-${size}`, uri, identity);
        } finally {
          if (uri) { try { new File(uri).delete(); } catch { /* Temporary captures are also cleaned by the OS. */ } }
          if (live) onComplete();
        }
      })().catch(error => { if (__DEV__) console.warn('Não foi possível capturar a biblioteca para o widget.', error); });
    }, 300);
    return () => { live = false; clearTimeout(timer); };
  }, [ready, scope, size, identity, onComplete]);
  return <View style={{ position: 'absolute', left: 0, top: 0 }}><LibraryShareCard ref={ref} widgetSize={size} books={shelfBooks} favoriteBookIds={[]} activeBookId={state.activeBookId}
    layout={{ books: shelfBooks, readingShelves: state.readingShelves, completedShelves: state.completedShelves, wantToReadShelves: [] }}
    readerName={state.profile.name} format="story" filter="all" displayMode="mixed" showStats={false}
    backgroundId={state.libraryBackgroundId} shelfStyleId={state.libraryShelfStyleId} wallpaperId={state.libraryWallpaperId}
    lightingMode={state.libraryLightingMode} adaptMode={state.libraryPaletteAdaptMode} globalAmbience={resolveAmbience(state.ambienceMode)}
    lightsOn={state.libraryLightsOn} fairyLightsActive={state.libraryFairyLights} shelfProps={state.libraryShelfProps} onReadyChange={setReady} /></View>;
}
