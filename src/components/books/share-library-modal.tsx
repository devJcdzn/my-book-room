import { useShareExport } from '@/src/hooks/use-share-export';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { captureRef } from 'react-native-view-shot';

import {
  LibraryShareCard,
  SHARE_CARD_HEIGHT,
  SHARE_CARD_RADIUS,
  SHARE_CARD_WIDTH,
} from '@/src/components/books/library-share-card';
import { LibrarySheet } from '@/src/components/library-sheet';
import { PrimaryButton } from '@/src/components/primary-button';
import {
  ShareRoomLinkBody,
  ShareRoomLinkFooter,
  useSharedRoomLinkController,
  type ShareRoomLinkPalette,
} from '@/src/components/room/share-room-link-panel';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { useLibraryAppearance } from '@/src/hooks/use-library-appearance';
import { getLibrarySheetContrast } from '@/src/library-palette';
import type {
  LibraryShareFilter,
  LibraryShareFormat,
} from '@/src/services/share-library';
import {
  computeReadingStats,
  formatReadingStatsSummary,
} from '@/src/services/share-room';
import { useLibraryStore, type ShelfBooks, type ShelfEdits } from '@/src/store/library-store';
import { colors, darkTheme, radii } from '@/src/theme';
import { resolveSceneAmbience } from '@/src/types/ambience';

type LibraryShareTab = LibraryShareFormat | 'link';

const FORMAT_TABS: readonly {
  id: LibraryShareTab;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'story', label: 'Story', icon: 'phone-portrait-outline' },
  { id: 'feed', label: 'Feed', icon: 'grid-outline' },
  { id: 'link', label: 'Link 3D', icon: 'link-outline' },
];

const FILTER_OPTIONS: readonly {
  id: LibraryShareFilter;
  label: string;
}[] = [
  { id: 'all', label: 'Completa' },
  { id: 'reading', label: 'Lendo' },
  { id: 'completed', label: 'Lidos' },
  { id: 'want-to-read', label: 'Quero ler' },
];

export function ShareLibraryModal({
  visible,
  onClose,
  layout,
  placements,
  collectionName,
}: {
  layout: ShelfBooks;
  placements: ShelfEdits['placements'];
  collectionName?: string;
  visible: boolean;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const { books } = layout;
  const favoriteBookIds = useLibraryStore((state) => state.favoriteBookIds);
  const activeBookId = useLibraryStore((state) => state.activeBookId);
  const readerName = useLibraryStore((state) => state.profile.name);
  const libraryName = useLibraryStore((state) => state.libraryName);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const appearance = useLibraryAppearance();

  const globalAmbience = resolveSceneAmbience(ambienceMode);
  const isDark = appearance.isDarkSurface;

  const [activeTab, setActiveTab] = useState<LibraryShareTab>('story');
  const format: LibraryShareFormat = activeTab === 'feed' ? 'feed' : 'story';
  const isLinkMode = activeTab === 'link';
  const [filter, setFilter] = useState<LibraryShareFilter>('all');
  const [showStats, setShowStats] = useState(true);
  const [shareLightsOverride, setShareLightsOverride] = useState<boolean | null>(null);
  const [cardReady, setCardReady] = useState(false);
  const [timedOutKey, setTimedOutKey] = useState('');
  const sharing = useShareExport('Não foi possível compartilhar a biblioteca. Tente novamente.', onClose);
  const { busy, error, setError } = sharing;

  const cardRef = useRef<View>(null);
  const shareLightsOn = shareLightsOverride ?? appearance.lightsOn;
  const readinessKey = `${format}:${filter}`;
  const forceReady = timedOutKey === readinessKey;

  useEffect(() => {
    if (!visible) return;
    const timeout = setTimeout(() => setTimedOutKey(readinessKey), 2500);
    return () => clearTimeout(timeout);
  }, [visible, readinessKey]);

  const handleClose = () => {
    setActiveTab('story');
    setShareLightsOverride(null);
    setError('');
    onClose();
  };

  const linkController = useSharedRoomLinkController(visible && isLinkMode, handleClose);

  // Harmonize sheet seamlessly with the active library theme palette
  const sheetBg = appearance.palette.surface;
  const sheetText = appearance.palette.text;
  const sheetMuted = appearance.palette.mutedText;
  const sheetAccent = appearance.palette.accent;
  const sheetBorder = appearance.palette.border;
  const sheetContrast = useMemo(() => getLibrarySheetContrast(appearance.palette), [appearance.palette]);
  const pillIdleBg = appearance.palette.background;
  const pillActiveBg = appearance.palette.mutedSurface;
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
  const availablePreviewHeight = Math.max(200, sheetHeight - 318);
  const scale = Math.min(1, (width - 64) / SHARE_CARD_WIDTH, availablePreviewHeight / cardHeight);
  const scaledWidth = Math.round(SHARE_CARD_WIDTH * scale);
  const scaledHeight = Math.round(cardHeight * scale);

  const readyToCapture = cardReady || forceReady;

  const stats = useMemo(
    () => computeReadingStats(books, readerName, activeBookId),
    [books, readerName, activeBookId],
  );

  const handleShare = async () => {
    if (!cardRef.current || !readyToCapture || busy) return;
    await sharing.share(() => captureRef(cardRef, { format: 'png', result: 'tmpfile', width: 1080, height: format === 'story' ? 1920 : 1350 }), { message: formatReadingStatsSummary(stats), dialogTitle: 'Compartilhar biblioteca' });
  };

  return (
    <LibrarySheet
      onDismiss={() => void sharing.onDismiss()}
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
            items={collectionName ? FORMAT_TABS.filter(tab => tab.id !== 'link') : FORMAT_TABS}
            selected={activeTab}
            isNight={isDark}
            accentColor={sheetAccent}
            mutedColor={sheetMuted}
            borderColor={sheetBorder}
            onSelect={(next) => {
              if (next !== activeTab && !busy) {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                setActiveTab(next);
              }
            }}
          />
          {!collectionName && !isLinkMode ? (
            <View accessibilityRole="tablist" accessibilityLabel="Filtro da estante" style={styles.filterRow}>
              {FILTER_OPTIONS.map((option) => {
                const selected = option.id === filter;
                return (
                  <Pressable
                    key={option.id}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    disabled={busy}
                    onPress={() => {
                      if (selected) return;
                      if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                      setFilter(option.id);
                    }}
                    style={({ pressed }) => [
                      styles.softPill,
                      {
                        backgroundColor: selected ? sheetAccent : pillIdleBg,
                        borderColor: selected ? sheetAccent : sheetBorder,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.softPillText,
                        { color: selected ? sheetContrast.onAccent : sheetText },
                        selected && styles.softPillTextActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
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
        </View>
      )}
    >
      <View style={styles.body}>
        {isLinkMode ? (
          <ShareRoomLinkBody controller={linkController} palette={linkPalette} />
        ) : (
        <>
        {/* Scaled Card Preview */}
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
                ref={cardRef}
                books={books}
                favoriteBookIds={favoriteBookIds}
                activeBookId={activeBookId}
                readerName={readerName}
                libraryName={collectionName ?? libraryName}
                layout={layout}
                placements={placements}
                format={format}
                filter={filter}
                displayMode="mixed"
                showStats={showStats}
                backgroundId={appearance.backgroundId}
                shelfStyleId={appearance.shelfStyleId}
                wallpaperId={appearance.wallpaperId}
                lightingMode={appearance.lightingMode}
                adaptMode={appearance.adaptMode}
                globalAmbience={globalAmbience}
                lightsOn={shareLightsOn}
                fairyLightsActive={appearance.fairyLightsActive}
                shelfProps={appearance.shelfProps}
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

        {/* Soft tonal toggles matching ShareRoomModal */}
        <View style={styles.togglesRow}>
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
  filterRow: {
    flexDirection: 'row',
    gap: 6,
  },
  softPill: {
    flex: 1,
    minHeight: 34,
    paddingHorizontal: 8,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  softPillText: {
    fontSize: 12,
    fontWeight: '600',
  },
  softPillTextActive: {
    fontWeight: '700',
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
    gap: 8,
    paddingTop: 10,
  },
  errorText: {
    fontSize: 12,
    textAlign: 'center',
  },
  pressed: { opacity: 0.78 },
});
