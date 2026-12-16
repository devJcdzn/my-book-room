import { SegmentedTabs } from '@/src/components/segmented-tabs';
import type { BookPosition } from '@/src/store/library-store';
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
  type BoxShadowValue,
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
import { resolveAmbience } from '@/src/types/ambience';
import { hexToRgba } from '@/src/utils/book-details-palette';
import { CHRISTMAS_LIBRARY_PROPS, hasChristmasGift } from '@/src/utils/christmas-rewards';
import { ShelfProp } from './shelf-props';

type CategoryId = 'order' | 'themes' | 'wall' | 'shelf' | 'props' | 'lights';

const CATEGORIES: readonly { id: CategoryId; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { id: 'themes', label: 'Temas', icon: 'albums-outline' },
  { id: 'order', label: 'Organização', icon: 'swap-vertical-outline' },
  { id: 'wall', label: 'Parede', icon: 'color-fill-outline' },
  { id: 'shelf', label: 'Estante', icon: 'layers-outline' },
  { id: 'props', label: 'Mimos', icon: 'leaf-outline' },
  { id: 'lights', label: 'Luzes', icon: 'bulb-outline' },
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
  position,
  onPosition,
  onSort,
  sortLabel,
}: {
  position: BookPosition;
  onPosition: (position: BookPosition) => void;
  onSort?: () => void;
  sortLabel: string;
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
  const ambience = resolveAmbience(useLibraryStore((state) => state.ambienceMode));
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

  const pillShadows = useCallback(
    (active: boolean): BoxShadowValue[] => [
      {
        offsetX: 0,
        offsetY: 1,
        blurRadius: 0,
        color: active
          ? 'rgba(255, 255, 255, 0.22)'
          : isDarkSurface
            ? 'rgba(255, 255, 255, 0.10)'
            : 'rgba(255, 255, 255, 0.56)',
        inset: true,
      },
      {
        offsetX: 0,
        offsetY: -1.5,
        blurRadius: 0,
        color: active
          ? 'rgba(0, 0, 0, 0.24)'
          : isDarkSurface
            ? 'rgba(0, 0, 0, 0.34)'
            : 'rgba(50, 37, 31, 0.12)',
        inset: true,
      },
    ],
    [isDarkSurface],
  );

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
            boxShadow: [
              {
                offsetX: 0,
                offsetY: 1,
                blurRadius: 0,
                color: isDarkSurface ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.45)',
                inset: true,
              },
              {
                offsetX: 0,
                offsetY: -1.5,
                blurRadius: 0,
                color: isDarkSurface ? 'rgba(0, 0, 0, 0.30)' : 'rgba(50, 37, 31, 0.10)',
                inset: true,
              },
            ],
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
      {/* Swipeable top bar: grabber + collapse toggle + roomy tactile category pills */}
      <GestureDetector gesture={sheetSwipe}>
        <View style={[styles.topChrome, { borderBottomColor: ui.border }]}>
          <View style={styles.grabberBar}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={collapsed ? 'Expandir painel de aparência' : 'Recolher painel de aparência'}
              onPress={() => setCollapsedWithFeedback(!collapsed)}
              hitSlop={10}
              style={styles.grabberRow}
            >
              <View style={[styles.grabber, { backgroundColor: ui.grabber }]} />
            </Pressable>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={collapsed ? 'Expandir painel' : 'Recolher painel'}
              onPress={() => setCollapsedWithFeedback(!collapsed)}
              hitSlop={8}
              style={({ pressed }) => [
                styles.collapseButton,
                { backgroundColor: ui.elevated, borderColor: ui.border },
                pressed && styles.pressed,
              ]}
            >
              <Ionicons
                name={collapsed ? 'chevron-up' : 'chevron-down'}
                size={16}
                color={ui.muted}
                accessible={false}
              />
            </Pressable>
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.categoryStrip}
          >
            {CATEGORIES.map((item) => {
              const selected = !collapsed && category === item.id;
              return (
                <Pressable
                  key={item.id}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                  onPress={() => handleCategoryPress(item.id)}
                  style={({ pressed }) => [
                    styles.categoryPill,
                    {
                      backgroundColor: selected ? ui.accent : ui.elevated,
                      borderColor: selected ? 'rgba(255, 255, 255, 0.16)' : ui.border,
                      boxShadow: pillShadows(selected),
                    },
                    pressed && styles.pillPressed,
                  ]}
                >
                  <Ionicons
                    name={item.icon}
                    size={15}
                    color={selected ? ui.onAccent : ui.muted}
                    accessible={false}
                  />
                  <Text
                    numberOfLines={1}
                    style={[
                      styles.categoryPillLabel,
                      { color: selected ? ui.onAccent : ui.text, fontWeight: selected ? '600' : '500' },
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </GestureDetector>

      {/* Spacious single-row panel per category */}
      {!collapsed ? (
        <Animated.View
          key={category === 'wall' ? `wall-${wallTab}` : category}
          entering={FadeIn.duration(110).reduceMotion(ReduceMotion.System)}
          style={styles.panel}
        >
          {category === 'order' && (
            <View style={{ paddingHorizontal: 18, gap: 10 }}>
              <Text accessibilityRole="header" style={{ fontFamily: typography.editorial, fontSize: 20, color: ui.text }}>
                Novos livros
              </Text>
              <SegmentedTabs
                items={[{ id: 'top', label: 'No topo' }, { id: 'bottom', label: 'No final' }]}
                selected={position}
                onSelect={onPosition}
                isNight={isDarkSurface}
                accentColor={ui.accent}
                borderColor={ui.border}
                mutedColor={ui.muted}
              />
              <Text style={{ color: ui.muted, fontSize: 14 }}>A ordem atual só muda se você reordenar.</Text>
              <Pressable
                accessibilityRole="button"
                accessibilityState={{ disabled: !onSort }}
                disabled={!onSort}
                onPress={onSort}
                style={({ pressed }) => [styles.sortRow, { borderTopColor: ui.border, opacity: !onSort ? 0.5 : pressed ? 0.75 : 1 }]}
              >
                <Ionicons name="swap-vertical-outline" size={21} color={ui.accent} />
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ color: ui.text, fontSize: 16, fontWeight: '600' }}>{sortLabel}</Text>
                  <Text style={{ color: ui.muted, fontSize: 14 }}>{position === 'top' ? 'Mais recentes primeiro' : 'Mais antigos primeiro'}</Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={ui.muted} />
              </Pressable>
            </View>
          )}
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
                  tileWidth: 132,
                  artHeight: 82,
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
                              height: [26, 34, 30][index],
                              borderRadius: 2,
                              width: 9,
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

          {/* WALL — Segmented Cor/Textura control + night toggle + roomy swatches/tiles */}
          {category === 'wall' ? (
            <View style={styles.compactStack}>
              <View style={styles.inlineHeader}>
                <View style={[styles.inlineSegmented, { backgroundColor: ui.elevated, borderColor: ui.border }]}>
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
                        style={({ pressed }) => [
                          styles.inlineSegmentBtn,
                          active && { backgroundColor: ui.accent },
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.inlineSwitchText,
                            { color: active ? ui.onAccent : ui.muted, fontWeight: active ? '600' : '500' },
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
                  style={({ pressed }) => [
                    styles.inlineTogglePill,
                    {
                      backgroundColor: appearance.adaptMode === 'auto' ? ui.accentSoft : ui.elevated,
                      borderColor: appearance.adaptMode === 'auto' ? ui.accent : ui.border,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons
                    name={appearance.adaptMode === 'auto' ? 'moon' : 'moon-outline'}
                    size={14}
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
                      tileWidth: 96,
                      artHeight: 62,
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
                  tileWidth: 118,
                  artHeight: 68,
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
                <View style={[styles.propsCountBadge, { backgroundColor: ui.accentSoft }]}>
                  <Text style={[styles.propsCount, { color: ui.accent }]}>
                    {shelfProps.length}/{MAX_SHELF_PROPS}
                  </Text>
                </View>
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
                    tileWidth: 84,
                    artHeight: 66,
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
              <View style={[styles.lightingBar, { backgroundColor: ui.elevated, borderColor: ui.border }]}>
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
                        selected && { backgroundColor: ui.accent, boxShadow: pillShadows(true) },
                        pressed && styles.pressed,
                      ]}
                    >
                      <Ionicons
                        name={mode.icon}
                        size={15}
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
                      boxShadow: pillShadows(false),
                    },
                    pressed && styles.pillPressed,
                  ]}
                >
                  <View
                    style={[
                      styles.lightToggleBadge,
                      {
                        backgroundColor: lightsOn
                          ? (isDarkSurface ? 'rgba(255, 217, 142, 0.16)' : 'rgba(140, 92, 20, 0.14)')
                          : ui.surfaceBg,
                      },
                    ]}
                  >
                    <Ionicons
                      name={lightsOn ? 'bulb' : 'bulb-outline'}
                      size={17}
                      color={lightsOn ? ui.warmActiveText : ui.muted}
                      accessible={false}
                    />
                  </View>
                  <View style={styles.lightToggleCopy}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.lightToggleTitle,
                        { color: lightsOn ? ui.warmActiveText : ui.text },
                      ]}
                    >
                      Luzes
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.lightToggleSub,
                        { color: lightsOn ? ui.warmActiveText : ui.muted },
                      ]}
                    >
                      {lightsOn ? 'Acesas' : 'Apagadas'}
                    </Text>
                  </View>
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
                      boxShadow: pillShadows(false),
                    },
                    pressed && styles.pillPressed,
                  ]}
                >
                  <View
                    style={[
                      styles.lightToggleBadge,
                      { backgroundColor: fairyLightsActive ? ui.accent : ui.surfaceBg },
                    ]}
                  >
                    <Ionicons
                      name={fairyLightsActive ? 'star' : 'star-outline'}
                      size={16}
                      color={fairyLightsActive ? ui.onAccent : ui.muted}
                      accessible={false}
                    />
                  </View>
                  <View style={styles.lightToggleCopy}>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.lightToggleTitle,
                        { color: fairyLightsActive ? ui.accent : ui.text },
                      ]}
                    >
                      Pisca-pisca
                    </Text>
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.lightToggleSub,
                        { color: fairyLightsActive ? ui.accent : ui.muted },
                      ]}
                    >
                      {fairyLightsActive ? 'Ligado' : 'Desligado'}
                    </Text>
                  </View>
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

  const containerPaddingBottom = Math.max(insets.bottom, 16) + 8;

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
    paddingTop: 8,
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  grabberBar: {
    width: '100%',
    minHeight: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  grabberRow: {
    width: '60%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  grabber: {
    width: 36,
    height: 4,
    borderRadius: 2,
  },
  collapseButton: {
    position: 'absolute',
    right: 16,
    width: 32,
    height: 32,
    borderRadius: 10,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryStrip: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    gap: 8,
    flexDirection: 'row',
    alignItems: 'center',
  },
  categoryPill: {
    minHeight: 40,
    paddingHorizontal: 13,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  categoryPillLabel: {
    fontFamily: typography.ui,
    fontSize: 13.5,
    includeFontPadding: false,
  },
  pillPressed: { opacity: 0.88, transform: [{ translateY: 1 }] },

  sortRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56,
    paddingVertical: 10, borderTopWidth: StyleSheet.hairlineWidth,
  },
  panel: {
    paddingTop: 16,
    paddingBottom: 6,
  },
  strip: {
    paddingHorizontal: 16,
    gap: 12,
  },
  tile: {
    gap: 6,
    alignItems: 'center',
  },
  tileArt: {
    width: '100%',
    borderRadius: 16,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  tileLabel: {
    fontFamily: typography.ui,
    fontSize: 12.5,
    textAlign: 'center',
    includeFontPadding: false,
  },
  badge: {
    position: 'absolute',
    top: 5,
    right: 5,
    width: 18,
    height: 18,
    borderRadius: 9,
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
    paddingHorizontal: 10,
    paddingBottom: 7,
  },
  sceneObjects: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'flex-end',
    gap: 3,
  },

  compactStack: {
    gap: 12,
  },
  inlineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    gap: 10,
  },
  inlineSegmented: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 3,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 3,
  },
  inlineSegmentBtn: {
    minHeight: 32,
    paddingHorizontal: 12,
    borderRadius: 9,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inlineSwitchText: {
    fontFamily: typography.ui,
    fontSize: 13,
    includeFontPadding: false,
  },
  inlineTogglePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  inlineToggleText: {
    fontFamily: typography.ui,
    fontSize: 12.5,
    fontWeight: '600',
    includeFontPadding: false,
  },
  inlineCaption: {
    flex: 1,
    fontFamily: typography.ui,
    fontSize: 12.5,
    includeFontPadding: false,
  },
  propsCountBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  propsCount: {
    fontFamily: typography.ui,
    fontSize: 12,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
    includeFontPadding: false,
  },
  swatchStrip: {
    paddingHorizontal: 16,
    gap: 12,
  },
  swatchItem: {
    width: 60,
    alignItems: 'center',
    gap: 6,
  },
  swatchRing: {
    width: 52,
    height: 52,
    borderRadius: 26,
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchDot: {
    width: '100%',
    height: '100%',
    borderRadius: 24,
  },
  swatchLabel: {
    fontFamily: typography.ui,
    fontSize: 12,
    textAlign: 'center',
    includeFontPadding: false,
  },

  lightsPanel: {
    paddingHorizontal: 16,
    gap: 12,
  },
  lightingBar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  lightingOption: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingHorizontal: 6,
  },
  lightingLabel: {
    fontFamily: typography.ui,
    fontSize: 12.5,
    includeFontPadding: false,
  },
  lightTogglesRow: {
    flexDirection: 'row',
    gap: 12,
  },
  lightToggleCard: {
    flex: 1,
    minHeight: 58,
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  lightToggleBadge: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  lightToggleCopy: {
    flex: 1,
    gap: 1,
  },
  lightToggleTitle: {
    fontFamily: typography.ui,
    fontSize: 13.5,
    fontWeight: '600',
    includeFontPadding: false,
  },
  lightToggleSub: {
    fontFamily: typography.ui,
    fontSize: 11.5,
    fontWeight: '500',
    includeFontPadding: false,
  },
  pressed: controls.buttonPressed,
});
