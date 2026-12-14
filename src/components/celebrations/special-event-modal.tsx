import Ionicons from '@expo/vector-icons/Ionicons';
import {
  Canvas,
  Circle,
  Group,
  Path,
  RadialGradient,
  Rect,
  Skia,
  vec,
} from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { Image, type ImageSource } from 'expo-image';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ShelfProp } from '@/src/components/books/shelf-props';
import {
  getCelebrationWorld,
  resolveWorldTone,
  type WorldTone,
} from '@/src/components/celebrations/theme-worlds';
import { UnlockRevealStage } from '@/src/components/celebrations/unlock-reveal-stage';
import { DECOR_PREVIEWS } from '@/src/components/room/room-decor-assets';
import { STICKER_ASSETS } from '@/src/components/sticker-assets';
import { TransitionModal } from '@/src/components/transition-modal';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
import { decorModel } from '@/src/types/room-decor';
import { hexToRgba } from '@/src/utils/book-details-palette';
import { CHRISTMAS_STICKERS } from '@/src/utils/christmas-rewards';
import { STICKER_PACKS } from '@/src/utils/sticker-rewards';
import type { ShelfPropId } from '@/src/library-palette';

export type SpecialEventRewardItem =
  | { kind: 'decoration'; id: string; label?: string }
  | { kind: 'sticker_pack'; id: string; label?: string }
  | { kind: 'stickers'; ids: readonly string[]; label: string }
  | { kind: 'shelf_prop'; propId: ShelfPropId; label: string }
  | { kind: 'choice_bonus'; count: number; label?: string }
  | { kind: 'custom'; image: ImageSource | number; label: string };

export type SpecialEventConfig = {
  id: string;
  /** Small-caps editorial label in the poster header (e.g. "Evento especial · Natal 2026") */
  eyebrow: string;
  /** Playfair Display title inside the poster header */
  title: string;
  /** Warm concise subtitle inside the poster header */
  subtitle: string;
  /** Thematic world ID from theme-worlds.ts (e.g. 'bosque-de-inverno', 'observatory', 'misterio-a-mesa') */
  worldId: string;
  /** Rewards previewed inside the dialog body */
  items: readonly SpecialEventRewardItem[];
  /** Optional calm note below the showcase */
  note?: string;
  /** 60fps UnlockRevealStage configuration played automatically right after claiming */
  reveal: {
    eyebrow?: string;
    title: string;
    description: string;
    heroImage: ImageSource | number;
    primaryLabel?: string;
    secondaryLabel?: string;
  };
  claimLabel?: string;
  claimedLabel?: string;
  dismissLabel?: string;
};

/**
 * Ready-to-use event templates aligned with Nookly's thematic worlds,
 * useful both as starting points for future campaigns and for __DEV__ previews.
 */
export const SPECIAL_EVENT_PRESETS: Record<'natal-2026' | 'edicao-especial', SpecialEventConfig> = {
  'natal-2026': {
    id: 'natal-2026',
    eyebrow: 'Evento sazonal · Natal',
    title: 'Natal no seu cantinho',
    subtitle: 'Um presente gratuito para decorar sua sala, estante e diário de leitura.',
    worldId: 'bosque-de-inverno',
    items: [
      {
        kind: 'stickers',
        ids: CHRISTMAS_STICKERS.slice(0, 3).map((s) => s.id),
        label: '8 stickers de Natal',
      },
      { kind: 'decoration', id: 'christmas-reading-tree', label: '3 peças 3D da sala' },
      { kind: 'shelf_prop', propId: 'christmas-santa-hat', label: '3 mimos de estante' },
    ],
    note: 'Resgate gratuito para guardar para sempre na sua conta, sem gastar escolhas.',
    claimLabel: 'Resgatar presente gratuito',
    claimedLabel: 'Já resgatado',
    dismissLabel: 'Agora não',
    reveal: {
      eyebrow: 'Evento sazonal · Natal',
      title: 'Natal no seu cantinho',
      description: 'Seus novos stickers, peças da sala e mimos da estante já estão prontos para usar.',
      heroImage: DECOR_PREVIEWS['christmas-snow-globe'],
      primaryLabel: 'Ir para minha sala',
      secondaryLabel: 'Continuar',
    },
  },
  'edicao-especial': {
    id: 'edicao-especial',
    eyebrow: 'Liberação especial · Nookly',
    title: 'Um presente para suas leituras',
    subtitle: 'Celebramos este momento liberando uma edição comemorativa para o seu cantinho.',
    worldId: 'misterio-a-mesa',
    items: [
      { kind: 'decoration', id: 'archive-pocket-watch', label: 'Relógio de bolso' },
      { kind: 'sticker_pack', id: 'jardim-lunar', label: 'Stickers Jardim lunar' },
      { kind: 'choice_bonus', count: 1, label: '+1 escolha livre' },
    ],
    note: 'Disponível por tempo limitado. Uma vez liberado, fica para sempre no seu acervo.',
    claimLabel: 'Receber presente',
    claimedLabel: 'Presente recebido',
    dismissLabel: 'Ver depois',
    reveal: {
      eyebrow: 'Liberação especial',
      title: 'Edição comemorativa',
      description: 'Os itens especiais já foram adicionados ao seu cantinho e ao seu Diário.',
      heroImage: DECOR_PREVIEWS['archive-pocket-watch'],
      primaryLabel: 'Ver no cantinho',
      secondaryLabel: 'Continuar',
    },
  },
};

const HEADER_HEIGHT = 158;
const HEADER_RAYS = 12;

function parseHex(hex: string): [number, number, number] | null {
  const clean = hex.trim();
  if (!/^#[\da-f]{6}$/i.test(clean)) return null;
  return [
    parseInt(clean.slice(1, 3), 16),
    parseInt(clean.slice(3, 5), 16),
    parseInt(clean.slice(5, 7), 16),
  ];
}

function mixHex(a: string, b: string, t: number): string {
  const rgbA = parseHex(a);
  const rgbB = parseHex(b);
  if (!rgbA || !rgbB) return a;
  const clamped = Math.max(0, Math.min(1, t));
  const toHex = (v: number) => Math.round(v).toString(16).padStart(2, '0');
  const r = rgbA[0] + (rgbB[0] - rgbA[0]) * clamped;
  const g = rgbA[1] + (rgbB[1] - rgbA[1]) * clamped;
  const bl = rgbA[2] + (rgbB[2] - rgbA[2]) * clamped;
  return `#${toHex(r)}${toHex(g)}${toHex(bl)}`;
}

function safeRgba(color: string, alpha: number, fallback: string) {
  return /^#[\da-f]{6}$/i.test(color) ? hexToRgba(color, alpha) : fallback;
}

function buildHeaderSunburst(radius: number) {
  const path = Skia.Path.Make();
  const wedge = (Math.PI * 2) / (HEADER_RAYS * 2);
  for (let i = 0; i < HEADER_RAYS; i++) {
    const start = i * wedge * 2 - Math.PI / 2;
    const end = start + wedge;
    path.moveTo(0, 0);
    path.lineTo(Math.cos(start) * radius, Math.sin(start) * radius);
    path.lineTo(Math.cos(end) * radius, Math.sin(end) * radius);
    path.close();
  }
  return path;
}

function buildTinyGlint(size: number) {
  const path = Skia.Path.Make();
  const inner = size * 0.26;
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4 - Math.PI / 2;
    const r = i % 2 === 0 ? size : inner;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) path.moveTo(x, y);
    else path.lineTo(x, y);
  }
  path.close();
  return path;
}

function EventHeaderBackdrop({
  width,
  height,
  tone,
  night,
}: {
  width: number;
  height: number;
  tone: WorldTone;
  night: boolean;
}) {
  const sunburst = useMemo(
    () => buildHeaderSunburst(Math.max(width, height) * 1.1),
    [height, width],
  );
  const glintLg = useMemo(() => buildTinyGlint(6), []);
  const glintSm = useMemo(() => buildTinyGlint(4), []);

  const baseAccent = parseHex(tone.accent) ? tone.accent : '#536149';
  const secondary = parseHex(tone.secondaryAccent) ? tone.secondaryAccent : '#C4923E';
  const deepBg = mixHex(baseAccent, '#17120F', night ? 0.68 : 0.56);
  const glowColor = safeRgba(mixHex(secondary, '#FBE2A4', 0.5), 0.30, 'rgba(245, 210, 140, 0.3)');
  const rayColor = mixHex(secondary, '#F7D994', 0.45);
  const glintColor = mixHex(secondary, '#FAF0D6', 0.65);
  const centerX = width * 0.5;
  const centerY = height * 1.08;

  return (
    <Canvas pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Rect x={0} y={0} width={width} height={height} color={deepBg} />
      <Circle c={vec(centerX, centerY)} r={Math.max(width * 0.65, 220)}>
        <RadialGradient
          c={vec(centerX, centerY)}
          r={Math.max(width * 0.65, 220)}
          colors={[glowColor, 'rgba(0,0,0,0)']}
          positions={[0, 1]}
        />
      </Circle>
      <Group transform={[{ translateX: centerX }, { translateY: centerY }]} opacity={0.14}>
        <Path path={sunburst} color={rayColor} />
      </Group>
      <Group transform={[{ translateX: width - 54 }, { translateY: 66 }]} opacity={0.44}>
        <Path path={glintLg} color={glintColor} />
      </Group>
      <Group transform={[{ translateX: width - 82 }, { translateY: 44 }]} opacity={0.30}>
        <Path path={glintSm} color={glintColor} />
      </Group>
    </Canvas>
  );
}

function EventItemPreview({
  item,
  accent,
  softBg,
}: {
  item: SpecialEventRewardItem;
  accent: string;
  softBg: string;
}) {
  if (item.kind === 'decoration') {
    const src = DECOR_PREVIEWS[item.id];
    return src ? (
      <Image source={src} contentFit="contain" style={styles.itemImage} accessible={false} />
    ) : null;
  }
  if (item.kind === 'sticker_pack') {
    const pack = STICKER_PACKS.find((p) => p.id === item.id);
    const stickers = (pack?.stickers ?? []).slice(0, 3);
    return (
      <View style={styles.stickerCluster}>
        {stickers.map((s, idx) => {
          const src = STICKER_ASSETS[s.id];
          if (!src) return null;
          return (
            <Image
              key={s.id}
              source={src}
              contentFit="contain"
              style={[
                styles.stickerImg,
                idx === 1 && styles.stickerCenter,
              ]}
              accessible={false}
            />
          );
        })}
      </View>
    );
  }
  if (item.kind === 'stickers') {
    return (
      <View style={styles.stickerCluster}>
        {item.ids.slice(0, 3).map((id, idx) => {
          const src = STICKER_ASSETS[id];
          if (!src) return null;
          return (
            <Image
              key={id}
              source={src}
              contentFit="contain"
              style={[
                styles.stickerImg,
                idx === 1 && styles.stickerCenter,
              ]}
              accessible={false}
            />
          );
        })}
      </View>
    );
  }
  if (item.kind === 'shelf_prop') {
    return (
      <View style={styles.propWrap}>
        <ShelfProp propId={item.propId} size="preview" animated={false} />
      </View>
    );
  }
  if (item.kind === 'choice_bonus') {
    return (
      <View style={[styles.bonusCircle, { backgroundColor: softBg }]}>
        <Ionicons name="ticket-outline" size={26} color={accent} accessible={false} />
      </View>
    );
  }
  return (
    <Image source={item.image} contentFit="contain" style={styles.itemImage} accessible={false} />
  );
}

function resolveItemLabel(item: SpecialEventRewardItem): string {
  if (item.kind === 'decoration') return item.label ?? decorModel(item.id)?.name ?? 'Peça 3D';
  if (item.kind === 'sticker_pack') {
    return item.label ?? STICKER_PACKS.find((p) => p.id === item.id)?.name ?? 'Stickers';
  }
  if (item.kind === 'choice_bonus') {
    return item.label ?? (item.count === 1 ? '+1 escolha livre' : `+${item.count} escolhas livres`);
  }
  return item.label;
}

export function SpecialEventModal({
  visible,
  event,
  isNight,
  claimed = false,
  busy = false,
  error,
  onClaim,
  onRevealPrimary,
  onClose,
}: {
  visible: boolean;
  event?: SpecialEventConfig;
  isNight: boolean;
  claimed?: boolean;
  busy?: boolean;
  error?: string;
  /** Return true (or resolve true) to close the dialog and trigger the 60fps reveal animation */
  onClaim?: () => Promise<boolean> | boolean;
  onRevealPrimary?: () => void;
  onClose: () => void;
}) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const reducedMotion = useReducedMotion();

  const [headerWidth, setHeaderWidth] = useState(() => Math.min(windowWidth - 32, 396));
  const [revealingEvent, setRevealingEvent] = useState<SpecialEventConfig>();
  const pendingRevealRef = useRef<SpecialEventConfig | undefined>(undefined);
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const cardScale = useSharedValue(reducedMotion ? 1 : 0.92);
  const cardOpacity = useSharedValue(reducedMotion ? 1 : 0);

  const dialogVisible = Boolean(visible && event);

  const tone = useMemo(
    () => resolveWorldTone(getCelebrationWorld(event?.worldId ?? 'teahouse'), isNight),
    [event?.worldId, isNight],
  );
  const revealTone = useMemo(
    () => resolveWorldTone(getCelebrationWorld(revealingEvent?.worldId ?? 'teahouse'), isNight),
    [isNight, revealingEvent?.worldId],
  );

  const flushPendingReveal = useCallback(() => {
    const next = pendingRevealRef.current;
    if (!next) return;
    pendingRevealRef.current = undefined;
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }
    setRevealingEvent(next);
  }, []);

  useEffect(() => {
    return () => {
      if (fallbackTimerRef.current) clearTimeout(fallbackTimerRef.current);
    };
  }, []);

  // Android safe handoff once dialog closes
  useEffect(() => {
    if (dialogVisible || Platform.OS === 'ios' || !pendingRevealRef.current) return;
    const frame = requestAnimationFrame(flushPendingReveal);
    return () => cancelAnimationFrame(frame);
  }, [dialogVisible, flushPendingReveal]);

  useEffect(() => {
    if (!dialogVisible) return;
    if (reducedMotion) {
      cardScale.set(1);
      cardOpacity.set(1);
      return;
    }
    cardScale.set(0.92);
    cardOpacity.set(0);
    cardOpacity.set(withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) }));
    cardScale.set(
      withSpring(1, {
        damping: 16,
        stiffness: 220,
        mass: 0.78,
        reduceMotion: ReduceMotion.System,
      }),
    );
  }, [cardOpacity, cardScale, dialogVisible, reducedMotion]);

  const cardAnimatedStyle = useAnimatedStyle(() => ({
    opacity: cardOpacity.get(),
    transform: [
      { scale: cardScale.get() },
      { translateY: (1 - cardOpacity.get()) * 16 },
    ],
  }));

  const surface = isNight ? darkTheme.surface : colors.paper;
  const softFill = isNight ? darkTheme.surfaceElevated : colors.softFill;
  const border = isNight ? darkTheme.border : colors.line;
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const dangerColor = isNight ? darkTheme.danger : colors.danger;

  const handlePrimaryPress = async () => {
    if (!event || busy) return;
    if (claimed) {
      onClose();
      return;
    }
    if (Platform.OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    const ok = onClaim ? await onClaim() : true;
    if (!ok) return;

    pendingRevealRef.current = event;
    onClose();
    if (Platform.OS === 'ios') {
      fallbackTimerRef.current = setTimeout(flushPendingReveal, 420);
    }
  };

  return (
    <>
      <TransitionModal
        transparent
        visible={dialogVisible}
        onRequestClose={() => {
          if (!busy) onClose();
        }}
        onDismiss={flushPendingReveal}
        statusBarTranslucent
      >
        <View style={styles.overlay} accessibilityViewIsModal>
          <Pressable
            accessible={false}
            onPress={() => {
              if (!busy) onClose();
            }}
            style={StyleSheet.absoluteFill}
          />

          {event ? (
            <Animated.View
              style={[
                styles.dialogCard,
                {
                  backgroundColor: surface,
                  borderColor: border,
                  maxHeight: windowHeight * 0.88,
                },
                cardAnimatedStyle,
              ]}
            >
              {/* Bespoke Skia Poster Header (aligned with MilestoneRewardModal) */}
              <View
                style={styles.posterHeader}
                onLayout={(e) => {
                  const nextW = Math.round(e.nativeEvent.layout.width);
                  if (nextW > 0 && nextW !== headerWidth) setHeaderWidth(nextW);
                }}
              >
                <EventHeaderBackdrop
                  width={headerWidth}
                  height={HEADER_HEIGHT}
                  tone={tone}
                  night={isNight}
                />

                <View style={styles.headerTopRow}>
                  <Text style={styles.stampText}>{event.eyebrow.toUpperCase()}</Text>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Fechar"
                    disabled={busy}
                    hitSlop={10}
                    onPress={onClose}
                    style={({ pressed }) => [styles.closeBtn, pressed && controls.buttonPressed]}
                  >
                    <Ionicons name="close" size={18} color="#FAF3E7" accessible={false} />
                  </Pressable>
                </View>

                <View style={styles.headerCopy}>
                  <Text accessibilityRole="header" style={styles.headerTitle}>
                    {event.title}
                  </Text>
                  <Text style={styles.headerSubtitle}>{event.subtitle}</Text>
                </View>
              </View>

              <ScrollView
                bounces={false}
                showsVerticalScrollIndicator={false}
                contentContainerStyle={styles.dialogBody}
              >
                {/* Open bare-artwork reward showcase */}
                <View style={styles.itemsRow}>
                  {event.items.map((item, idx) => (
                    <View key={`${event.id}-item-${idx}`} style={styles.itemSlot}>
                      <View style={styles.itemArtWrap}>
                        <EventItemPreview item={item} accent={tone.accent} softBg={softFill} />
                      </View>
                      <Text numberOfLines={2} style={[styles.itemLabel, { color: ink }]}>
                        {resolveItemLabel(item)}
                      </Text>
                    </View>
                  ))}
                </View>

                {event.note ? (
                  <Text style={[styles.note, { color: muted }]}>{event.note}</Text>
                ) : null}

                {error ? (
                  <Text accessibilityRole="alert" style={[styles.errorText, { color: dangerColor }]}>
                    {error}
                  </Text>
                ) : null}

                <View style={styles.dialogFooter}>
                  <Pressable
                    accessibilityRole="button"
                    disabled={busy}
                    onPress={() => void handlePrimaryPress()}
                    style={({ pressed }) => [
                      styles.confirmButton,
                      { backgroundColor: tone.actionBg },
                      busy && controls.buttonDisabled,
                      pressed && !busy && controls.buttonPressed,
                    ]}
                  >
                    {busy ? (
                      <ActivityIndicator color={tone.actionText} />
                    ) : (
                      <Text
                        numberOfLines={1}
                        style={[styles.confirmLabel, { color: tone.actionText }]}
                      >
                        {claimed
                          ? (event.claimedLabel ?? 'Continuar')
                          : (event.claimLabel ?? 'Resgatar presente')}
                      </Text>
                    )}
                  </Pressable>

                  {!claimed ? (
                    <Pressable
                      accessibilityRole="button"
                      disabled={busy}
                      onPress={onClose}
                      style={({ pressed }) => [styles.laterButton, pressed && controls.buttonPressed]}
                    >
                      <Text style={[styles.laterLabel, { color: muted }]}>
                        {event.dismissLabel ?? 'Agora não'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </ScrollView>
            </Animated.View>
          ) : null}
        </View>
      </TransitionModal>

      {/* Unified 60fps Reveal Animation right after claiming */}
      <TransitionModal
        visible={Boolean(revealingEvent)}
        onRequestClose={() => setRevealingEvent(undefined)}
      >
        <SafeAreaProvider>
          {revealingEvent ? (
            <UnlockRevealStage
              tone={revealTone}
              isNight={isNight}
              eyebrow={revealingEvent.reveal.eyebrow ?? revealingEvent.eyebrow}
              title={revealingEvent.reveal.title}
              description={revealingEvent.reveal.description}
              heroImage={revealingEvent.reveal.heroImage}
              onClose={() => setRevealingEvent(undefined)}
              primaryAction={{
                label:
                  onRevealPrimary && revealingEvent.reveal.primaryLabel
                    ? revealingEvent.reveal.primaryLabel
                    : 'Continuar',
                onPress: () => {
                  setRevealingEvent(undefined);
                  onRevealPrimary?.();
                },
              }}
              secondaryAction={
                onRevealPrimary
                  ? {
                      label: revealingEvent.reveal.secondaryLabel ?? 'Continuar',
                      onPress: () => setRevealingEvent(undefined),
                    }
                  : undefined
              }
            />
          ) : null}
        </SafeAreaProvider>
      </TransitionModal>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 24,
    backgroundColor: 'rgba(18, 15, 13, 0.64)',
  },
  dialogCard: {
    width: '100%',
    maxWidth: 404,
    borderRadius: 30,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    boxShadow: '0px 22px 48px rgba(0, 0, 0, 0.34)',
  },
  posterHeader: {
    minHeight: HEADER_HEIGHT,
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 20,
    justifyContent: 'space-between',
    gap: 14,
    overflow: 'hidden',
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  stampText: {
    color: '#EAD5A2',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: 'rgba(250, 243, 231, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCopy: {
    gap: 5,
  },
  headerTitle: {
    fontFamily: typography.editorial,
    fontSize: 27,
    lineHeight: 33,
    color: '#FAF3E7',
  },
  headerSubtitle: {
    fontSize: 14,
    lineHeight: 20,
    color: 'rgba(250, 243, 231, 0.84)',
  },
  dialogBody: {
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 20,
    gap: 16,
  },
  itemsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-evenly',
    gap: 12,
  },
  itemSlot: {
    width: '30%',
    minWidth: 96,
    alignItems: 'center',
    gap: 8,
  },
  itemArtWrap: {
    height: 76,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemImage: {
    width: 74,
    height: 74,
  },
  stickerCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickerImg: {
    width: 42,
    height: 42,
    marginHorizontal: -8,
  },
  stickerCenter: {
    width: 50,
    height: 50,
    zIndex: 2,
    transform: [{ translateY: -3 }],
  },
  propWrap: {
    transform: [{ scale: 0.9 }],
  },
  bonusCircle: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 16,
    textAlign: 'center',
  },
  note: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    paddingHorizontal: 6,
  },
  errorText: {
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
  },
  dialogFooter: {
    marginTop: 2,
    gap: 6,
  },
  confirmButton: {
    minHeight: 52,
    borderRadius: radii.full,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmLabel: {
    fontSize: 15.5,
    fontWeight: '600',
  },
  laterButton: {
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
  },
  laterLabel: {
    fontSize: 14.5,
    fontWeight: '500',
  },
});
