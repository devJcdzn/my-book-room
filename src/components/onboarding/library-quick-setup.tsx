import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { AppTextInput } from '@/src/components/app-text-input';
import { BookshelfPlank } from '@/src/components/bookshelf-plank';
import { ShelfProp } from '@/src/components/books/shelf-props';
import { LibraryWallpaper } from '@/src/components/library-wallpaper';
import { useLibraryAppearance } from '@/src/hooks/use-library-appearance';
import {
  getReadableForeground,
  LIBRARY_PALETTES,
  LIBRARY_THEME_PRESETS,
  SHELF_STYLES,
} from '@/src/library-palette';
import {
  DEFAULT_LIBRARY_NAME,
  LIBRARY_NAME_MAX_LENGTH,
  useLibraryStore,
} from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';

const SAMPLE_BOOKS = [
  { color: '#B55B3B', height: 66, width: 16, lean: 0 },
  { color: '#4B6F7B', height: 74, width: 19, lean: 0 },
  { color: '#647255', height: 62, width: 40, isCover: true },
  { color: '#C28A3F', height: 70, width: 15, lean: -4 },
] as const;

const QUICK_SHELF_STYLES = SHELF_STYLES.filter((style) => style.id !== 'theme');

export function LibraryQuickSetup({
  night,
  surfaceColor,
  borderColor,
  textColor,
  mutedColor,
  accentColor,
}: {
  night: boolean;
  surfaceColor: string;
  borderColor: string;
  textColor: string;
  mutedColor: string;
  accentColor: string;
}) {
  const libraryName = useLibraryStore((state) => state.libraryName);
  const setLibraryName = useLibraryStore((state) => state.setLibraryName);
  const applyThemePreset = useLibraryStore((state) => state.applyLibraryThemePreset);
  const setShelfStyleId = useLibraryStore((state) => state.setLibraryShelfStyleId);
  const setFairyLights = useLibraryStore((state) => state.setLibraryFairyLights);

  const {
    backgroundId,
    shelfStyleId,
    wallpaperId,
    lightingMode,
    adaptMode,
    lightsOn,
    fairyLightsActive,
    shelfProps,
    themePresetId,
    sceneAmbience,
    isDarkSurface: previewDark,
    palette: previewPalette,
  } = useLibraryAppearance();

  const previewTitle = libraryName.trim() || DEFAULT_LIBRARY_NAME;
  const checkFg = getReadableForeground(accentColor);
  const tapHaptic = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
  };

  return (
    <View style={styles.root}>
      {/* Clean miniature library niche — no badges, just the live bookshelf */}
      <View
        style={[
          styles.previewFrame,
          {
            backgroundColor: previewPalette.background,
            borderColor: previewPalette.border,
          },
        ]}
      >
        <LibraryWallpaper
          effectId={wallpaperId}
          isDarkSurface={previewDark}
          ambience={sceneAmbience}
          lightsOn={lightsOn}
          fairyLights={fairyLightsActive}
          compact
        />
        <Text
          numberOfLines={1}
          style={[styles.previewTitle, { color: previewPalette.text }]}
        >
          {previewTitle}
        </Text>
        <View style={styles.previewShelfRow}>
          {SAMPLE_BOOKS.map((book, index) => (
            <View
              key={index}
              style={[
                styles.sampleBook,
                {
                  width: book.width,
                  height: book.height,
                  backgroundColor: book.color,
                  borderRadius: 'isCover' in book && book.isCover ? 4 : 2,
                  transform: 'lean' in book && book.lean ? [{ rotate: `${book.lean}deg` }] : undefined,
                  marginLeft: 'lean' in book && book.lean ? 3 : 0,
                },
              ]}
            >
              <View style={styles.sampleBookHighlight} />
              {'isCover' in book && book.isCover ? (
                <View style={styles.sampleCoverBand} />
              ) : (
                <View style={styles.sampleSpineStripe} />
              )}
            </View>
          ))}
          {shelfProps.slice(0, 2).map((propId) => (
            <View key={`ob-prop-${propId}`} style={styles.previewProp}>
              <ShelfProp
                propId={propId}
                size="share"
                lightsOn={lightsOn}
                animated={false}
                disableInternalPress
              />
            </View>
          ))}
        </View>
        <View style={styles.previewPlankWrap}>
          <BookshelfPlank
            ambience={sceneAmbience}
            isNight={previewDark}
            backgroundId={backgroundId}
            shelfStyleId={shelfStyleId}
            lightingMode={lightingMode}
            adaptMode={adaptMode}
            showFairyLights={fairyLightsActive}
            lightsOn={lightsOn}
            size="compact"
          />
        </View>
      </View>

      {/* Swatch-only theme rail */}
      <View style={styles.block}>
        <Text style={[styles.microLabel, { color: mutedColor }]}>ESTILO</Text>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.presetRow}
        >
          {LIBRARY_THEME_PRESETS.map((preset) => {
            const active = themePresetId === preset.id;
            const pal = LIBRARY_PALETTES.find((entry) => entry.id === preset.backgroundId) ?? LIBRARY_PALETTES[0];
            const shelf = SHELF_STYLES.find((entry) => entry.id === preset.shelfStyleId) ?? SHELF_STYLES[1];
            return (
              <Pressable
                key={preset.id}
                accessibilityRole="button"
                accessibilityState={{ selected: active }}
                accessibilityLabel={preset.label}
                onPress={() => {
                  tapHaptic();
                  applyThemePreset(preset.id);
                }}
                style={({ pressed }) => [styles.presetItem, pressed && controls.buttonPressed]}
              >
                <View
                  style={[
                    styles.presetSwatchFrame,
                    {
                      borderColor: active ? accentColor : 'transparent',
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.presetSwatch,
                      {
                        backgroundColor: pal.swatch,
                        borderColor: pal.isDark ? 'rgba(255,255,255,0.14)' : 'rgba(50,37,31,0.12)',
                      },
                    ]}
                  >
                    <View style={[styles.presetSwatchPlank, { backgroundColor: shelf.swatch }]} />
                    {active ? (
                      <View style={[styles.presetCheck, { backgroundColor: accentColor }]}>
                        <Ionicons name="checkmark" size={11} color={checkFg} accessible={false} />
                      </View>
                    ) : null}
                  </View>
                </View>
                <Text
                  numberOfLines={1}
                  style={[
                    styles.presetName,
                    { color: active ? textColor : mutedColor },
                    active && styles.presetNameActive,
                  ]}
                >
                  {preset.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Single minimal row: wood circles + fairy lights toggle */}
      <View style={styles.block}>
        <Text style={[styles.microLabel, { color: mutedColor }]}>MADEIRA E LUZ</Text>
        <View style={styles.tactileBar}>
          <View style={styles.woodDots}>
            {QUICK_SHELF_STYLES.map((styleItem) => {
              const active = shelfStyleId === styleItem.id;
              return (
                <Pressable
                  key={styleItem.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  accessibilityLabel={`Prateleira ${styleItem.label}`}
                  onPress={() => {
                    tapHaptic();
                    setShelfStyleId(styleItem.id);
                  }}
                  style={({ pressed }) => [
                    styles.woodRing,
                    { borderColor: active ? accentColor : 'transparent' },
                    pressed && controls.buttonPressed,
                  ]}
                >
                  <View
                    style={[
                      styles.woodDot,
                      {
                        backgroundColor: styleItem.swatch,
                        borderColor: night ? 'rgba(255,255,255,0.18)' : 'rgba(50,37,31,0.15)',
                      },
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>
          <Pressable
            accessibilityRole="switch"
            accessibilityState={{ checked: fairyLightsActive }}
            accessibilityLabel="Luzinhas na estante"
            onPress={() => {
              tapHaptic();
              setFairyLights(!fairyLightsActive);
            }}
            style={({ pressed }) => [
              styles.lightsToggle,
              {
                backgroundColor: fairyLightsActive
                  ? (night ? 'rgba(255, 214, 133, 0.16)' : '#FAF0D7')
                  : surfaceColor,
                borderColor: fairyLightsActive
                  ? (night ? 'rgba(255, 214, 133, 0.42)' : '#D6BA82')
                  : borderColor,
              },
              pressed && controls.buttonPressed,
            ]}
          >
            <Ionicons
              name={fairyLightsActive ? 'bulb' : 'bulb-outline'}
              size={15}
              color={fairyLightsActive ? (night ? '#FFD685' : '#8C5B12') : mutedColor}
              accessible={false}
            />
            <Text
              style={[
                styles.lightsToggleText,
                { color: fairyLightsActive ? (night ? '#FFE2A8' : '#744A0E') : mutedColor },
              ]}
            >
              Luzes
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Bookplate-style inline library nameplate */}
      <View style={styles.block}>
        <Text style={[styles.microLabel, { color: mutedColor }]}>NOME DA ESTANTE</Text>
        <View style={[styles.nameplateRow, { borderBottomColor: borderColor }]}>
          <AppTextInput
            accessibilityLabel="Nome da estante"
            clearButtonMode="while-editing"
            keyboardAppearance={night ? 'dark' : 'light'}
            maxLength={LIBRARY_NAME_MAX_LENGTH}
            onChangeText={setLibraryName}
            placeholder={DEFAULT_LIBRARY_NAME}
            placeholderTextColor={mutedColor}
            returnKeyType="done"
            selectionColor={accentColor}
            style={[styles.nameplateInput, { color: textColor }]}
            value={libraryName}
          />
          <Ionicons name="pencil-outline" size={16} color={mutedColor} accessible={false} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    gap: 22,
  },
  previewFrame: {
    borderRadius: 20,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    paddingTop: 16,
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  previewTitle: {
    fontFamily: typography.editorial,
    fontSize: 22,
    lineHeight: 28,
    marginBottom: 14,
  },
  previewShelfRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 6,
    height: 78,
    paddingHorizontal: 8,
    zIndex: 2,
  },
  sampleBook: {
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    boxShadow: '1px 2px 4px rgba(20, 12, 8, 0.24)',
  },
  sampleBookHighlight: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 2,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  sampleCoverBand: {
    width: '68%',
    height: 13,
    borderRadius: 2,
    backgroundColor: 'rgba(250, 245, 236, 0.82)',
  },
  sampleSpineStripe: {
    width: '70%',
    height: 2,
    backgroundColor: 'rgba(255, 244, 224, 0.45)',
    marginVertical: 14,
  },
  previewProp: {
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  previewPlankWrap: {
    marginTop: -4,
    zIndex: 1,
  },
  block: {
    gap: 10,
  },
  microLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1,
  },
  presetRow: {
    gap: 12,
  },
  presetItem: {
    width: 96,
    gap: 6,
    alignItems: 'center',
  },
  presetSwatchFrame: {
    width: '100%',
    padding: 3,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: 1.5,
  },
  presetSwatch: {
    height: 48,
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  presetSwatchPlank: {
    height: 9,
    width: '100%',
  },
  presetCheck: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetName: {
    fontSize: 12,
    textAlign: 'center',
  },
  presetNameActive: {
    fontWeight: '600',
  },
  tactileBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  woodDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  woodRing: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  woodDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: StyleSheet.hairlineWidth,
  },
  lightsToggle: {
    minHeight: 34,
    paddingHorizontal: 12,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lightsToggleText: {
    fontSize: 13,
    fontWeight: '600',
  },
  nameplateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingBottom: 6,
  },
  nameplateInput: {
    flex: 1,
    fontFamily: typography.editorial,
    fontSize: 21,
    minHeight: 38,
    paddingHorizontal: 0,
  },
});
