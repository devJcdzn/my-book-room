import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { showMenu } from '@/src/components/app-dialog';
import { BookshelfPlank } from '@/src/components/bookshelf-plank';
import { ShelfProp } from '@/src/components/books/shelf-props';
import { LibrarySheet } from '@/src/components/library-sheet';
import { LibraryWallpaper } from '@/src/components/library-wallpaper';
import { useLibraryAppearance } from '@/src/hooks/use-library-appearance';
import {
  getLibraryPalette,
  getLibraryThemePreset,
  getReadableForeground,
  getShelfStyle,
  getWallpaperEffectLabel,
  LIBRARY_PALETTES,
  LIBRARY_THEME_PRESETS,
  MAX_SHELF_PROPS,
  resolveActiveLibraryPalette,
  SHELF_PROPS,
  SHELF_STYLES,
  WALL_SURFACE_EFFECTS,
  type LibraryLightingMode,
} from '@/src/library-palette';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import { resolveSceneAmbience } from '@/src/types/ambience';

type AppearanceSheetType = 'themes' | 'wall' | 'shelf' | 'props' | null;

const chunkRows = <T,>(items: readonly T[], size = 3): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, i) => items.slice(i * size, i * size + size));

const PREVIEW_BOOKS = [
  { color: '#B95F3B', height: 74, width: 19, lean: 0 },
  { color: '#4F7480', height: 82, width: 21, lean: 0 },
  { color: '#6D7657', height: 70, width: 46, isCover: true },
  { color: '#C58A3C', height: 78, width: 18, lean: -4 },
] as const;

const LIGHTING_LABELS: Record<LibraryLightingMode, string> = {
  auto: 'Automático',
  day: 'Luz do dia',
  sunset: 'Ocaso',
  night: 'Noite',
};

const LIGHTING_ICONS: Record<LibraryLightingMode, keyof typeof Ionicons.glyphMap> = {
  auto: 'time-outline',
  day: 'sunny-outline',
  sunset: 'partly-sunny-outline',
  night: 'moon-outline',
};

const SHEET_TITLE: Record<Exclude<AppearanceSheetType, null>, string> = {
  themes: 'Temas prontos',
  wall: 'Parede e textura',
  shelf: 'Material da estante',
  props: 'Mimos na estante',
};

export default function LibraryAppearanceScreen() {
  const insets = useSafeAreaInsets();
  const { height: windowHeight } = useWindowDimensions();
  const [selectedPreviewBook, setSelectedPreviewBook] = useState<number>();
  const [viewportSignal, setViewportSignal] = useState(0);
  const [activeSheet, setActiveSheet] = useState<AppearanceSheetType>(null);

  const setSelectedId = useLibraryStore((state) => state.setLibraryBackgroundId);
  const setSelectedShelfId = useLibraryStore((state) => state.setLibraryShelfStyleId);
  const setSelectedWallpaperId = useLibraryStore((state) => state.setLibraryWallpaperId);
  const setLightingMode = useLibraryStore((state) => state.setLibraryLightingMode);
  const setAdaptMode = useLibraryStore((state) => state.setLibraryPaletteAdaptMode);
  const toggleLights = useLibraryStore((state) => state.toggleLibraryLights);
  const setFairyLights = useLibraryStore((state) => state.setLibraryFairyLights);
  const toggleShelfProp = useLibraryStore((state) => state.toggleLibraryShelfProp);
  const applyThemePreset = useLibraryStore((state) => state.applyLibraryThemePreset);

  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const globalAmbience = resolveSceneAmbience(ambienceMode);

  const {
    backgroundId: selectedId,
    shelfStyleId: selectedShelfId,
    wallpaperId: selectedWallpaperId,
    lightingMode,
    adaptMode,
    lightsOn,
    fairyLightsActive,
    shelfProps,
    themePresetId,
    sceneAmbience,
    isDarkSurface: previewDark,
    palette: themePalette,
  } = useLibraryAppearance();

  const pageBg = themePalette.background;
  const pageSurface = themePalette.surface;
  const pageMutedSurface = themePalette.mutedSurface;
  const pageText = themePalette.text;
  const pageMuted = themePalette.mutedText;
  const pageBorder = themePalette.border;
  const pageAccent = themePalette.accent;
  const checkIconColor = getReadableForeground(pageAccent);

  const currentPreset = getLibraryThemePreset(themePresetId);
  const currentPaletteEntry = getLibraryPalette(selectedId);
  const currentShelfEntry = getShelfStyle(selectedShelfId);
  const currentWallpaperLabel = getWallpaperEffectLabel(selectedWallpaperId, sceneAmbience);
  const activePropNames = shelfProps
    .map((id) => SHELF_PROPS.find((p) => p.id === id)?.label)
    .filter(Boolean)
    .join(', ');

  const sheetHeight = Math.min(Math.round(windowHeight * 0.78), 640);

  const renderLiveStage = (compact = false) => (
    <View
      style={[
        styles.liveStage,
        compact && styles.liveStageCompact,
        { backgroundColor: pageBg, borderColor: pageBorder },
      ]}
    >
      <LibraryWallpaper
        effectId={selectedWallpaperId}
        isDarkSurface={previewDark}
        ambience={sceneAmbience}
        lightsOn={lightsOn}
        fairyLights={fairyLightsActive}
        compact={compact}
      />
      <View style={styles.liveBooksRow}>
        {PREVIEW_BOOKS.map((item, idx) => (
          <PreviewBook
            key={idx}
            item={item}
            compact={compact}
            active={!compact && selectedPreviewBook === idx}
            onPress={() => {
              if (compact) return;
              if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
              setSelectedPreviewBook((prev) => (prev === idx ? undefined : idx));
            }}
          />
        ))}
        {shelfProps.slice(0, compact ? 2 : MAX_SHELF_PROPS).map((propId) => (
          <View key={`preview-prop-${propId}`} style={styles.previewPropSlot}>
            <ShelfProp
              propId={propId}
              viewportSignal={String(viewportSignal)}
              animated={compact || !activeSheet}
              size={compact ? 'share' : 'preview'}
              lightsOn={lightsOn}
              onToggleLights={propId === 'candle' || propId === 'lamp' ? toggleLights : undefined}
            />
          </View>
        ))}
      </View>
      <View style={styles.liveShelfOverlap}>
        <BookshelfPlank
          ambience={sceneAmbience}
          isNight={previewDark}
          backgroundId={selectedId}
          shelfStyleId={selectedShelfId}
          lightingMode={lightingMode}
          adaptMode={adaptMode}
          showFairyLights={fairyLightsActive}
          lightsOn={lightsOn}
          size="regular"
        />
      </View>
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: pageBg }}>
      <Stack.Screen options={{ title: 'Aparência', headerShown: false, contentStyle: { backgroundColor: pageBg } }} />
      <StatusBar style={previewDark ? 'light' : 'dark'} />
      <ScrollView
        scrollEventThrottle={100}
        onScroll={({ nativeEvent }) => setViewportSignal(Math.floor(nativeEvent.contentOffset.y / 48))}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: (Platform.OS === 'ios' ? 8 : insets.top + 14),
            paddingBottom: Math.max(insets.bottom, 20) + 104,
          },
        ]}
        showsVerticalScrollIndicator={false}
      >
        {/* Header aligned with app/settings.tsx */}
        <View style={styles.header}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Voltar"
            onPress={() => (router.canGoBack() ? router.back() : router.replace('/books'))}
            style={({ pressed }) => [
              styles.backButton,
              { backgroundColor: pageSurface, borderColor: pageBorder },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="chevron-back" size={22} color={pageAccent} />
          </Pressable>
          <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[styles.headerTitle, { color: pageText }]}>
            Aparência
          </Text>
        </View>

        {/* Clean frameless live preview */}
        {renderLiveStage(false)}

        {/* Section 1: Estante (Apple inset-grouped list with all key visual layers visible at once) */}
        <View style={styles.section}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: pageText }]}>
            Estante
          </Text>
          <View style={[styles.group, { backgroundColor: pageSurface, borderColor: pageBorder }]}>
            <SettingsRow
              title="Temas prontos"
              value={currentPreset ? currentPreset.label : 'Personalizado'}
              textColor={pageText}
              mutedColor={pageMuted}
              onPress={() => setActiveSheet('themes')}
              leading={(
                <View style={[styles.rowIcon, { backgroundColor: pageMutedSurface }]}>
                  <Ionicons name="color-palette-outline" size={19} color={pageAccent} accessible={false} />
                </View>
              )}
            />
            <View style={[styles.divider, { backgroundColor: pageBorder }]} />
            <SettingsRow
              title="Parede e textura"
              value={`${currentPaletteEntry.label} · ${currentWallpaperLabel}`}
              textColor={pageText}
              mutedColor={pageMuted}
              onPress={() => setActiveSheet('wall')}
              leading={(
                <View style={[styles.rowSwatch, { backgroundColor: pageBg, borderColor: pageBorder }]}>
                  <LibraryWallpaper
                    effectId={selectedWallpaperId}
                    isDarkSurface={previewDark}
                    ambience={sceneAmbience}
                    lightsOn={lightsOn}
                    fairyLights={false}
                    compact
                    animated={false}
                  />
                </View>
              )}
            />
            <View style={[styles.divider, { backgroundColor: pageBorder }]} />
            <SettingsRow
              title="Material da estante"
              value={currentShelfEntry.label}
              textColor={pageText}
              mutedColor={pageMuted}
              onPress={() => setActiveSheet('shelf')}
              leading={(
                <View style={[styles.rowSwatch, styles.rowShelfSwatch, { backgroundColor: pageBg, borderColor: pageBorder }]}>
                  <BookshelfPlank
                    ambience={sceneAmbience}
                    isNight={previewDark}
                    backgroundId={selectedId}
                    shelfStyleId={selectedShelfId}
                    lightingMode={lightingMode}
                    adaptMode={adaptMode}
                    showFairyLights={false}
                    animated={false}
                    size="mini"
                  />
                </View>
              )}
            />
            <View style={[styles.divider, { backgroundColor: pageBorder }]} />
            <SettingsRow
              title="Mimos na estante"
              value={activePropNames || 'Nenhum selecionado'}
              textColor={pageText}
              mutedColor={pageMuted}
              onPress={() => setActiveSheet('props')}
              leading={(
                <View style={[styles.rowIcon, { backgroundColor: pageMutedSurface }]}>
                  <Ionicons name="leaf-outline" size={19} color={pageAccent} accessible={false} />
                </View>
              )}
            />
          </View>
        </View>

        {/* Section 2: Atmosfera e luzes (Native Apple menu + switches, zero clutter) */}
        <View style={styles.section}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: pageText }]}>
            Atmosfera e luzes
          </Text>
          <View style={[styles.group, { backgroundColor: pageSurface, borderColor: pageBorder }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Clima da biblioteca"
              accessibilityValue={{ text: LIGHTING_LABELS[lightingMode] }}
              onPress={() =>
                showMenu(
                  'Clima da biblioteca',
                  (['auto', 'day', 'sunset', 'night'] as const).map((mode) => ({
                    text: LIGHTING_LABELS[mode],
                    selected: mode === lightingMode,
                    onPress: () => {
                      if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                      setLightingMode(mode);
                    },
                  })),
                )
              }
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={[styles.rowIcon, { backgroundColor: pageMutedSurface }]}>
                <Ionicons name={LIGHTING_ICONS[lightingMode]} size={19} color={pageAccent} accessible={false} />
              </View>
              <View style={styles.rowCopy}>
                <Text style={[styles.rowLabel, { color: pageText }]}>Clima da biblioteca</Text>
                <Text style={[styles.rowDescription, { color: pageAccent }]}>{LIGHTING_LABELS[lightingMode]}</Text>
              </View>
              <Ionicons name="chevron-expand" size={18} color={pageMuted} accessible={false} />
            </Pressable>

            <View style={[styles.divider, { backgroundColor: pageBorder }]} />
            <SwitchRow
              icon={lightsOn ? 'bulb' : 'bulb-outline'}
              title="Luzes acesas"
              description="Ilumina vela, abajur e luzinhas"
              value={lightsOn}
              textColor={pageText}
              mutedColor={pageMuted}
              accentColor={pageAccent}
              iconBg={pageMutedSurface}
              borderColor={pageBorder}
              onValueChange={() => {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                toggleLights();
              }}
            />

            <View style={[styles.divider, { backgroundColor: pageBorder }]} />
            <SwitchRow
              icon="sparkles-outline"
              title="Luzinhas na estante"
              description="Fio de luzes abaixo das prateleiras"
              value={fairyLightsActive}
              textColor={pageText}
              mutedColor={pageMuted}
              accentColor={pageAccent}
              iconBg={pageMutedSurface}
              borderColor={pageBorder}
              onValueChange={(next) => {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                setFairyLights(next);
                if (!next && selectedWallpaperId === 'fairylights') setSelectedWallpaperId('vignette');
              }}
            />

            <View style={[styles.divider, { backgroundColor: pageBorder }]} />
            <SwitchRow
              icon="contrast-outline"
              title="Adaptar cor clara à noite"
              description="Escurece fundos claros no modo noturno"
              value={adaptMode === 'auto'}
              textColor={pageText}
              mutedColor={pageMuted}
              accentColor={pageAccent}
              iconBg={pageMutedSurface}
              borderColor={pageBorder}
              onValueChange={(next) => {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                setAdaptMode(next ? 'auto' : 'fixed');
              }}
            />
          </View>
        </View>
      </ScrollView>

      {/* Dedicated Sheets with Compact Live Preview */}
      <LibrarySheet
        visible={activeSheet !== null}
        height={sheetHeight}
        title={activeSheet ? SHEET_TITLE[activeSheet] : ''}
        onClose={() => setActiveSheet(null)}
        backgroundColor={pageSurface}
        borderColor={pageBorder}
        textColor={pageText}
        mutedColor={pageMuted}
        header={(
          <View style={styles.sheetPreviewHeader}>
            {renderLiveStage(true)}
          </View>
        )}
      >
        {activeSheet === 'themes' ? (
          <View style={styles.sheetBody}>
            <View style={styles.presetsGrid}>
              {LIBRARY_THEME_PRESETS.map((preset) => {
                const selected = themePresetId === preset.id;
                const resolved = resolveActiveLibraryPalette(preset.backgroundId, globalAmbience, {
                  adaptMode: preset.adaptMode,
                  lightingMode: preset.lightingMode,
                });
                return (
                  <Pressable
                    key={preset.id}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`Aplicar tema ${preset.label}`}
                    onPress={() => {
                      if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                      applyThemePreset(preset.id);
                    }}
                    style={({ pressed }) => [
                      styles.presetCard,
                      {
                        backgroundColor: resolved.tokens.background,
                        borderColor: selected ? pageAccent : pageBorder,
                      },
                      selected && styles.selectedTile,
                      pressed && styles.pressed,
                    ]}
                  >
                    <LibraryWallpaper
                      effectId={preset.wallpaperId}
                      isDarkSurface={resolved.isDarkSurface}
                      ambience={resolved.sceneAmbience}
                      lightsOn={preset.lightsOn}
                      fairyLights={preset.fairyLights}
                      compact
                      animated={false}
                    />
                    <View style={styles.presetTopRow}>
                      <BookshelfPlank
                        ambience={resolved.sceneAmbience}
                        isNight={resolved.isDarkSurface}
                        backgroundId={preset.backgroundId}
                        shelfStyleId={preset.shelfStyleId}
                        lightingMode={preset.lightingMode}
                        adaptMode={preset.adaptMode}
                        showFairyLights={preset.fairyLights}
                        lightsOn={preset.lightsOn}
                        animated={false}
                        size="mini"
                      />
                      {selected ? (
                        <View style={[styles.tileCheck, { backgroundColor: pageAccent }]}>
                          <Ionicons name="checkmark" size={12} color={checkIconColor} accessible={false} />
                        </View>
                      ) : null}
                    </View>
                    <View
                      style={[
                        styles.presetFooter,
                        { backgroundColor: resolved.isDarkSurface ? 'rgba(18,15,13,0.72)' : 'rgba(255,252,247,0.88)' },
                      ]}
                    >
                      <Text numberOfLines={1} style={[styles.presetTitle, { color: resolved.tokens.text }]}>
                        {preset.label}
                      </Text>
                      <Text numberOfLines={1} style={[styles.presetSubtitle, { color: resolved.tokens.mutedText }]}>
                        {preset.subtitle}
                      </Text>
                    </View>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {activeSheet === 'wall' ? (
          <View style={styles.sheetBody}>
            <Text style={[styles.sheetSubheading, { color: pageMuted }]}>COR DA PAREDE</Text>
            <View style={styles.swatchGrid}>
              {LIBRARY_PALETTES.map((option) => {
                const selected = option.id === selectedId;
                const { tokens: preview, isDarkSurface: swatchDark } = resolveActiveLibraryPalette(
                  option.id,
                  globalAmbience,
                  { adaptMode, lightingMode },
                );
                return (
                  <Pressable
                    key={option.id}
                    accessibilityLabel={`Selecionar fundo ${option.label}`}
                    accessibilityRole="radio"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                      setSelectedId(option.id);
                    }}
                    style={({ pressed }) => [styles.swatchItem, pressed && styles.pressed]}
                  >
                    <View style={[styles.swatchRing, { borderColor: selected ? pageAccent : 'transparent' }]}>
                      <View
                        style={[
                          styles.swatchCircle,
                          {
                            backgroundColor: preview.background,
                            borderColor: swatchDark ? 'rgba(255,255,255,0.2)' : 'rgba(50,37,31,0.16)',
                          },
                        ]}
                      >
                        {selected ? (
                          <Ionicons
                            name="checkmark"
                            size={18}
                            color={swatchDark ? '#F5EFE7' : '#32251F'}
                            accessible={false}
                          />
                        ) : null}
                      </View>
                    </View>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.swatchLabel,
                        { color: selected ? pageAccent : pageMuted },
                        selected && styles.labelActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={[styles.sheetSubheading, styles.sheetSubheadingSpaced, { color: pageMuted }]}>
              TEXTURA E ILUMINAÇÃO
            </Text>
            <View style={styles.gridOptions}>
              {chunkRows(WALL_SURFACE_EFFECTS).map((row, rowIndex) => (
                <View key={`sheet-wallpaper-row-${rowIndex}`} style={styles.gridRow}>
                  {row.map((option) => {
                    const selected = option.id === selectedWallpaperId;
                    const optionLabel = getWallpaperEffectLabel(option.id, sceneAmbience);
                    return (
                      <Pressable
                        key={option.id}
                        accessibilityLabel={`Selecionar efeito ${optionLabel}`}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        onPress={() => {
                          if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                          setSelectedWallpaperId(option.id);
                        }}
                        style={({ pressed }) => [styles.gridOption, pressed && styles.pressed]}
                      >
                        <View
                          style={[
                            styles.previewTile,
                            {
                              backgroundColor: themePalette.background,
                              borderColor: selected ? pageAccent : pageBorder,
                            },
                            selected && styles.selectedTile,
                          ]}
                        >
                          <LibraryWallpaper
                            effectId={option.id}
                            isDarkSurface={previewDark}
                            ambience={sceneAmbience}
                            lightsOn={lightsOn}
                            fairyLights={false}
                            compact
                            animated={false}
                          />
                          {selected ? (
                            <View style={[styles.tileCheck, { backgroundColor: pageAccent }]}>
                              <Ionicons name="checkmark" size={13} color={checkIconColor} accessible={false} />
                            </View>
                          ) : null}
                        </View>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.tileLabel,
                            { color: selected ? pageAccent : pageMuted },
                            selected && styles.labelActive,
                          ]}
                        >
                          {optionLabel}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {activeSheet === 'shelf' ? (
          <View style={styles.sheetBody}>
            <Text style={[styles.sheetSubheading, { color: pageMuted }]}>ACABAMENTO DA PRATELEIRA</Text>
            <View style={styles.gridOptions}>
              {chunkRows(SHELF_STYLES).map((row, rowIndex) => (
                <View key={`sheet-shelf-row-${rowIndex}`} style={styles.gridRow}>
                  {row.map((option) => {
                    const selected = option.id === selectedShelfId;
                    return (
                      <Pressable
                        key={option.id}
                        accessibilityLabel={`Selecionar material ${option.label}`}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        onPress={() => {
                          if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                          setSelectedShelfId(option.id);
                        }}
                        style={({ pressed }) => [styles.gridOption, pressed && styles.pressed]}
                      >
                        <View
                          style={[
                            styles.previewTile,
                            {
                              backgroundColor: themePalette.background,
                              borderColor: selected ? pageAccent : pageBorder,
                            },
                            selected && styles.selectedTile,
                          ]}
                        >
                          <View style={styles.miniShelfWrap}>
                            <BookshelfPlank
                              ambience={sceneAmbience}
                              isNight={previewDark}
                              backgroundId={selectedId}
                              shelfStyleId={option.id}
                              lightingMode={lightingMode}
                              adaptMode={adaptMode}
                              showFairyLights={false}
                              animated={false}
                              size="mini"
                            />
                          </View>
                          {selected ? (
                            <View style={[styles.tileCheck, { backgroundColor: pageAccent }]}>
                              <Ionicons name="checkmark" size={13} color={checkIconColor} accessible={false} />
                            </View>
                          ) : null}
                        </View>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.tileLabel,
                            { color: selected ? pageAccent : pageMuted },
                            selected && styles.labelActive,
                          ]}
                        >
                          {option.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </View>
          </View>
        ) : null}

        {activeSheet === 'props' ? (
          <View style={styles.sheetBody}>
            <Text style={[styles.sheetSubheading, { color: pageMuted }]}>
              ESCOLHA ATÉ {MAX_SHELF_PROPS} MIMOS ({shelfProps.length}/{MAX_SHELF_PROPS})
            </Text>
            <View style={[styles.group, { backgroundColor: pageBg, borderColor: pageBorder }]}>
              {SHELF_PROPS.map((prop, index) => {
                const selected = shelfProps.includes(prop.id);
                return (
                  <View key={`sheet-prop-${prop.id}`}>
                    {index > 0 ? <View style={[styles.divider, { backgroundColor: pageBorder }]} /> : null}
                    <Pressable
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: selected }}
                      onPress={() => {
                        if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                        toggleShelfProp(prop.id);
                      }}
                      style={({ pressed }) => [styles.propSheetRow, pressed && styles.pressed]}
                    >
                      <View style={[styles.propSheetPreview, { backgroundColor: pageSurface }]}>
                        <ShelfProp propId={prop.id} size="thumbnail" lightsOn={lightsOn} animated={false} />
                      </View>
                      <View style={styles.rowCopy}>
                        <Text style={[styles.rowLabel, { color: pageText }]}>{prop.label}</Text>
                        <Text style={[styles.rowDescription, { color: pageMuted }]}>{prop.description}</Text>
                      </View>
                      <View
                        style={[
                          styles.propCheck,
                          {
                            backgroundColor: selected ? pageAccent : 'transparent',
                            borderColor: selected ? pageAccent : pageBorder,
                          },
                        ]}
                      >
                        {selected ? (
                          <Ionicons name="checkmark" size={14} color={checkIconColor} accessible={false} />
                        ) : null}
                      </View>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}
      </LibrarySheet>
    </View>
  );
}

function SettingsRow({
  title,
  value,
  leading,
  textColor,
  mutedColor,
  onPress,
}: {
  title: string;
  value: string;
  leading: ReactNode;
  textColor: string;
  mutedColor: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${title}: ${value}`}
      onPress={() => {
        if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
        onPress();
      }}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      {leading}
      <View style={styles.rowCopy}>
        <Text style={[styles.rowLabel, { color: textColor }]}>{title}</Text>
        <Text numberOfLines={1} style={[styles.rowDescription, { color: mutedColor }]}>{value}</Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={mutedColor} accessible={false} />
    </Pressable>
  );
}

function SwitchRow({
  icon,
  title,
  description,
  value,
  textColor,
  mutedColor,
  accentColor,
  iconBg,
  borderColor,
  onValueChange,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
  value: boolean;
  textColor: string;
  mutedColor: string;
  accentColor: string;
  iconBg: string;
  borderColor: string;
  onValueChange: (next: boolean) => void;
}) {
  return (
    <View style={styles.row}>
      <View style={[styles.rowIcon, { backgroundColor: iconBg }]}>
        <Ionicons name={icon} size={19} color={accentColor} accessible={false} />
      </View>
      <View style={styles.rowCopy}>
        <Text style={[styles.rowLabel, { color: textColor }]}>{title}</Text>
        <Text numberOfLines={1} style={[styles.rowDescription, { color: mutedColor }]}>{description}</Text>
      </View>
      <Switch
        accessibilityLabel={title}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: borderColor, true: accentColor }}
      />
    </View>
  );
}

function PreviewBook({
  item,
  active,
  compact,
  onPress,
}: {
  item: typeof PREVIEW_BOOKS[number];
  active: boolean;
  compact: boolean;
  onPress: () => void;
}) {
  const lean = 'lean' in item ? item.lean : 0;
  const scaleFactor = compact ? 0.72 : 1;
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: withSpring(active ? -10 : 0, { damping: 18, overshootClamping: true, reduceMotion: ReduceMotion.System }) },
      { scale: withSpring(active ? 1.04 : 1, { damping: 18, overshootClamping: true, reduceMotion: ReduceMotion.System }) },
      { rotate: withSpring(`${active ? 0 : lean}deg`, { damping: 18, overshootClamping: true, reduceMotion: ReduceMotion.System }) },
    ],
  }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel="Testar interação do livro na estante"
      disabled={compact}
      onPress={onPress}
      style={{ marginLeft: lean ? 4 : 0 }}
    >
      <Animated.View
        style={[
          styles.liveBook,
          {
            backgroundColor: item.color,
            height: Math.round(item.height * scaleFactor),
            width: Math.round(item.width * scaleFactor),
          },
          animatedStyle,
        ]}
      >
        <View style={styles.liveBookHighlight} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 18, gap: 22 },
  header: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  backButton: { ...controls.iconButton, position: 'absolute', left: 0, borderWidth: StyleSheet.hairlineWidth },
  headerTitle: { fontFamily: typography.editorial, fontSize: 26, lineHeight: 34, textAlign: 'center', paddingHorizontal: 52 },
  liveStage: {
    paddingTop: 28,
    paddingHorizontal: 14,
    paddingBottom: 14,
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  liveStageCompact: {
    paddingTop: 18,
    paddingHorizontal: 12,
    paddingBottom: 8,
  },
  liveBooksRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 6,
    zIndex: 2,
  },
  previewPropSlot: {
    marginLeft: 4,
    alignSelf: 'flex-end',
  },
  liveShelfOverlap: {
    marginTop: -5,
    zIndex: 1,
  },
  liveBook: {
    borderRadius: 3,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255, 255, 255, 0.35)',
    boxShadow: '1px 2px 4px rgba(35, 24, 17, 0.22)',
  },
  liveBookHighlight: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 2,
    width: 2,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  section: { gap: 10 },
  sectionTitle: { fontFamily: typography.editorial, fontSize: 21, lineHeight: 28 },
  group: {
    borderRadius: radii.large,
    borderCurve: 'continuous',
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    minHeight: 64,
    paddingHorizontal: 14,
    paddingVertical: 11,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  rowIcon: {
    width: 36,
    height: 36,
    borderRadius: radii.small,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowSwatch: {
    width: 36,
    height: 36,
    borderRadius: radii.small,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  rowShelfSwatch: {
    justifyContent: 'flex-end',
    paddingHorizontal: 4,
    paddingBottom: 8,
  },
  rowCopy: { flex: 1, gap: 2 },
  rowLabel: { fontFamily: typography.ui, fontSize: 15, fontWeight: '600' },
  rowDescription: { fontSize: 13, lineHeight: 18 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 64, marginRight: 14 },
  sheetPreviewHeader: { paddingTop: 4, paddingBottom: 12 },
  sheetBody: { gap: 12, paddingBottom: 16 },
  sheetSubheading: { fontSize: 11, fontWeight: '700', letterSpacing: 1.1 },
  sheetSubheadingSpaced: { marginTop: 6 },
  presetsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  presetCard: {
    width: '48%',
    height: 112,
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: 1,
    overflow: 'hidden',
    justifyContent: 'space-between',
  },
  presetTopRow: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 10,
    paddingBottom: 6,
  },
  presetFooter: {
    paddingHorizontal: 10,
    paddingVertical: 7,
    gap: 1,
  },
  presetTitle: { fontSize: 13, fontWeight: '600' },
  presetSubtitle: { fontSize: 11 },
  swatchGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 14,
  },
  swatchItem: {
    width: '25%',
    alignItems: 'center',
    gap: 5,
  },
  swatchRing: {
    padding: 3,
    borderRadius: 28,
    borderWidth: 2,
  },
  swatchCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchLabel: { fontSize: 11, fontWeight: '500', textAlign: 'center' },
  gridOptions: { gap: 12 },
  gridRow: { flexDirection: 'row', gap: 10 },
  gridOption: { width: '31%', gap: 5 },
  previewTile: {
    aspectRatio: 1.35,
    borderWidth: 1,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  selectedTile: { borderWidth: 2 },
  miniShelfWrap: { paddingHorizontal: 8, paddingBottom: 16 },
  tileCheck: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileLabel: { fontSize: 11, fontWeight: '500', textAlign: 'center' },
  labelActive: { fontWeight: '700' },
  propSheetRow: {
    minHeight: 74,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  propSheetPreview: {
    width: 52,
    height: 60,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 4,
  },
  propCheck: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: { opacity: 0.72 },
});
