import Ionicons from '@expo/vector-icons/Ionicons';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  LinearTransition,
  ReduceMotion,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookshelfPlank } from '@/src/components/bookshelf-plank';
import { ChristmasGiftSheet } from '@/src/components/christmas-gift-sheet';
import { LibraryWallpaper } from '@/src/components/library-wallpaper';
import { useAppearanceEditor, type ResolvedLibraryAppearance } from '@/src/hooks/use-library-appearance';
import {
  getLibrarySheetContrast,
  getWallpaperEffectLabel,
  LIBRARY_PALETTES,
  LIBRARY_THEME_PRESETS,
  MAX_SHELF_PROPS,
  resolveActiveLibraryPalette,
  SHELF_PROPS,
  SHELF_STYLES,
  WALL_SURFACE_EFFECTS,
  type LibraryAppearance,
  type LibraryLightingMode,
} from '@/src/library-palette';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, radii, typography } from '@/src/theme';
import { resolveSceneAmbience } from '@/src/types/ambience';
import { hexToRgba } from '@/src/utils/book-details-palette';
import { CHRISTMAS_LIBRARY_PROPS, hasChristmasGift } from '@/src/utils/christmas-rewards';
import { ShelfProp } from './shelf-props';

type CategoryId = 'themes' | 'wall' | 'shelf' | 'props' | 'lights';

const CATEGORIES: readonly { id: CategoryId; label: string }[] = [
  { id: 'themes', label: 'Temas' },
  { id: 'wall', label: 'Parede' },
  { id: 'shelf', label: 'Estante' },
  { id: 'props', label: 'Mimos' },
  { id: 'lights', label: 'Luzes' },
];

const LIGHTING_MODES: readonly {
  id: LibraryLightingMode;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'auto', label: 'Auto', icon: 'time-outline' },
  { id: 'day', label: 'Dia', icon: 'sunny-outline' },
  { id: 'sunset', label: 'Tarde', icon: 'partly-sunny-outline' },
  { id: 'night', label: 'Noite', icon: 'moon-outline' },
];

const HAS_LIQUID_GLASS = Platform.OS === 'ios' && isLiquidGlassAvailable();
const isGift = (id: string) => CHRISTMAS_LIBRARY_PROPS.some((item) => item === id);
const propsByAvailability = [...SHELF_PROPS].sort((a, b) => Number(isGift(a.id)) - Number(isGift(b.id)));
const dockLayoutTransition = LinearTransition.duration(180).reduceMotion(ReduceMotion.System);

function safeHexRgba(color: string, alpha: number, fallback: string) {
  return /^#[\da-f]{6}$/i.test(color) ? hexToRgba(color, alpha) : fallback;
}

export function AppearanceDock({
  appearance,
  dragging,
}: {
  appearance: ResolvedLibraryAppearance;
  dragging: boolean;
}) {
  const [category, setCategory] = useState<CategoryId>('themes');
  const [wallTab, setWallTab] = useState<'color' | 'texture'>('color');
  const [collapsed, setCollapsed] = useState(false);
  const [giftOpen, setGiftOpen] = useState(false);

  const stripRef = useRef<ScrollView>(null);
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();

  const claimed = useLibraryStore((state) => hasChristmasGift(state.stickerRedemptions));
  const ambience = resolveSceneAmbience(useLibraryStore((state) => state.ambienceMode));
  const { palette, sceneAmbience, isDarkSurface, shelfProps, lightsOn, fairyLightsActive } = appearance;
  const contrast = useMemo(() => getLibrarySheetContrast(palette), [palette]);

  // Duck smoothly out of the way while the user drags a book or prop across the shelves
  const dragDuck = useSharedValue(dragging ? 1 : 0);
  useEffect(() => {
    dragDuck.set(
      reducedMotion
        ? (dragging ? 1 : 0)
        : withTiming(dragging ? 1 : 0, {
            duration: 180,
            easing: Easing.out(Easing.cubic),
            reduceMotion: ReduceMotion.System,
          }),
    );
  }, [dragging, reducedMotion, dragDuck]);

  const duckAnimatedStyle = useAnimatedStyle(() => ({
    opacity: 1 - dragDuck.get() * 0.86,
    transform: [{ translateY: dragDuck.get() * 34 }],
  }));

  const ui = useMemo(() => {
    const surfaceBg = safeHexRgba(
      palette.surface,
      isDarkSurface ? 0.94 : 0.97,
      isDarkSurface ? 'rgba(24, 24, 28, 0.94)' : 'rgba(250, 245, 238, 0.97)',
    );
    const glassTint = safeHexRgba(
      palette.surface,
      isDarkSurface ? 0.58 : 0.66,
      isDarkSurface ? 'rgba(24, 24, 28, 0.58)' : 'rgba(250, 245, 238, 0.66)',
    );
    const accentSoft = safeHexRgba(
      palette.accent,
      isDarkSurface ? 0.2 : 0.14,
      contrast.iconChipBg,
    );
    const warmActiveBg = isDarkSurface ? 'rgba(255, 214, 133, 0.16)' : '#F6E7C8';
    const warmActiveText = isDarkSurface ? '#FFD98E' : '#8C5C14';
    return {
      surfaceBg,
      glassTint,
      elevated: palette.mutedSurface,
      border: palette.border,
      text: palette.text,
      muted: palette.mutedText,
      accent: palette.accent,
      onAccent: contrast.onAccent,
      accentSoft,
      grabber: contrast.grabber,
      warmActiveBg,
      warmActiveText,
    };
  }, [contrast.grabber, contrast.iconChipBg, contrast.onAccent, isDarkSurface, palette]);

  const orderedProps = claimed ? SHELF_PROPS : propsByAvailability;

  const triggerHaptic = useCallback(() => {
    if (Platform.OS === 'ios') void Haptics.selectionAsync();
  }, []);

  const update = useCallback(
    (change: Partial<LibraryAppearance>) => {
      useAppearanceEditor.setState({ draft: { ...appearance, themePresetId: null, ...change } });
      triggerHaptic();
    },
    [appearance, triggerHaptic],
  );

  const setCollapsedWithFeedback = useCallback(
    (next: boolean) => {
      setCollapsed((prev) => {
        if (prev !== next) triggerHaptic();
        return next;
      });
    },
    [triggerHaptic],
  );

  const sheetSwipe = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetY([-10, 10])
        .onEnd((event) => {
          if (event.translationY > 24 || event.velocityY > 360) {
            runOnJS(setCollapsedWithFeedback)(true);
          } else if (event.translationY < -20 || event.velocityY < -360) {
            runOnJS(setCollapsedWithFeedback)(false);
          }
        }),
    [setCollapsedWithFeedback],
  );

  const handleCategoryPress = (id: CategoryId) => {
    triggerHaptic();
    if (!collapsed && category === id) {
      setCollapsed(true);
      return;
    }
    setCategory(id);
    setCollapsed(false);
    stripRef.current?.scrollTo({ x: 0, animated: false });
  };

  const renderBadge = (selected: boolean, locked = false, centered = false) => {
    if (!selected && !locked) return null;
    return (
      <View
        style={[
          styles.badge,
          centered && styles.badgeCentered,
          { backgroundColor: locked ? 'rgba(20, 18, 16, 0.78)' : ui.accent },
        ]}
      >
        <Ionicons
          name={locked ? 'lock-closed' : 'checkmark'}
          size={11}
          color={locked ? colors.cream : ui.onAccent}
          accessible={false}
        />
      </View>
    );
  };

  const renderTile = ({
    keyId,
    label,
    selected,
    onPress,
    art,
    tileWidth,
    artHeight,
    locked = false,
  }: {
    keyId: string;
    label: string;
    selected: boolean;
    onPress: () => void;
    art: ReactNode;
    tileWidth: number;
    artHeight: number;
    locked?: boolean;
  }) => (
    <Pressable
      key={keyId}
      accessibilityRole="button"
      accessibilityLabel={locked ? `${label}, desbloquear` : label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [styles.tile, { width: tileWidth }, pressed && styles.pressed]}
    >
      <View
        style={[
          styles.tileArt,
          {
            height: artHeight,
            backgroundColor: ui.elevated,
            borderColor: selected ? ui.accent : ui.border,
            borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
          },
        ]}
      >
        {art}
        {renderBadge(selected, locked)}
      </View>
      <Text
        numberOfLines={1}
        style={[
          styles.tileLabel,
          { color: selected ? ui.text : ui.muted, fontWeight: selected ? '600' : '500' },
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );

  const sheetContent = (
    <>
      {/* Minimal swipeable top bar: subtle grabber + 5 quiet underline tabs */}
      <GestureDetector gesture={sheetSwipe}>
        <View style={[styles.topChrome, { borderBottomColor: ui.border }]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={collapsed ? 'Expandir painel de aparência' : 'Recolher painel de aparência'}
            onPress={() => setCollapsedWithFeedback(!collapsed)}
            hitSlop={10}
            style={styles.grabberRow}
          >
            <View style={[styles.grabber, { backgroundColor: ui.grabber }]} />
          </Pressable>

          <View style={styles.tabRow}>
            {CATEGORIES.map((item) => {
              const selected = !collapsed && category === item.id;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  onPress={() => handleCategoryPress(item.id)}
                  style={({ pressed }) => [styles.tabItem, pressed && styles.pressed]}
                >
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.tabLabel,
                      { color: selected ? ui.text : ui.muted, fontWeight: selected ? '600' : '500' },
                    ]}
                  >
                    {item.label}
                  </Text>
                  <View
                    style={[
                      styles.tabIndicator,
                      { backgroundColor: selected ? ui.accent : 'transparent' },
                    ]}
                  />
                </Pressable>
              );
            })}
          </View>
        </View>
      </GestureDetector>

      {/* Compact single-row panel per category */}
      {!collapsed ? (
        <Animated.View
          key={category === 'wall' ? `wall-${wallTab}` : category}
          entering={FadeIn.duration(110).reduceMotion(ReduceMotion.System)}
          style={styles.panel}
        >
          {/* THEMES */}
          {category === 'themes' ? (
            <ScrollView
              ref={stripRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.strip}
            >
              {LIBRARY_THEME_PRESETS.map((theme) => {
                const preview = resolveActiveLibraryPalette(theme.backgroundId, ambience, theme);
                return renderTile({
                  keyId: theme.id,
                  label: theme.label,
                  selected: theme.id === appearance.themePresetId,
                  onPress: () => update({ ...theme, themePresetId: theme.id }),
                  tileWidth: 112,
                  artHeight: 64,
                  art: (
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
                          propId={theme.shelfProps[0]}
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
                  ),
                });
              })}
            </ScrollView>
          ) : null}

          {/* WALL — Clean inline Cor/Textura switch + single compact strip */}
          {category === 'wall' ? (
            <View style={styles.compactStack}>
              <View style={styles.inlineHeader}>
                <View style={styles.inlineSwitchGroup}>
                  {(
                    [
                      ['color', 'Cor'],
                      ['texture', 'Textura'],
                    ] as const
                  ).map(([id, label]) => {
                    const active = wallTab === id;
                    return (
                      <Pressable
                        key={id}
                        accessibilityRole="tab"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          triggerHaptic();
                          setWallTab(id);
                        }}
                        style={({ pressed }) => [styles.inlineSwitchBtn, pressed && styles.pressed]}
                      >
                        <Text
                          style={[
                            styles.inlineSwitchText,
                            { color: active ? ui.accent : ui.muted, fontWeight: active ? '600' : '500' },
                          ]}
                        >
                          {label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: appearance.adaptMode === 'auto' }}
                  accessibilityLabel="Escurecer parede à noite"
                  onPress={() =>
                    update({ adaptMode: appearance.adaptMode === 'auto' ? 'fixed' : 'auto' })
                  }
                  style={({ pressed }) => [styles.inlineToggle, pressed && styles.pressed]}
                >
                  <Ionicons
                    name={appearance.adaptMode === 'auto' ? 'moon' : 'moon-outline'}
                    size={13}
                    color={appearance.adaptMode === 'auto' ? ui.accent : ui.muted}
                    accessible={false}
                  />
                  <Text
                    style={[
                      styles.inlineToggleText,
                      { color: appearance.adaptMode === 'auto' ? ui.accent : ui.muted },
                    ]}
                  >
                    Escurecer à noite
                  </Text>
                </Pressable>
              </View>

              {wallTab === 'color' ? (
                <ScrollView
                  ref={stripRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.swatchStrip}
                >
                  {LIBRARY_PALETTES.map((color) => {
                    const selected = color.id === appearance.backgroundId;
                    return (
                      <Pressable
                        key={color.id}
                        accessibilityRole="button"
                        accessibilityLabel={color.label}
                        accessibilityState={{ selected }}
                        onPress={() => update({ backgroundId: color.id })}
                        style={({ pressed }) => [styles.swatchItem, pressed && styles.pressed]}
                      >
                        <View
                          style={[
                            styles.swatchRing,
                            {
                              borderColor: selected ? ui.accent : ui.border,
                              borderWidth: selected ? 2 : StyleSheet.hairlineWidth,
                            },
                          ]}
                        >
                          <View style={[styles.swatchDot, { backgroundColor: color.swatch }]} />
                          {renderBadge(selected, false, true)}
                        </View>
                        <Text
                          numberOfLines={1}
                          style={[
                            styles.swatchLabel,
                            { color: selected ? ui.text : ui.muted, fontWeight: selected ? '600' : '500' },
                          ]}
                        >
                          {color.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              ) : (
                <ScrollView
                  ref={stripRef}
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.strip}
                >
                  {WALL_SURFACE_EFFECTS.map((effect) =>
                    renderTile({
                      keyId: effect.id,
                      label: getWallpaperEffectLabel(effect.id, sceneAmbience),
                      selected: effect.id === appearance.wallpaperId,
                      onPress: () => update({ wallpaperId: effect.id }),
                      tileWidth: 78,
                      artHeight: 48,
                      art: (
                        <View
                          style={[
                            StyleSheet.absoluteFill,
                            { backgroundColor: appearance.palette.background },
                          ]}
                        >
                          <LibraryWallpaper
                            compact
                            animated={false}
                            effectId={effect.id}
                            ambience={sceneAmbience}
                            isDarkSurface={isDarkSurface}
                            lightsOn={lightsOn}
                            fairyLights={false}
                          />
                        </View>
                      ),
                    }),
                  )}
                </ScrollView>
              )}
            </View>
          ) : null}

          {/* SHELF MATERIAL */}
          {category === 'shelf' ? (
            <ScrollView
              ref={stripRef}
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.strip}
            >
              {SHELF_STYLES.map((style) =>
                renderTile({
                  keyId: style.id,
                  label: style.label,
                  selected: style.id === appearance.shelfStyleId,
                  onPress: () => update({ shelfStyleId: style.id }),
                  tileWidth: 96,
                  artHeight: 54,
                  art: (
                    <BookshelfPlank
                      backgroundId={appearance.backgroundId}
                      shelfStyleId={style.id}
                      size="compact"
                      animated={false}
                      ambience={sceneAmbience}
                      lightingMode={appearance.lightingMode}
                      adaptMode={appearance.adaptMode}
                      style={{ width: '88%' }}
                    />
                  ),
                }),
              )}
            </ScrollView>
          ) : null}

          {/* PROPS */}
          {category === 'props' ? (
            <View style={styles.compactStack}>
              <View style={styles.inlineHeader}>
                <Text style={[styles.inlineCaption, { color: ui.muted }]}>
                  Toque para adicionar · segure na estante para mover
                </Text>
                <Text style={[styles.propsCount, { color: ui.accent }]}>
                  {shelfProps.length}/{MAX_SHELF_PROPS}
                </Text>
              </View>
              <ScrollView
                ref={stripRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.strip}
              >
                {orderedProps.map((prop) => {
                  const locked = !claimed && isGift(prop.id);
                  const active = shelfProps.includes(prop.id);
                  return renderTile({
                    keyId: prop.id,
                    label: prop.label,
                    selected: active,
                    locked,
                    tileWidth: 68,
                    artHeight: 52,
                    onPress: () => {
                      if (locked) {
                        setGiftOpen(true);
                        return;
                      }
                      update({
                        shelfProps: active
                          ? shelfProps.filter((id) => id !== prop.id)
                          : [...shelfProps.slice(1 - MAX_SHELF_PROPS), prop.id],
                      });
                    },
                    art: (
                      <ShelfProp
                        propId={prop.id}
                        size="thumbnail"
                        animated={false}
                        lightsOn={lightsOn}
                        disableInternalPress
                      />
                    ),
                  });
                })}
              </ScrollView>
            </View>
          ) : null}

          {/* AMBIENT LIGHTS */}
          {category === 'lights' ? (
            <View style={styles.lightsPanel}>
              <View style={[styles.lightingBar, { backgroundColor: ui.elevated }]}>
                {LIGHTING_MODES.map((mode) => {
                  const selected = appearance.lightingMode === mode.id;
                  return (
                    <Pressable
                      key={mode.id}
                      accessibilityRole="radio"
                      accessibilityState={{ selected }}
                      onPress={() => update({ lightingMode: mode.id })}
                      style={({ pressed }) => [
                        styles.lightingOption,
                        selected && { backgroundColor: ui.accent },
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name={mode.icon}
                        size={14}
                        color={selected ? ui.onAccent : ui.muted}
                        accessible={false}
                      />
                      <Text
                        numberOfLines={1}
                        style={[
                          styles.lightingLabel,
                          { color: selected ? ui.onAccent : ui.muted, fontWeight: selected ? '600' : '500' },
                        ]}
                      >
                        {mode.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.lightTogglesRow}>
                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: lightsOn }}
                  accessibilityLabel="Luzes acesas"
                  onPress={() => update({ lightsOn: !lightsOn })}
                  style={({ pressed }) => [
                    styles.lightToggleCard,
                    {
                      backgroundColor: lightsOn ? ui.warmActiveBg : ui.elevated,
                      borderColor: lightsOn ? ui.warmActiveText : ui.border,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name={lightsOn ? 'bulb' : 'bulb-outline'}
                    size={15}
                    color={lightsOn ? ui.warmActiveText : ui.muted}
                    accessible={false}
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.lightToggleText,
                      { color: lightsOn ? ui.warmActiveText : ui.muted },
                    ]}
                  >
                    Luzes {lightsOn ? 'acesas' : 'apagadas'}
                  </Text>
                </Pressable>

                <Pressable
                  accessibilityRole="switch"
                  accessibilityState={{ checked: fairyLightsActive }}
                  accessibilityLabel="Pisca-pisca nas prateleiras"
                  onPress={() =>
                    update({
                      fairyLights: !fairyLightsActive,
                      wallpaperId:
                        appearance.wallpaperId === 'fairylights'
                          ? 'vignette'
                          : appearance.wallpaperId,
                    })
                  }
                  style={({ pressed }) => [
                    styles.lightToggleCard,
                    {
                      backgroundColor: fairyLightsActive ? ui.accentSoft : ui.elevated,
                      borderColor: fairyLightsActive ? ui.accent : ui.border,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name={fairyLightsActive ? 'sparkles' : 'sparkles-outline'}
                    size={15}
                    color={fairyLightsActive ? ui.accent : ui.muted}
                    accessible={false}
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.lightToggleText,
                      { color: fairyLightsActive ? ui.accent : ui.muted },
                    ]}
                  >
                    Pisca-pisca
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </Animated.View>
      ) : null}

      {giftOpen ? (
        <ChristmasGiftSheet visible night={isDarkSurface} onClose={() => setGiftOpen(false)} />
      ) : null}
    </>
  );

  const containerPaddingBottom = Math.max(insets.bottom, 14) + 6;

  return (
    <Animated.View
      pointerEvents={dragging ? 'none' : 'auto'}
      entering={FadeInDown.duration(180).reduceMotion(ReduceMotion.System)}
      layout={dockLayoutTransition}
      style={[styles.outerWrap, duckAnimatedStyle]}
    >
      {HAS_LIQUID_GLASS ? (
        <GlassView
          glassEffectStyle="regular"
          tintColor={ui.glassTint}
          colorScheme={isDarkSurface ? 'dark' : 'light'}
          style={[
            styles.sheet,
            {
              borderColor: ui.border,
              paddingBottom: containerPaddingBottom,
            },
          ]}
        >
          {sheetContent}
        </GlassView>
      ) : (
        <View
          style={[
            styles.sheet,
            {
              backgroundColor: ui.surfaceBg,
              borderColor: ui.border,
              paddingBottom: containerPaddingBottom,
            },
          ]}
        >
          {sheetContent}
        </View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
  },
  sheet: {
    width: '100%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderCurve: 'continuous',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    elevation: 14,
    boxShadow: '0px -6px 22px rgba(0, 0, 0, 0.2)',
  },
  topChrome: {
    paddingTop: 6,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  grabberRow: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 4,
  },
  grabber: {
    width: 34,
    height: 3.5,
    borderRadius: 2,
  },
  tabRow: {
    flexDirection: 'row',
    paddingHorizontal: 10,
  },
  tabItem: {
    flex: 1,
    minHeight: 38,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 4,
    gap: 6,
  },
  tabLabel: {
    fontFamily: typography.ui,
    fontSize: 13,
    includeFontPadding: false,
  },
  tabIndicator: {
    width: 24,
    height: 2,
    borderRadius: 1,
  },

  panel: {
    paddingTop: 12,
    paddingBottom: 2,
  },
  strip: {
    paddingHorizontal: 16,
    gap: 10,
  },
  tile: {
    gap: 5,
    alignItems: 'center',
  },
  tileArt: {
    width: '100%',
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tileLabel: {
    fontFamily: typography.ui,
    fontSize: 11.5,
    textAlign: 'center',
    includeFontPadding: false,
  },
  badge: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 17,
    height: 17,
    borderRadius: 8.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeCentered: {
    top: undefined,
    right: undefined,
  },
  scenePreview: {
    width: '100%',
    height: '100%',
    justifyContent: 'flex-end',
    paddingHorizontal: 8,
    paddingBottom: 6,
  },
  sceneObjects: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    gap: 2,
  },

  compactStack: {
    gap: 10,
  },
  inlineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    gap: 10,
  },
  inlineSwitchGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  inlineSwitchBtn: {
    paddingVertical: 2,
  },
  inlineSwitchText: {
    fontFamily: typography.ui,
    fontSize: 13,
    includeFontPadding: false,
  },
  inlineToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 2,
  },
  inlineToggleText: {
    fontFamily: typography.ui,
    fontSize: 12,
    fontWeight: '500',
    includeFontPadding: false,
  },
  inlineCaption: {
    flex: 1,
    fontFamily: typography.ui,
    fontSize: 12,
    includeFontPadding: false,
  },
  propsCount: {
    fontFamily: typography.ui,
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  swatchStrip: {
    paddingHorizontal: 16,
    gap: 12,
  },
  swatchItem: {
    width: 50,
    alignItems: 'center',
    gap: 5,
  },
  swatchRing: {
    width: 40,
    height: 40,
    borderRadius: 20,
    padding: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchDot: {
    width: '100%',
    height: '100%',
    borderRadius: 18,
  },
  swatchLabel: {
    fontFamily: typography.ui,
    fontSize: 11,
    textAlign: 'center',
    includeFontPadding: false,
  },

  lightsPanel: {
    paddingHorizontal: 16,
    gap: 10,
  },
  lightingBar: {
    flexDirection: 'row',
    padding: 3,
    borderRadius: radii.full,
    gap: 3,
  },
  lightingOption: {
    flex: 1,
    minHeight: 36,
    borderRadius: radii.full,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
  },
  lightingLabel: {
    fontFamily: typography.ui,
    fontSize: 12,
    includeFontPadding: false,
  },
  lightTogglesRow: {
    flexDirection: 'row',
    gap: 10,
  },
  lightToggleCard: {
    flex: 1,
    minHeight: 40,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 10,
  },
  lightToggleText: {
    fontFamily: typography.ui,
    fontSize: 12.5,
    fontWeight: '600',
    includeFontPadding: false,
  },
  pressed: controls.buttonPressed,
});
