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
import { captureRef, releaseCapture } from 'react-native-view-shot';

import {
  LibraryShareCard,
  SHARE_CARD_HEIGHT,
  SHARE_CARD_RADIUS,
  SHARE_CARD_WIDTH,
} from '@/src/components/books/library-share-card';
import { LibrarySheet } from '@/src/components/library-sheet';
import { PrimaryButton } from '@/src/components/primary-button';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { useLibraryAppearance } from '@/src/hooks/use-library-appearance';
import type {
  LibraryShareFilter,
  LibraryShareFormat,
} from '@/src/services/share-library';
import {
  computeReadingStats,
  formatReadingStatsSummary,
  shareToInstagramOrSystem,
} from '@/src/services/share-room';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, darkTheme, radii } from '@/src/theme';
import { resolveSceneAmbience } from '@/src/types/ambience';

const FORMAT_TABS: readonly {
  id: LibraryShareFormat;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'story', label: 'Story', icon: 'phone-portrait-outline' },
  { id: 'feed', label: 'Feed', icon: 'grid-outline' },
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
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { width, height } = useWindowDimensions();
  const books = useLibraryStore((state) => state.books);
  const favoriteBookIds = useLibraryStore((state) => state.favoriteBookIds);
  const activeBookId = useLibraryStore((state) => state.activeBookId);
  const readerName = useLibraryStore((state) => state.profile.name);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const appearance = useLibraryAppearance();

  const globalAmbience = resolveSceneAmbience(ambienceMode);
  const isDark = appearance.isDarkSurface;

  const [format, setFormat] = useState<LibraryShareFormat>('story');
  const [filter, setFilter] = useState<LibraryShareFilter>('all');
  const [showStats, setShowStats] = useState(true);
  const [shareLightsOverride, setShareLightsOverride] = useState<boolean | null>(null);
  const [cardReady, setCardReady] = useState(false);
  const [timedOutKey, setTimedOutKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const cardRef = useRef<View>(null);
  const exporting = useRef(false);
  const shareLightsOn = shareLightsOverride ?? appearance.lightsOn;
  const readinessKey = `${format}:${filter}`;
  const forceReady = timedOutKey === readinessKey;

  useEffect(() => {
    if (!visible) return;
    const timeout = setTimeout(() => setTimedOutKey(readinessKey), 2500);
    return () => clearTimeout(timeout);
  }, [visible, readinessKey]);

  const handleClose = () => {
    setShareLightsOverride(null);
    setError('');
    onClose();
  };

  // Harmonize sheet seamlessly with the active library theme palette
  const sheetBg = appearance.palette.surface;
  const sheetText = appearance.palette.text;
  const sheetMuted = appearance.palette.mutedText;
  const sheetAccent = appearance.palette.accent;
  const pillIdleBg = appearance.palette.background;
  const pillActiveBg = appearance.palette.mutedSurface;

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
    if (!cardRef.current || !readyToCapture || exporting.current) return;
    exporting.current = true;
    setBusy(true);
    setError('');
    if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    let uri: string | undefined;
    try {
      const targetWidth = 1080;
      const targetHeight = format === 'story' ? 1920 : 1350;
      uri = await captureRef(cardRef, {
        format: 'png',
        result: 'tmpfile',
        width: targetWidth,
        height: targetHeight,
      });
      await shareToInstagramOrSystem({
        imageUri: uri,
        message: formatReadingStatsSummary(stats),
        mimeType: 'image/png',
      });
    } catch {
      setError('Não foi possível gerar a imagem da biblioteca. Tente novamente.');
    } finally {
      if (uri) releaseCapture(uri);
      exporting.current = false;
      setBusy(false);
    }
  };

  return (
    <LibrarySheet
      visible={visible}
      height={sheetHeight}
      title="Compartilhar"
      onClose={handleClose}
      backgroundColor={sheetBg}
      textColor={sheetText}
      mutedColor={sheetMuted}
      header={(
        <View style={styles.controlsHeader}>
          <SegmentedTabs
            items={FORMAT_TABS}
            selected={format}
            isNight={isDark}
            onSelect={(next) => {
              if (next !== format && !busy) {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                setFormat(next);
              }
            }}
          />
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
                    { backgroundColor: selected ? pillActiveBg : pillIdleBg },
                    pressed && styles.pressed,
                  ]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.softPillText,
                      { color: selected ? sheetAccent : sheetMuted },
                      selected && styles.softPillTextActive,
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
            onPress={() => { void handleShare(); }}
          />
        </View>
      )}
    >
      <View style={styles.body}>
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
              { backgroundColor: shareLightsOn ? pillActiveBg : pillIdleBg },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name={shareLightsOn ? 'bulb' : 'bulb-outline'}
              size={15}
              color={shareLightsOn ? sheetAccent : sheetMuted}
              accessible={false}
            />
            <Text style={[styles.togglePillText, { color: shareLightsOn ? sheetAccent : sheetMuted }]}>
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
              { backgroundColor: showStats ? pillActiveBg : pillIdleBg },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons
              name={showStats ? 'stats-chart' : 'stats-chart-outline'}
              size={15}
              color={showStats ? sheetAccent : sheetMuted}
              accessible={false}
            />
            <Text style={[styles.togglePillText, { color: showStats ? sheetAccent : sheetMuted }]}>
              {showStats ? 'Com métricas' : 'Sem métricas'}
            </Text>
          </Pressable>
        </View>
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
