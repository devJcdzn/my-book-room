import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image, type ImageSource } from 'expo-image';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, { useReducedMotion } from 'react-native-reanimated';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { ShelfProp } from '@/src/components/books/shelf-props';
import {
  DialogInlineError,
  ExLibrisPosterBackdrop,
  safeRgba,
  TactileCloseButton,
  useDialogCardEntrance,
} from '@/src/components/celebrations/event-dialog-chrome';
import {
  getCelebrationWorld,
  resolveWorldTone,
} from '@/src/components/celebrations/theme-worlds';
import { UnlockRevealStage } from '@/src/components/celebrations/unlock-reveal-stage';
import { PrimaryButton } from '@/src/components/primary-button';
import { DECOR_PREVIEWS } from '@/src/components/room/room-decor-assets';
import { STICKER_ASSETS } from '@/src/components/sticker-assets';
import { TactileCard, tactileReliefStyle } from '@/src/components/tactile-card';
import { TransitionModal } from '@/src/components/transition-modal';
import type { ShelfPropId } from '@/src/library-palette';
import { controls, typography } from '@/src/theme';
import { decorModel } from '@/src/types/room-decor';
import { CHRISTMAS_STICKERS } from '@/src/utils/christmas-rewards';
import { STICKER_PACKS } from '@/src/utils/sticker-rewards';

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

function EventItemPreview({
  item,
  accent,
  selectionBg,
  border,
  isNight,
  solo,
}: {
  item: SpecialEventRewardItem;
  accent: string;
  selectionBg: string;
  border: string;
  isNight: boolean;
  solo?: boolean;
}) {
  const imageStyle = solo ? styles.itemImageSolo : styles.itemImage;

  if (item.kind === 'decoration') {
    const src = DECOR_PREVIEWS[item.id];
    return src ? <Image source={src} contentFit="contain" style={imageStyle} accessible={false} /> : null;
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
              style={[styles.stickerImg, idx === 1 && styles.stickerCenter]}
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
              style={[styles.stickerImg, idx === 1 && styles.stickerCenter]}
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
      <View
        style={[
          styles.bonusSquircle,
          { backgroundColor: selectionBg },
          tactileReliefStyle(isNight, { borderColor: border, compact: true }),
        ]}
      >
        <Ionicons name="ticket-outline" size={24} color={accent} accessible={false} />
      </View>
    );
  }
  return <Image source={item.image} contentFit="contain" style={imageStyle} accessible={false} />;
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
  isNight: nightProp,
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
  const { colors, darkTheme, isNight: appNight } = useAppTheme();
  const isNight = nightProp ?? appNight;
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const reducedMotion = Boolean(useReducedMotion());

  const [headerSize, setHeaderSize] = useState(() => ({
    width: Math.min(windowWidth - 32, 404),
    height: 176,
  }));
  const [revealingEvent, setRevealingEvent] = useState<SpecialEventConfig>();
  const pendingRevealRef = useRef<SpecialEventConfig | undefined>(undefined);
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dialogVisible = Boolean(visible && event);
  const { cardAnimatedStyle, backdropAnimatedStyle } = useDialogCardEntrance(
    dialogVisible,
    reducedMotion,
  );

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

  const surface = isNight ? darkTheme.surface : colors.paper;
  const softFill = isNight ? darkTheme.surfaceElevated : colors.softFill;
  const border = isNight ? darkTheme.border : colors.line;
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const glowColor = safeRgba(
    tone.secondaryAccent || tone.accent,
    isNight ? 0.16 : 0.13,
    tone.glow,
  );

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

  const itemCount = event?.items.length ?? 0;
  const gridMode = itemCount === 1 ? 'solo' : itemCount === 2 ? 'pair' : itemCount === 3 ? 'trio' : 'many';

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
        <Animated.View style={[styles.overlay, backdropAnimatedStyle]} accessibilityViewIsModal>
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
                tactileReliefStyle(isNight, { borderColor: border, flatShadow: true }),
                {
                  backgroundColor: surface,
                  maxHeight: windowHeight * 0.88,
                },
                cardAnimatedStyle,
              ]}
            >
              {/* Reactive Ex-Libris Skia Poster Header (never clips multi-line titles) */}
              <View
                style={styles.posterHeader}
                onLayout={(e) => {
                  const nextW = Math.round(e.nativeEvent.layout.width);
                  const nextH = Math.round(e.nativeEvent.layout.height);
                  if (
                    nextW > 0 &&
                    nextH > 0 &&
                    (nextW !== headerSize.width || nextH !== headerSize.height)
                  ) {
                    setHeaderSize({ width: nextW, height: nextH });
                  }
                }}
              >
                <ExLibrisPosterBackdrop
                  width={headerSize.width}
                  height={headerSize.height}
                  tone={tone}
                  isNight={isNight}
                  reducedMotion={reducedMotion}
                />

                <View style={styles.headerTopRow}>
                  <Text style={styles.stampText}>{event.eyebrow.toUpperCase()}</Text>
                  <TactileCloseButton
                    variant="poster"
                    isNight={isNight}
                    disabled={busy}
                    onPress={onClose}
                  />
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
                {/* Adaptive Tactile Pedestal Showcase */}
                <View style={[styles.itemsGrid, gridMode === 'trio' && styles.itemsTrio]}>
                  {event.items.map((item, idx) => (
                    <TactileCard
                      key={`${event.id}-item-${idx}`}
                      compact
                      isNight={isNight}
                      radius={18}
                      backgroundColor={softFill}
                      borderColor={border}
                      style={[
                        styles.itemCard,
                        gridMode === 'solo' && styles.itemCardSolo,
                        gridMode === 'pair' && styles.itemCardPair,
                        gridMode === 'trio' && styles.itemCardTrio,
                        gridMode === 'many' && styles.itemCardMany,
                      ]}
                    >
                      <View
                        style={[
                          styles.itemArtWrap,
                          gridMode === 'solo' && styles.itemArtWrapSolo,
                        ]}
                      >
                        <View
                          pointerEvents="none"
                          style={[
                            styles.itemHalo,
                            gridMode === 'solo' && styles.itemHaloSolo,
                            { backgroundColor: glowColor },
                          ]}
                        />
                        <EventItemPreview
                          item={item}
                          accent={tone.accent}
                          selectionBg={tone.selectionBg}
                          border={border}
                          isNight={isNight}
                          solo={gridMode === 'solo'}
                        />
                      </View>
                      <Text
                        numberOfLines={2}
                        style={[
                          styles.itemLabel,
                          gridMode === 'solo' && styles.itemLabelSolo,
                          { color: ink },
                        ]}
                      >
                        {resolveItemLabel(item)}
                      </Text>
                    </TactileCard>
                  ))}
                </View>

                {event.note ? (
                  <Text style={[styles.note, { color: muted }]}>{event.note}</Text>
                ) : null}

                {error ? <DialogInlineError message={error} isNight={isNight} /> : null}

                <View style={styles.dialogFooter}>
                  <PrimaryButton
                    label={
                      claimed
                        ? (event.claimedLabel ?? 'Continuar')
                        : (event.claimLabel ?? 'Resgatar presente')
                    }
                    loading={busy}
                    disabled={busy}
                    backgroundColor={tone.actionBg}
                    textColor={tone.actionText}
                    isNight={isNight}
                    onPress={() => void handlePrimaryPress()}
                  />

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
        </Animated.View>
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
    backgroundColor: 'rgba(18, 15, 13, 0.62)',
  },
  dialogCard: {
    width: '100%',
    maxWidth: 404,
    borderRadius: 28,
    boxShadow: '0px 24px 54px rgba(0, 0, 0, 0.34)',
  },
  posterHeader: {
    minHeight: 168,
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
    gap: 12,
  },
  stampText: {
    flex: 1,
    color: '#EAD5A2',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.1,
  },
  headerCopy: {
    gap: 6,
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
    color: 'rgba(250, 243, 231, 0.86)',
  },
  dialogBody: {
    paddingHorizontal: 18,
    paddingTop: 18,
    paddingBottom: 18,
    gap: 14,
  },
  itemsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  itemsTrio: {
    flexWrap: 'nowrap',
  },
  itemCard: {
    paddingHorizontal: 10,
    paddingTop: 12,
    paddingBottom: 12,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  itemCardSolo: {
    width: '100%',
    paddingVertical: 16,
    gap: 10,
  },
  itemCardPair: {
    flex: 1,
  },
  itemCardTrio: {
    flex: 1,
    minWidth: 0,
  },
  itemCardMany: {
    width: '48%',
    flexGrow: 1,
  },
  itemArtWrap: {
    height: 68,
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemArtWrapSolo: {
    height: 92,
  },
  itemHalo: {
    position: 'absolute',
    width: 60,
    height: 60,
    borderRadius: 30,
  },
  itemHaloSolo: {
    width: 84,
    height: 84,
    borderRadius: 42,
  },
  itemImage: {
    width: 64,
    height: 64,
  },
  itemImageSolo: {
    width: 88,
    height: 88,
  },
  stickerCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stickerImg: {
    width: 38,
    height: 38,
    marginHorizontal: -8,
  },
  stickerCenter: {
    width: 46,
    height: 46,
    zIndex: 2,
    transform: [{ translateY: -3 }],
  },
  propWrap: {
    transform: [{ scale: 0.85 }],
  },
  bonusSquircle: {
    width: 50,
    height: 50,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemLabel: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
    textAlign: 'center',
  },
  itemLabelSolo: {
    fontSize: 14,
    lineHeight: 19,
  },
  note: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    paddingHorizontal: 6,
  },
  dialogFooter: {
    marginTop: 2,
    gap: 6,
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
