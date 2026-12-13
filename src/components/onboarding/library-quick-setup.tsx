import Animated, { Easing, FadeInDown, LinearTransition, ReduceMotion } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { BookshelfPlank } from '@/src/components/bookshelf-plank';
import { ShelfProp } from '@/src/components/books/shelf-props';
import { LibraryWallpaper } from '@/src/components/library-wallpaper';
import { useLibraryAppearance } from '@/src/hooks/use-library-appearance';
import {
  getReadableForeground,
  LIBRARY_THEME_PRESETS,
  resolveActiveLibraryPalette,
  SHELF_STYLES,
  type ShelfPropId,
} from '@/src/library-palette';
import { DEFAULT_LIBRARY_NAME, useLibraryStore } from '@/src/store/library-store';
import { colors, controls, radii, typography } from '@/src/theme';
import { resolveSceneAmbience } from '@/src/types/ambience';
import { CHRISTMAS_LIBRARY_PROPS } from '@/src/utils/christmas-rewards';

type StageBook = {
  id: string;
  color: string;
  height: number;
  width: number;
  lean?: number;
  isCover?: boolean;
  label?: string;
  badge?: 'heart' | 'bookmark';
};

const STAGE_SHELVES: Record<string, readonly StageBook[]> = {
  Biblioteca: [
    { id: 'lib-1', color: '#B25839', height: 94, width: 22 },
    { id: 'lib-2', color: '#4A6E7A', height: 106, width: 25 },
    { id: 'lib-3', color: '#5D6E52', height: 92, width: 58, isCover: true },
    { id: 'lib-4', color: '#C28A3F', height: 98, width: 21, lean: -4 },
  ],
  'Quero ler': [
    { id: 'wish-1', color: '#576C64', height: 100, width: 24 },
    { id: 'wish-2', color: '#B9734E', height: 92, width: 58, isCover: true, badge: 'bookmark' },
    { id: 'wish-3', color: '#87674F', height: 94, width: 22, lean: -3 },
  ],
  Favoritos: [
    { id: 'fav-1', color: '#994737', height: 104, width: 24 },
    { id: 'fav-2', color: '#4B5E46', height: 94, width: 60, isCover: true, badge: 'heart' },
    { id: 'fav-3', color: '#B88743', height: 96, width: 22 },
  ],
};

const HANGING_PROPS = new Set<string>(CHRISTMAS_LIBRARY_PROPS);
const QUICK_SHELF_STYLES = SHELF_STYLES.filter((style) => style.id !== 'theme');
const shelfTransition = LinearTransition.duration(220).easing(Easing.out(Easing.cubic)).reduceMotion(ReduceMotion.System);

function getGroundedProps(props: ShelfPropId[]): ShelfPropId[] {
  const grounded = props.filter((id) => !HANGING_PROPS.has(id));
  if (grounded.length > 0) return grounded.slice(0, 2);
  return ['lamp'];
}

export function OnboardingLibraryStage({
  shelfTitle,
  showShelfChevron = false,
  onPressShelfTitle,
  addedDemoBook = false,
}: {
  shelfTitle?: string;
  showShelfChevron?: boolean;
  onPressShelfTitle?: () => void;
  addedDemoBook?: boolean;
}) {
  const libraryName = useLibraryStore((state) => state.libraryName);
  const {
    backgroundId,
    shelfStyleId,
    lightingMode,
    adaptMode,
    lightsOn,
    fairyLightsActive,
    shelfProps,
    sceneAmbience,
    isDarkSurface,
    palette,
  } = useLibraryAppearance();

  const resolvedTitle = shelfTitle ?? (libraryName.trim() || DEFAULT_LIBRARY_NAME);
  const sampleBooks = STAGE_SHELVES[shelfTitle ?? 'Biblioteca'] ?? STAGE_SHELVES.Biblioteca;
  const groundedProps = getGroundedProps(shelfProps);

  return (
    <View style={styles.stageContent}>
      <View style={styles.stageHeader}>
        {onPressShelfTitle ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Estante ${resolvedTitle}. Toque para trocar coleção`}
            onPress={onPressShelfTitle}
            style={({ pressed }) => [styles.stageTitleBtn, pressed && controls.buttonPressed]}
          >
            <Text numberOfLines={1} style={[styles.stageTitle, { color: palette.text }]}>
              {resolvedTitle}
            </Text>
            {showShelfChevron ? (
              <Ionicons name="chevron-down" size={18} color={palette.mutedText} accessible={false} />
            ) : null}
          </Pressable>
        ) : (
          <Text numberOfLines={1} style={[styles.stageTitle, { color: palette.text }]}>
            {resolvedTitle}
          </Text>
        )}
      </View>

      <View style={styles.shelfArea}>
        <Animated.View layout={shelfTransition} style={styles.booksRow}>
          {sampleBooks.map((book, index) => (
            <Animated.View
              key={book.id}
              entering={FadeInDown.delay(40 + index * 55).duration(240).reduceMotion(ReduceMotion.System)}
            >
              <View
                style={[
                  styles.stageBook,
                  {
                    width: book.width,
                    height: book.height,
                    backgroundColor: book.color,
                    borderRadius: book.isCover ? 5 : 3,
                    transform: book.lean ? [{ rotate: `${book.lean}deg` }] : undefined,
                    marginLeft: book.lean ? 4 : 0,
                  },
                ]}
              >
                <View style={styles.bookHighlight} />
                {book.isCover ? (
                  <>
                    <View style={styles.coverGroove} />
                    <View style={styles.coverBand} />
                    {book.badge ? (
                      <Ionicons
                        name={book.badge}
                        size={11}
                        color="rgba(250, 245, 236, 0.9)"
                        style={styles.coverBadge}
                        accessible={false}
                      />
                    ) : null}
                  </>
                ) : (
                  <>
                    <View style={styles.spineBandTop} />
                    <View style={styles.spineStripe} />
                    <View style={styles.spineBandBottom} />
                  </>
                )}
              </View>
            </Animated.View>
          ))}

          {addedDemoBook ? (
            <Animated.View
              key="dom-casmurro-live"
              entering={FadeInDown.withInitialValues({ opacity: 0, transform: [{ translateY: -22 }] })
                .duration(320)
                .easing(Easing.out(Easing.cubic))
                .reduceMotion(ReduceMotion.System)}
            >
              <View style={[styles.stageBook, styles.demoShelfBook]}>
                <View style={styles.bookHighlight} />
                <View style={styles.coverGroove} />
                <View style={styles.demoShelfPlate}>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.7}
                    style={styles.demoShelfPlateTitle}
                  >
                    Dom
                  </Text>
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.62}
                    style={styles.demoShelfPlateTitle}
                  >
                    Casmurro
                  </Text>
                </View>
              </View>
            </Animated.View>
          ) : null}

          {groundedProps.slice(0, addedDemoBook ? 1 : 2).map((propId) => (
            <View key={`stage-prop-${propId}`} style={styles.propSlot}>
              <ShelfProp
                propId={propId}
                size="preview"
                lightsOn={lightsOn}
                animated={false}
                disableInternalPress
              />
            </View>
          ))}
        </Animated.View>

        <View style={styles.plankWrap}>
          <BookshelfPlank
            ambience={sceneAmbience}
            isNight={isDarkSurface}
            backgroundId={backgroundId}
            shelfStyleId={shelfStyleId}
            lightingMode={lightingMode}
            adaptMode={adaptMode}
            showFairyLights={fairyLightsActive}
            lightsOn={lightsOn}
            size="regular"
          />
        </View>
      </View>
    </View>
  );
}

export function OnboardingThemeControls({
  night,
  borderColor,
  textColor,
  mutedColor,
  accentColor,
}: {
  night: boolean;
  borderColor: string;
  textColor: string;
  mutedColor: string;
  accentColor: string;
}) {
  const ambience = resolveSceneAmbience(useLibraryStore((state) => state.ambienceMode));
  const applyThemePreset = useLibraryStore((state) => state.applyLibraryThemePreset);
  const setShelfStyleId = useLibraryStore((state) => state.setLibraryShelfStyleId);
  const setFairyLights = useLibraryStore((state) => state.setLibraryFairyLights);
  const { shelfStyleId, fairyLightsActive, themePresetId } = useLibraryAppearance();
  const checkFg = getReadableForeground(accentColor);

  const tapHaptic = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
  };

  return (
    <View style={styles.controlsRoot}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.presetRow}
      >
        {LIBRARY_THEME_PRESETS.map((theme) => {
          const active = themePresetId === theme.id;
          const preview = resolveActiveLibraryPalette(theme.backgroundId, ambience, theme);
          const previewProp = theme.shelfProps.find((id) => !HANGING_PROPS.has(id)) ?? 'plant';

          return (
            <Pressable
              key={theme.id}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={theme.label}
              onPress={() => {
                tapHaptic();
                applyThemePreset(theme.id);
              }}
              style={({ pressed }) => [styles.presetTile, pressed && controls.buttonPressed]}
            >
              <View
                style={[
                  styles.presetArtFrame,
                  {
                    borderColor: active ? accentColor : borderColor,
                    borderWidth: active ? 2 : StyleSheet.hairlineWidth,
                  },
                ]}
              >
                <View style={[styles.scenePreview, { backgroundColor: preview.tokens.background }]}>
                  <LibraryWallpaper
                    compact
                    animated={false}
                    ambience={preview.sceneAmbience}
                    effectId={theme.wallpaperId}
                    lightsOn={theme.lightsOn}
                    fairyLights={theme.fairyLights}
                    isDarkSurface={preview.isDarkSurface}
                  />
                  <View style={styles.sceneObjects}>
                    {['#AD6442', '#587780', '#D79B4C'].map((bookColor, index) => (
                      <View
                        key={bookColor}
                        style={{
                          backgroundColor: bookColor,
                          height: [24, 31, 27][index],
                          borderRadius: 2,
                          width: 8,
                        }}
                      />
                    ))}
                    <ShelfProp
                      propId={previewProp}
                      size="thumbnail"
                      animated={false}
                      lightsOn={theme.lightsOn}
                      disableInternalPress
                    />
                  </View>
                  <BookshelfPlank
                    {...theme}
                    size="mini"
                    ambience={preview.sceneAmbience}
                    animated={false}
                    showFairyLights={theme.fairyLights}
                  />
                </View>
                {active ? (
                  <View style={[styles.presetCheck, { backgroundColor: accentColor }]}>
                    <Ionicons name="checkmark" size={11} color={checkFg} accessible={false} />
                  </View>
                ) : null}
              </View>
              <Text
                numberOfLines={2}
                style={[
                  styles.presetLabel,
                  { color: active ? textColor : mutedColor },
                  active && styles.presetLabelActive,
                ]}
              >
                {theme.label}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      <View style={[styles.inlineTweaks, { borderTopColor: borderColor }]}>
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
                      borderColor: night ? 'rgba(255,255,255,0.2)' : 'rgba(50,37,31,0.16)',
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
                : 'transparent',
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
  );
}

const styles = StyleSheet.create({
  stageContent: {
    flex: 1,
    justifyContent: 'center',
    gap: 20,
    paddingHorizontal: 22,
    paddingBottom: 14,
  },
  stageHeader: {
    alignItems: 'flex-start',
    zIndex: 2,
  },
  stageTitleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 36,
  },
  stageTitle: {
    fontFamily: typography.editorial,
    fontSize: 28,
    lineHeight: 34,
  },
  shelfArea: {
    width: '100%',
    alignItems: 'center',
    zIndex: 2,
  },
  booksRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 8,
    height: 112,
    paddingHorizontal: 12,
    zIndex: 2,
  },
  stageBook: {
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    boxShadow: '1px 4px 10px rgba(18, 10, 6, 0.28)',
  },
  demoShelfBook: {
    width: 60,
    height: 94,
    borderRadius: 5,
    backgroundColor: colors.terracottaDark,
    paddingHorizontal: 6,
  },
  demoShelfPlate: {
    width: '100%',
    paddingVertical: 7,
    paddingHorizontal: 4,
    borderRadius: 2,
    backgroundColor: colors.paper,
    alignItems: 'center',
  },
  demoShelfPlateTitle: {
    fontFamily: typography.editorial,
    fontSize: 9.5,
    lineHeight: 11.5,
    color: colors.ink,
    textAlign: 'center',
  },
  bookHighlight: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    width: 2,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  coverGroove: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 6,
    width: 1,
    backgroundColor: 'rgba(0,0,0,0.22)',
  },
  coverBand: {
    width: '66%',
    height: 18,
    borderRadius: 2,
    backgroundColor: 'rgba(250, 245, 236, 0.86)',
  },
  coverBadge: {
    position: 'absolute',
    bottom: 8,
    right: 6,
  },
  spineBandTop: {
    position: 'absolute',
    top: 10,
    width: '100%',
    height: 1.5,
    backgroundColor: 'rgba(255, 244, 224, 0.34)',
  },
  spineStripe: {
    width: '56%',
    height: 2,
    backgroundColor: 'rgba(255, 244, 224, 0.5)',
  },
  spineBandBottom: {
    position: 'absolute',
    bottom: 10,
    width: '100%',
    height: 1.5,
    backgroundColor: 'rgba(255, 244, 224, 0.34)',
  },
  propSlot: {
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  plankWrap: {
    width: '100%',
    marginTop: -4,
    zIndex: 1,
  },
  controlsRoot: {
    gap: 14,
  },
  presetRow: {
    gap: 10,
    paddingRight: 4,
  },
  presetTile: {
    width: 114,
    gap: 6,
    alignItems: 'center',
  },
  presetArtFrame: {
    width: '100%',
    height: 66,
    borderRadius: 14,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  scenePreview: {
    flex: 1,
    justifyContent: 'flex-end',
    paddingHorizontal: 8,
    paddingBottom: 6,
  },
  sceneObjects: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 4,
    marginBottom: -2,
    zIndex: 2,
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
  presetLabel: {
    fontSize: 12,
    lineHeight: 15,
    textAlign: 'center',
  },
  presetLabelActive: {
    fontWeight: '600',
  },
  inlineTweaks: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  woodDots: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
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
});
