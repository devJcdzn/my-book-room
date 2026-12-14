import { useShareExport } from '@/src/hooks/use-share-export';
import { MenuView, type MenuAction } from '@expo/ui/community/menu';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  Share,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef } from 'react-native-view-shot';

import {
  LibraryShareCard,
  SHARE_CARD_HEIGHT,
  SHARE_CARD_RADIUS,
  SHARE_CARD_WIDTH,
} from '@/src/components/books/library-share-card';
import { LibrarySheet } from '@/src/components/library-sheet';
import { PrimaryButton } from '@/src/components/primary-button';
import { showAlert } from '@/src/components/app-dialog';
import { useAuth } from '@/src/providers/auth-provider';
import { buildAppCommunityShareMessage } from '@/src/utils/deep-links';
import {
  ShareRoomLinkBody,
  ShareRoomLinkFooter,
  useSharedRoomLinkController,
  type ShareRoomLinkPalette,
} from '@/src/components/room/share-room-link-panel';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { HUB_3D_LINK_SHARE_ENABLED } from '@/src/config/features';
import { resolveLibraryAppearanceSettings } from '@/src/hooks/use-library-appearance';
import { getLibrarySheetContrast, type LibraryAppearance } from '@/src/library-palette';
import type { LibraryShareFormat } from '@/src/services/share-library';
import {
  computeReadingStats,
  formatReadingStatsSummary,
} from '@/src/services/share-room';
import {
  collectionShelves,
  mainLibraryBooks,
  useLibraryStore,
  type CollectionId,
  type ShelfBooks,
  type ShelfEdits,
} from '@/src/store/library-store';
import { colors, darkTheme, radii } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';

type LibraryShareTab = LibraryShareFormat | 'link';
type ShareLibraryId = 'main' | CollectionId;

const FORMAT_TABS: readonly {
  id: LibraryShareTab;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'story', label: 'Story', icon: 'phone-portrait-outline' },
  { id: 'feed', label: 'Feed', icon: 'grid-outline' },
  { id: 'link', label: 'Link 3D', icon: 'link-outline' },
];

export function ShareLibraryModal({
  visible,
  onClose,
  activeCollection,
  layout,
  placements,
}: {
  activeCollection?: CollectionId;
  layout: ShelfBooks;
  placements: ShelfEdits['placements'];
  visible: boolean;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const { user, username } = useAuth();
  const pendingLinkShare = useRef<{ message: string; title: string } | null>(null);
  const storedBooks = useLibraryStore((state) => state.books);
  const readingShelves = useLibraryStore((state) => state.readingShelves);
  const completedShelves = useLibraryStore((state) => state.completedShelves);
  const libraryPropPlacements = useLibraryStore((state) => state.libraryPropPlacements);
  const collections = useLibraryStore((state) => state.collections);
  const favoriteBookIds = useLibraryStore((state) => state.favoriteBookIds);
  const activeBookId = useLibraryStore((state) => state.activeBookId);
  const readerName = useLibraryStore((state) => state.profile.name);
  const libraryName = useLibraryStore((state) => state.libraryName);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);

  const backgroundId = useLibraryStore((state) => state.libraryBackgroundId);
  const shelfStyleId = useLibraryStore((state) => state.libraryShelfStyleId);
  const wallpaperId = useLibraryStore((state) => state.libraryWallpaperId);
  const lightingMode = useLibraryStore((state) => state.libraryLightingMode);
  const adaptMode = useLibraryStore((state) => state.libraryPaletteAdaptMode);
  const lightsOn = useLibraryStore((state) => state.libraryLightsOn);
  const fairyLights = useLibraryStore((state) => state.libraryFairyLights);
  const shelfProps = useLibraryStore((state) => state.libraryShelfProps);
  const themePresetId = useLibraryStore((state) => state.libraryThemePresetId);

  const mainAppearance = useMemo<LibraryAppearance>(() => ({
    backgroundId,
    shelfStyleId,
    wallpaperId,
    lightingMode,
    adaptMode,
    lightsOn,
    fairyLights,
    shelfProps,
    themePresetId,
  }), [
    backgroundId,
    shelfStyleId,
    wallpaperId,
    lightingMode,
    adaptMode,
    lightsOn,
    fairyLights,
    shelfProps,
    themePresetId,
  ]);

  const mainBooks = useMemo(() => mainLibraryBooks(storedBooks), [storedBooks]);
  const mainName = libraryName?.trim() || 'Biblioteca';
  const libraryOptions = useMemo(() => {
    const mainCount = mainBooks.length;
    const favoritesCount = storedBooks.filter((book) => book.isFavorite && book.status !== 'want-to-read').length;
    const wantToReadCount = storedBooks.filter((book) => book.status === 'want-to-read').length;
    const options: { id: ShareLibraryId; label: string; count: number }[] = [];

    if (mainCount > 0) options.push({ id: 'main', label: mainName, count: mainCount });
    if (favoritesCount > 0) options.push({ id: 'favorites', label: 'Favoritos', count: favoritesCount });
    if (wantToReadCount > 0) options.push({ id: 'want-to-read', label: 'Quero ler', count: wantToReadCount });

    if (options.length === 0) {
      const fallbackId: ShareLibraryId = activeCollection ?? 'main';
      const fallbackLabel = fallbackId === 'favorites'
        ? 'Favoritos'
        : fallbackId === 'want-to-read'
          ? 'Quero ler'
          : mainName;
      options.push({ id: fallbackId, label: fallbackLabel, count: 0 });
    }
    return options;
  }, [activeCollection, mainBooks.length, mainName, storedBooks]);

  const [selectedLibrary, setSelectedLibrary] = useState<ShareLibraryId>(activeCollection ?? 'main');
  const effectiveLibrary: ShareLibraryId = libraryOptions.some((opt) => opt.id === selectedLibrary)
    ? selectedLibrary
    : libraryOptions[0].id;

  const globalAmbience = resolveAmbience(ambienceMode);
  const selectedData = useMemo(() => {
    const isInitialLibrary = effectiveLibrary === (activeCollection ?? 'main');
    const resolvedLayout: ShelfBooks = isInitialLibrary
      ? layout
      : effectiveLibrary === 'main'
        ? { books: mainBooks, readingShelves, completedShelves, wantToReadShelves: [] }
        : collectionShelves(effectiveLibrary, storedBooks, collections?.[effectiveLibrary]?.rows);
    const resolvedPlacements = isInitialLibrary
      ? placements
      : effectiveLibrary === 'main'
        ? libraryPropPlacements
        : collections?.[effectiveLibrary]?.placements ?? libraryPropPlacements;
    const rawAppearance = effectiveLibrary === 'main'
      ? mainAppearance
      : collections?.[effectiveLibrary]?.appearance ?? mainAppearance;
    const resolvedAppearance = resolveLibraryAppearanceSettings(rawAppearance, globalAmbience);
    const title = effectiveLibrary === 'favorites'
      ? 'Favoritos'
      : effectiveLibrary === 'want-to-read'
        ? 'Quero ler'
        : mainName;
    const subtitle = effectiveLibrary === 'favorites'
      ? 'Livros favoritos'
      : effectiveLibrary === 'want-to-read'
        ? 'Lista de leitura'
        : 'Estante completa';

    return {
      layout: resolvedLayout,
      placements: resolvedPlacements,
      appearance: resolvedAppearance,
      title,
      subtitle,
    };
  }, [
    activeCollection,
    collections,
    completedShelves,
    effectiveLibrary,
    globalAmbience,
    layout,
    libraryPropPlacements,
    mainAppearance,
    mainBooks,
    mainName,
    placements,
    readingShelves,
    storedBooks,
  ]);

  const selectedAppearance = selectedData.appearance;
  const isDark = selectedAppearance.isDarkSurface;

  const [activeTab, setActiveTab] = useState<LibraryShareTab>('story');
  const format: LibraryShareFormat = activeTab === 'feed' ? 'feed' : 'story';
  const isLinkMode = HUB_3D_LINK_SHARE_ENABLED && activeTab === 'link';
  const [showStats, setShowStats] = useState(true);
  const [shareLightsOverride, setShareLightsOverride] = useState<boolean | null>(null);
  const [cardReady, setCardReady] = useState(false);
  const [timedOutKey, setTimedOutKey] = useState('');
  const sharing = useShareExport('Não foi possível compartilhar a biblioteca. Tente novamente.', onClose);
  const { busy, error, setError } = sharing;

  const cardRef = useRef<View>(null);
  const shareLightsOn = shareLightsOverride ?? selectedAppearance.lightsOn;
  const readinessKey = `${format}:${effectiveLibrary}`;
  const forceReady = timedOutKey === readinessKey;

  useEffect(() => {
    if (!visible) return;
    const timeout = setTimeout(() => setTimedOutKey(readinessKey), 2500);
    return () => clearTimeout(timeout);
  }, [visible, readinessKey]);

  const handleClose = () => {
    setActiveTab('story');
    setSelectedLibrary(activeCollection ?? 'main');
    setShareLightsOverride(null);
    setCardReady(false);
    setError('');
    onClose();
  };

  const linkController = useSharedRoomLinkController(visible && isLinkMode, handleClose);

  // Harmonize sheet seamlessly with the currently selected library's independent theme palette
  const sheetBg = selectedAppearance.palette.surface;
  const sheetText = selectedAppearance.palette.text;
  const sheetMuted = selectedAppearance.palette.mutedText;
  const sheetAccent = selectedAppearance.palette.accent;
  const sheetBorder = selectedAppearance.palette.border;
  const sheetContrast = useMemo(() => getLibrarySheetContrast(selectedAppearance.palette), [selectedAppearance.palette]);
  const pillIdleBg = selectedAppearance.palette.background;
  const pillActiveBg = selectedAppearance.palette.mutedSurface;
  const linkPalette = useMemo<ShareRoomLinkPalette>(() => ({
    isDark,
    surface: pillIdleBg,
    surfaceElevated: pillActiveBg,
    border: sheetBorder,
    text: sheetText,
    muted: sheetMuted,
    accent: sheetAccent,
    onAccent: sheetContrast.onAccent,
    accentSoft: pillActiveBg,
    danger: isDark ? darkTheme.danger : colors.danger,
  }), [isDark, pillActiveBg, pillIdleBg, sheetAccent, sheetBorder, sheetContrast.onAccent, sheetMuted, sheetText]);

  const sheetHeight = Math.min(Math.round(height * 0.88), 720);
  const cardHeight = SHARE_CARD_HEIGHT[format];
  const chromeHeight = (libraryOptions.length > 1 ? 384 : 334) + Math.max(0, insets.bottom - 20);
  const availablePreviewHeight = Math.max(180, sheetHeight - chromeHeight);
  const scale = Math.min(1, (width - 64) / SHARE_CARD_WIDTH, availablePreviewHeight / cardHeight);
  const scaledWidth = Math.round(SHARE_CARD_WIDTH * scale);
  const scaledHeight = Math.round(cardHeight * scale);

  const readyToCapture = cardReady || forceReady;

  const libraryMenuActions: MenuAction[] = useMemo(
    () =>
      libraryOptions.map((option) => ({
        id: option.id,
        title: option.label,
        subtitle: option.count === 1 ? '1 livro' : `${option.count} livros`,
        state: option.id === effectiveLibrary ? 'on' : 'off',
        image:
          option.id === 'main'
            ? (process.env.EXPO_OS === 'android' ? require('@/assets/menu/books.xml') : 'books.vertical')
            : option.id === 'favorites'
              ? (process.env.EXPO_OS === 'android' ? require('@/assets/menu/heart.xml') : 'heart')
              : (process.env.EXPO_OS === 'android' ? require('@/assets/menu/bookmark.xml') : 'bookmark'),
      })),
    [effectiveLibrary, libraryOptions],
  );

  const selectedOption = libraryOptions.find((option) => option.id === effectiveLibrary) ?? libraryOptions[0];
  const selectedIcon: keyof typeof Ionicons.glyphMap = effectiveLibrary === 'favorites'
    ? 'heart-outline'
    : effectiveLibrary === 'want-to-read'
      ? 'bookmark-outline'
      : 'library-outline';

  const stats = useMemo(
    () => computeReadingStats(selectedData.layout.books, readerName, activeBookId),
    [selectedData.layout.books, readerName, activeBookId],
  );

  const handleShare = async () => {
    if (!cardRef.current || !readyToCapture || busy) return;
    await sharing.share(
      () => captureRef(cardRef, { format: 'png', result: 'tmpfile', width: 1080, height: format === 'story' ? 1920 : 1350 }),
      { message: formatReadingStatsSummary(stats), dialogTitle: 'Compartilhar biblioteca' },
    );
  };

  const handleShareLibraryLink = () => {
    if (busy) return;
    if (Platform.OS === 'ios') void Haptics.selectionAsync();
    if (!user) {
      showAlert('Conecte sua conta', 'Entre na sua conta para gerar um link da sua biblioteca.', [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Entrar',
          onPress: () => {
            handleClose();
            router.push('/account');
          },
        },
      ]);
      return;
    }
    const sharePayload = username ? buildAppCommunityShareMessage(username, 'library') : undefined;
    if (!sharePayload) {
      showAlert('Escolha seu @', 'Defina um @ no perfil para compartilhar o link da sua biblioteca.', [
        { text: 'Cancelar', style: 'cancel' },
        {
          text: 'Definir @',
          onPress: () => {
            handleClose();
            router.push('/edit-profile');
          },
        },
      ]);
      return;
    }
    if (Platform.OS === 'ios') {
      pendingLinkShare.current = { message: sharePayload.message, title: sharePayload.title };
      handleClose();
      return;
    }
    void Share.share(
      { message: sharePayload.message, title: sharePayload.title },
      { subject: sharePayload.title },
    ).catch(() => undefined);
  };

  return (
    <LibrarySheet
      onDismiss={() => {
        const pendingLink = pendingLinkShare.current;
        pendingLinkShare.current = null;
        if (pendingLink) {
          void Share.share(
            { message: pendingLink.message, title: pendingLink.title },
            { subject: pendingLink.title },
          ).catch(() => undefined);
          return;
        }
        void sharing.onDismiss();
      }}
      visible={visible && !sharing.hidden}
      height={sheetHeight}
      title="Compartilhar"
      onClose={handleClose}
      backgroundColor={sheetBg}
      borderColor={sheetBorder}
      textColor={sheetText}
      mutedColor={sheetMuted}
      header={(
        <View style={styles.controlsHeader}>
          <SegmentedTabs
            items={HUB_3D_LINK_SHARE_ENABLED ? FORMAT_TABS : FORMAT_TABS.filter((tab) => tab.id !== 'link')}
            selected={activeTab}
            isNight={isDark}
            accentColor={sheetAccent}
            mutedColor={sheetMuted}
            borderColor={sheetBorder}
            onSelect={(next) => {
              if (next === 'link' && !HUB_3D_LINK_SHARE_ENABLED) return;
              if (next !== activeTab && !busy) {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                setActiveTab(next);
              }
            }}
          />
          {libraryOptions.length > 1 && !isLinkMode ? (
            <MenuView
              colorScheme={isDark ? 'dark' : 'light'}
              actions={libraryMenuActions}
              onPressAction={({ nativeEvent }) => {
                const next = nativeEvent.event as ShareLibraryId;
                if (next === effectiveLibrary || busy) return;
                if (!libraryOptions.some((opt) => opt.id === next)) return;
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                setShareLightsOverride(null);
                setCardReady(false);
                setSelectedLibrary(next);
              }}
            >
              <View
                accessible
                accessibilityRole="button"
                accessibilityLabel={`Biblioteca para compartilhar: ${selectedData.title}`}
                style={[
                  styles.librarySelector,
                  { backgroundColor: pillIdleBg, borderColor: sheetBorder },
                ]}
              >
                <Ionicons name={selectedIcon} size={15} color={sheetAccent} accessible={false} />
                <Text numberOfLines={1} style={[styles.librarySelectorLabel, { color: sheetText }]}>
                  {selectedData.title}
                </Text>
                <Text style={[styles.librarySelectorCount, { color: sheetMuted }]}>
                  {selectedOption.count === 1 ? '1 livro' : `${selectedOption.count} livros`}
                </Text>
                <Ionicons name="chevron-down" size={15} color={sheetMuted} accessible={false} />
              </View>
            </MenuView>
          ) : null}
        </View>
      )}
      footer={isLinkMode ? (
        <View style={styles.footerWrap}>
          <ShareRoomLinkFooter controller={linkController} palette={linkPalette} />
        </View>
      ) : (
        <View style={styles.footerWrap}>
          {error ? (
            <Text style={[styles.errorText, { color: isDark ? darkTheme.danger : colors.danger }]}>
              {error}
            </Text>
          ) : null}
          <PrimaryButton
            label={busy ? 'Preparando...' : 'Compartilhar imagem'}
            disabled={busy || !readyToCapture}
            isNight={isDark}
            backgroundColor={sheetAccent}
            textColor={sheetContrast.onAccent}
            onPress={() => { void handleShare(); }}
          />
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Compartilhar link da biblioteca"
            disabled={busy}
            onPress={handleShareLibraryLink}
            style={({ pressed }) => [styles.linkShareBtn, pressed && styles.pressed]}
          >
            <Ionicons name="link-outline" size={15} color={sheetAccent} accessible={false} />
            <Text style={[styles.linkShareLabel, { color: sheetText }]}>
              Enviar link da biblioteca
            </Text>
          </Pressable>
        </View>
      )}
    >
      <View style={styles.body}>
        {isLinkMode ? (
          <ShareRoomLinkBody controller={linkController} palette={linkPalette} />
        ) : (
          <>
            <View style={styles.previewArea}>
              <View
                style={[
                  styles.previewFrame,
                  {
                    width: scaledWidth,
                    height: scaledHeight,
                    borderRadius: Math.round(SHARE_CARD_RADIUS * scale),
                  },
                ]}
              >
                <View
                  style={{
                    width: SHARE_CARD_WIDTH,
                    height: cardHeight,
                    transform: [{ scale }],
                    transformOrigin: 'top left',
                  }}
                >
                  <LibraryShareCard
                    key={effectiveLibrary}
                    ref={cardRef}
                    books={selectedData.layout.books}
                    favoriteBookIds={favoriteBookIds}
                    activeBookId={activeBookId}
                    readerName={readerName}
                    libraryName={selectedData.title}
                    subtitle={selectedData.subtitle}
                    layout={selectedData.layout}
                    placements={selectedData.placements}
                    format={format}
                    filter="all"
                    displayMode="mixed"
                    showStats={showStats}
                    backgroundId={selectedAppearance.backgroundId}
                    shelfStyleId={selectedAppearance.shelfStyleId}
                    wallpaperId={selectedAppearance.wallpaperId}
                    lightingMode={selectedAppearance.lightingMode}
                    adaptMode={selectedAppearance.adaptMode}
                    globalAmbience={globalAmbience}
                    lightsOn={shareLightsOn}
                    fairyLightsActive={selectedAppearance.fairyLightsActive}
                    shelfProps={selectedAppearance.shelfProps}
                    onReadyChange={setCardReady}
                  />
                </View>
                {!readyToCapture ? (
                  <View style={styles.loadingBadge}>
                    <ActivityIndicator size="small" color="#FFF9E6" />
                  </View>
                ) : null}
              </View>
            </View>

            <View style={styles.togglesRow}>
              {selectedAppearance.hasActivatableLights ? (
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: shareLightsOn }}
                  accessibilityLabel="Alternar luzes na imagem"
                  disabled={busy}
                  onPress={() => {
                    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                    setShareLightsOverride(!shareLightsOn);
                  }}
                  style={({ pressed }) => [
                    styles.togglePill,
                    {
                      backgroundColor: shareLightsOn ? pillActiveBg : pillIdleBg,
                      borderColor: shareLightsOn ? sheetAccent : sheetBorder,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name={shareLightsOn ? 'bulb' : 'bulb-outline'}
                    size={15}
                    color={shareLightsOn ? sheetAccent : sheetMuted}
                    accessible={false}
                  />
                  <Text style={[styles.togglePillText, { color: shareLightsOn ? sheetText : sheetMuted }]}>
                    {shareLightsOn ? 'Luzes acesas' : 'Luzes apagadas'}
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                accessibilityRole="switch"
                accessibilityState={{ checked: showStats }}
                accessibilityLabel="Alternar métricas na imagem"
                disabled={busy}
                onPress={() => {
                  if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                  setShowStats((prev) => !prev);
                }}
                style={({ pressed }) => [
                  styles.togglePill,
                  {
                    backgroundColor: showStats ? pillActiveBg : pillIdleBg,
                    borderColor: showStats ? sheetAccent : sheetBorder,
                  },
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons
                  name={showStats ? 'stats-chart' : 'stats-chart-outline'}
                  size={15}
                  color={showStats ? sheetAccent : sheetMuted}
                  accessible={false}
                />
                <Text style={[styles.togglePillText, { color: showStats ? sheetText : sheetMuted }]}>
                  {showStats ? 'Com métricas' : 'Sem métricas'}
                </Text>
              </Pressable>
            </View>
          </>
        )}
      </View>
    </LibrarySheet>
  );
}

const styles = StyleSheet.create({
  controlsHeader: {
    gap: 10,
    paddingTop: 2,
    paddingBottom: 12,
  },
  librarySelector: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  librarySelectorLabel: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
  },
  librarySelectorCount: {
    fontSize: 12,
    fontVariant: ['tabular-nums'],
  },
  body: {
    gap: 14,
    paddingBottom: 6,
  },
  previewArea: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewFrame: {
    borderCurve: 'continuous',
    overflow: 'hidden',
    boxShadow: '0px 10px 26px rgba(10, 8, 6, 0.24)',
  },
  loadingBadge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    padding: 6,
    borderRadius: 16,
    backgroundColor: 'rgba(20, 16, 12, 0.55)',
  },
  togglesRow: {
    flexDirection: 'row',
    gap: 8,
  },
  togglePill: {
    flex: 1,
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  togglePillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  footerWrap: {
    gap: 6,
    paddingTop: 10,
  },
  linkShareBtn: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 12,
  },
  linkShareLabel: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  errorText: {
    fontSize: 12,
    textAlign: 'center',
  },
  pressed: {
    opacity: 0.72,
  },
});
