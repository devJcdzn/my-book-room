import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { captureRef, releaseCapture } from 'react-native-view-shot';

import { LibrarySheet } from '@/src/components/library-sheet';
import { PrimaryButton } from '@/src/components/primary-button';
import {
  WRAPPED_CAPTURE_HEIGHT,
  WRAPPED_CAPTURE_WIDTH,
  WRAPPED_THEMES,
  WrappedSlideCanvas,
  getWrappedCoverSwatch,
  resolveSlideChromeTheme,
} from '@/src/components/wrapped/monthly-wrapped-slides';
import { markMonthlyWrappedSeen } from '@/src/hooks/use-monthly-wrapped-banner';
import { resolveBookTexture } from '@/src/services/book-textures';
import {
  computeMonthlyWrapped,
  formatWrappedMonthLabel,
  formatWrappedShareMessage,
  getAvailableWrappedMonths,
  getPreviousMonthKey,
  isValidWrappedMonth,
  type WrappedThemeId,
} from '@/src/services/monthly-wrapped';
import { captureShareImage, shareToInstagramOrSystem } from '@/src/services/share-room';
import { supabase } from '@/src/services/supabase';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';

const SLIDE_DURATION_MS = 6500;

export default function MonthlyWrappedScreen() {
  const { month: monthParam } = useLocalSearchParams<{ month?: string }>();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();

  const books = useLibraryStore((state) => state.books);
  const sessions = useLibraryStore((state) => state.readingSessions);
  const profile = useLibraryStore((state) => state.profile);
  const readingDays = useLibraryStore((state) => state.readingDays);
  const legacyReadingDays = useLibraryStore((state) => state.legacyReadingDays);
  const readingHistoryVersion = useLibraryStore((state) => state.readingHistoryVersion);
  const scope = useLibraryStore.persist.getOptions().name?.split('user:')[1] ?? 'guest';

  const availableMonths = useMemo(
    () =>
      getAvailableWrappedMonths({
        books,
        sessions,
        readingDays,
        legacyReadingDays,
        readingHistoryVersion,
      }),
    [books, sessions, readingDays, legacyReadingDays, readingHistoryVersion],
  );

  const initialMonth = useMemo(() => {
    if (isValidWrappedMonth(monthParam)) return monthParam;
    return getPreviousMonthKey();
  }, [monthParam]);

  const [selectedMonth, setSelectedMonth] = useState(initialMonth);
  const [prevMonthParam, setPrevMonthParam] = useState(monthParam);
  const [slideIndex, setSlideIndex] = useState(0);
  if (prevMonthParam !== monthParam) {
    setPrevMonthParam(monthParam);
    if (isValidWrappedMonth(monthParam)) {
      setSelectedMonth(monthParam);
      setSlideIndex(0);
    }
  }
  const [themeId, setThemeId] = useState<WrappedThemeId>('night');
  const [paused, setPaused] = useState(false);
  const [monthPickerOpen, setMonthPickerOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [shareError, setShareError] = useState('');
  const [reduceMotion, setReduceMotion] = useState(false);

  const captureRefView = useRef<View>(null);
  const exporting = useRef(false);
  const lastSlideKeyRef = useRef('');
  const progress = useSharedValue(0);

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active) setReduceMotion(value);
    });
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      active = false;
      sub.remove();
    };
  }, []);

  const wrapped = useMemo(
    () =>
      computeMonthlyWrapped(
        {
          books,
          sessions,
          profile,
          readingDays,
          legacyReadingDays,
          readingHistoryVersion,
        },
        selectedMonth,
      ),
    [books, sessions, profile, readingDays, legacyReadingDays, readingHistoryVersion, selectedMonth],
  );

  useEffect(() => {
    if (wrapped.hasActivity && selectedMonth === getPreviousMonthKey()) {
      void markMonthlyWrappedSeen(selectedMonth);
    }
  }, [wrapped.hasActivity, selectedMonth]);

  // Pre-resolve scanned book covers (scanned ALWAYS takes priority, Open Library is fallback)
  const coverKey = useMemo(
    () =>
      wrapped.books
        .map((item) => `${item.book.id}:${item.book.artwork?.faces.cover?.version ?? ''}:${item.book.coverUrl ?? ''}`)
        .join('|'),
    [wrapped.books],
  );
  const [resolvedCovers, setResolvedCovers] = useState<{
    key: string;
    map: ReadonlyMap<string, string>;
  }>();

  useEffect(() => {
    let live = true;
    void Promise.all(
      wrapped.books.map(async (item) => {
        const photo = item.book.artwork?.faces.cover;
        if (!photo) return [item.book.id, item.book.coverUrl] as const;
        const resolved =
          (await resolveBookTexture(supabase, scope, photo).catch(() => undefined)) ??
          photo.localUri ??
          item.book.coverUrl;
        return [item.book.id, resolved] as const;
      }),
    ).then((entries) => {
      if (!live) return;
      const map = new Map<string, string>();
      for (const [id, uri] of entries) {
        if (uri) map.set(id, uri);
      }
      setResolvedCovers({ key: coverKey, map });
    });
    return () => {
      live = false;
    };
  }, [coverKey, wrapped.books, scope]);

  const coverUris = useMemo(() => {
    if (resolvedCovers?.key === coverKey) return resolvedCovers.map;
    const immediate = new Map<string, string>();
    for (const item of wrapped.books) {
      const immediateUri = item.book.artwork?.faces.cover?.localUri ?? item.book.coverUrl;
      if (immediateUri) immediate.set(item.book.id, immediateUri);
    }
    return immediate;
  }, [resolvedCovers, coverKey, wrapped.books]);

  const safeIndex = Math.min(slideIndex, Math.max(0, wrapped.slides.length - 1));
  const currentSlide = wrapped.slides[safeIndex] ?? 'cover';
  const isFinalSlide = safeIndex >= wrapped.slides.length - 1;
  const palette = useMemo(
    () => resolveSlideChromeTheme(currentSlide, themeId, wrapped.featuredBook?.book),
    [currentSlide, themeId, wrapped.featuredBook?.book],
  );
  const coverSwatch = useMemo(
    () => getWrappedCoverSwatch(wrapped.featuredBook?.book),
    [wrapped.featuredBook?.book],
  );

  const goNext = useCallback(() => {
    setShareError('');
    setSlideIndex((current) => {
      if (current < wrapped.slides.length - 1) {
        if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
        return current + 1;
      }
      return current;
    });
  }, [wrapped.slides.length]);

  const goPrev = useCallback(() => {
    setShareError('');
    setSlideIndex((current) => {
      if (current > 0) {
        if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
        return current - 1;
      }
      return current;
    });
  }, []);

  // Single unified auto-advance timer (resets cleanly on slide change, resumes cleanly on unpause)
  const slideKey = `${selectedMonth}:${safeIndex}`;
  useEffect(() => {
    const slideChanged = lastSlideKeyRef.current !== slideKey;
    if (slideChanged) {
      lastSlideKeyRef.current = slideKey;
      cancelAnimation(progress);
      progress.set(0);
    }

    if (!wrapped.hasActivity || isFinalSlide || reduceMotion) {
      cancelAnimation(progress);
      progress.set(1);
      return;
    }

    if (paused || monthPickerOpen || busy) {
      cancelAnimation(progress);
      return;
    }

    const startFrom = slideChanged ? 0 : progress.get();
    const clampedStart = startFrom >= 0.99 ? 0 : Math.max(0, startFrom);
    if (clampedStart === 0) progress.set(0);
    const remaining = Math.max(350, Math.round((1 - clampedStart) * SLIDE_DURATION_MS));

    progress.set(
      withTiming(
        1,
        { duration: remaining, easing: Easing.linear },
        (finished) => {
          if (finished) runOnJS(goNext)();
        },
      ),
    );
    return () => cancelAnimation(progress);
  }, [slideKey, paused, monthPickerOpen, busy, isFinalSlide, wrapped.hasActivity, reduceMotion, goNext, progress]);

  const handleClose = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  };

  const handleShareStory = async () => {
    if (!captureRefView.current || exporting.current) return;
    exporting.current = true;
    setBusy(true);
    setShareError('');
    if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);

    let uri: string;
    try {
      uri = await captureShareImage(() => captureRef(captureRefView, {
        format: 'png', result: 'tmpfile', width: 1080, height: 1920,
      }));
    } catch {
      setShareError('Não foi possível gerar a imagem para Stories. Tente novamente.');
      return;
    } finally {
      exporting.current = false;
      setBusy(false);
    }

    try {
      const shared = await shareToInstagramOrSystem({
        imageUri: uri,
        message: formatWrappedShareMessage(wrapped, profile.name),
        mimeType: 'image/png',
        dialogTitle: `Wrapped de ${wrapped.fullLabel}`,
      });
      if (!shared) setShareError('Não foi possível abrir o compartilhamento. Tente novamente.');
    } finally {
      releaseCapture(uri);
    }
  };

  const handleTapCanvas = (locationX: number) => {
    if (!wrapped.hasActivity) return;
    if (locationX < width * 0.32) goPrev();
    else goNext();
  };

  const selectPastMonth = (monthKey: string) => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    setSelectedMonth(monthKey);
    setSlideIndex(0);
    setShareError('');
    setMonthPickerOpen(false);
  };

  return (
    <View style={[styles.screen, { backgroundColor: palette.background }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={palette.isDark ? 'light' : 'dark'} />

      {/* Hidden Clean 9:16 Story Capture Layer (always laid out behind the full-screen canvas) */}
      {wrapped.hasActivity ? (
        <View pointerEvents="none" style={styles.captureHost}>
          <View
            ref={captureRefView}
            collapsable={false}
            style={{ width: WRAPPED_CAPTURE_WIDTH, height: WRAPPED_CAPTURE_HEIGHT }}
          >
            <WrappedSlideCanvas
              slide={currentSlide}
              wrapped={wrapped}
              readerName={profile.name}
              themeId={themeId}
              coverUris={coverUris}
              capture
            />
          </View>
        </View>
      ) : null}

      {/* Full-Screen Live Background + Interactive Slide */}
      <View style={[styles.liveContainer, { backgroundColor: palette.background }]}>
        {wrapped.hasActivity ? (
          <>
            <Pressable
              accessible={false}
              onPress={(event) => handleTapCanvas(event.nativeEvent.locationX)}
              onLongPress={() => setPaused(true)}
              onPressOut={() => setPaused((was) => (was ? false : was))}
              delayLongPress={180}
              style={styles.slideTouchArea}
            >
              <WrappedSlideCanvas
                key={`${selectedMonth}:${currentSlide}`}
                slide={currentSlide}
                wrapped={wrapped}
                readerName={profile.name}
                themeId={themeId}
                coverUris={coverUris}
                contentPaddingTop={insets.top + 66}
                contentPaddingBottom={Math.max(insets.bottom, 18) + (isFinalSlide ? 132 : 82)}
              />
            </Pressable>

            {/* Top Stories Progress Segments + Header Controls */}
            <View
              pointerEvents="box-none"
              style={[styles.topOverlay, { paddingTop: insets.top + 10 }]}
            >
              <View style={styles.progressBarRow}>
                {wrapped.slides.map((id, idx) => (
                  <StoryProgressSegment
                    key={id}
                    state={idx < safeIndex ? 'done' : idx === safeIndex ? 'active' : 'pending'}
                    progress={progress}
                    trackColor={palette.border}
                    fillColor={palette.accent}
                  />
                ))}
              </View>

              <View style={styles.topControls}>
                {availableMonths.length > 1 ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Mês selecionado: ${wrapped.fullLabel}. Trocar mês.`}
                    onPress={() => {
                      if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                      setMonthPickerOpen(true);
                    }}
                    style={({ pressed }) => [
                      styles.monthChip,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                      pressed && controls.buttonPressed,
                    ]}
                  >
                    <Text style={[styles.monthChipText, { color: palette.text }]}>
                      {wrapped.fullLabel}
                    </Text>
                    <Ionicons name="chevron-down" size={14} color={palette.muted} accessible={false} />
                  </Pressable>
                ) : (
                  <View
                    style={[
                      styles.monthChip,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                    ]}
                  >
                    <Text style={[styles.monthChipText, { color: palette.text }]}>
                      {wrapped.fullLabel}
                    </Text>
                  </View>
                )}

                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Fechar Wrapped mensal"
                  onPress={handleClose}
                  style={({ pressed }) => [
                    styles.closeButton,
                    { backgroundColor: palette.surface, borderColor: palette.border },
                    pressed && controls.buttonPressed,
                  ]}
                >
                  <Ionicons name="close" size={20} color={palette.text} accessible={false} />
                </Pressable>
              </View>
            </View>

            {/* Bottom Story Share Dock */}
            <View
              pointerEvents="box-none"
              style={[
                styles.bottomDock,
                { paddingBottom: Math.max(insets.bottom, 16) + 6 },
              ]}
            >
              {shareError ? (
                <Text
                  accessibilityRole="alert"
                  style={[styles.errorText, { color: palette.isDark ? darkTheme.danger : colors.danger }]}
                >
                  {shareError}
                </Text>
              ) : null}

              {isFinalSlide ? (
                <View style={styles.finalDockContent}>
                  <View style={styles.themeSwatchesRow}>
                    {WRAPPED_THEMES.map((item) => {
                      const selected = themeId === item.id;
                      const dotColor = item.id === 'cover' ? coverSwatch : item.swatch;
                      const lightDot = item.id === 'night' || item.id === 'sage' || item.id === 'paper';
                      return (
                        <Pressable
                          key={item.id}
                          accessibilityRole="radio"
                          accessibilityLabel={`Tema ${item.label}`}
                          accessibilityState={{ selected }}
                          disabled={busy}
                          onPress={() => {
                            if (selected) return;
                            if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                            setThemeId(item.id);
                          }}
                          style={({ pressed }) => [styles.swatchHit, pressed && controls.buttonPressed]}
                        >
                          <View
                            style={[
                              styles.swatchDot,
                              {
                                backgroundColor: dotColor,
                                borderWidth: selected ? 2 : 1,
                                borderColor: selected ? palette.text : palette.border,
                              },
                            ]}
                          >
                            {selected ? (
                              <Ionicons
                                name="checkmark"
                                size={14}
                                color={lightDot ? colors.ink : colors.paper}
                                accessible={false}
                              />
                            ) : item.id === 'cover' ? (
                              <Ionicons name="book-outline" size={12} color={colors.paper} accessible={false} />
                            ) : null}
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>

                  <PrimaryButton
                    label={busy ? 'Preparando Story…' : 'Compartilhar nos Stories'}
                    isNight={palette.isDark}
                    disabled={busy}
                    loading={busy}
                    onPress={() => { void handleShareStory(); }}
                  />
                </View>
              ) : (
                <View style={styles.slideFooterRow}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Compartilhar este slide nos Stories"
                    disabled={busy}
                    onPress={() => { void handleShareStory(); }}
                    style={({ pressed }) => [
                      styles.sharePill,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                      pressed && controls.buttonPressed,
                    ]}
                  >
                    {busy ? (
                      <ActivityIndicator size="small" color={palette.accent} />
                    ) : (
                      <Ionicons name="share-outline" size={17} color={palette.accent} accessible={false} />
                    )}
                    <Text style={[styles.sharePillText, { color: palette.text }]}>
                      {busy ? 'Preparando…' : 'Compartilhar Story'}
                    </Text>
                  </Pressable>

                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel="Próximo slide"
                    onPress={goNext}
                    style={({ pressed }) => [
                      styles.nextButton,
                      { backgroundColor: palette.surface, borderColor: palette.border },
                      pressed && controls.buttonPressed,
                    ]}
                  >
                    <Ionicons name="arrow-forward" size={18} color={palette.text} accessible={false} />
                  </Pressable>
                </View>
              )}
            </View>
          </>
        ) : (
          /* Empty State if requested month had no reading recorded */
          <View style={[styles.emptyState, { paddingTop: insets.top + 20, paddingBottom: Math.max(insets.bottom, 20) + 20 }]}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Fechar"
              onPress={handleClose}
              style={({ pressed }) => [
                styles.emptyClose,
                { backgroundColor: palette.surface, borderColor: palette.border },
                pressed && controls.buttonPressed,
              ]}
            >
              <Ionicons name="close" size={20} color={palette.text} accessible={false} />
            </Pressable>

            <View style={styles.emptyBody}>
              <View style={[styles.emptyIconWell, { backgroundColor: palette.surface }]}>
                <Ionicons name="sparkles-outline" size={30} color={palette.accent} accessible={false} />
              </View>
              <Text style={[styles.emptyTitle, { color: palette.text }]}>
                Sem leituras em {wrapped.fullLabel}
              </Text>
              <Text style={[styles.emptyCopy, { color: palette.muted }]}>
                Registre sessões ou conclua livros ao longo do mês para desbloquear seu próximo Wrapped todo dia 1.
              </Text>
              {availableMonths.length > 0 ? (
                <PrimaryButton
                  label="Ver Wrappeds anteriores"
                  isNight={palette.isDark}
                  onPress={() => router.replace('/wrapped-history')}
                />
              ) : (
                <PrimaryButton
                  label="Voltar"
                  isNight={palette.isDark}
                  onPress={handleClose}
                />
              )}
            </View>
          </View>
        )}
      </View>

      {/* Past Months Selector Sheet */}
      <LibrarySheet
        visible={monthPickerOpen}
        title="Escolher mês"
        description="Reveja o Wrapped de qualquer mês anterior."
        onClose={() => setMonthPickerOpen(false)}
        backgroundColor={palette.isDark ? darkTheme.surface : colors.paper}
        textColor={palette.isDark ? darkTheme.text : colors.ink}
        mutedColor={palette.isDark ? darkTheme.textMuted : colors.muted}
      >
        <View style={styles.monthList}>
          {availableMonths.map((key) => {
            const label = formatWrappedMonthLabel(key).fullLabel;
            const active = key === selectedMonth;
            return (
              <Pressable
                key={key}
                accessibilityRole="radio"
                accessibilityState={{ selected: active }}
                onPress={() => selectPastMonth(key)}
                style={({ pressed }) => [
                  styles.monthOption,
                  {
                    backgroundColor: active
                      ? (palette.isDark ? darkTheme.selection : colors.sageSoft)
                      : (palette.isDark ? darkTheme.surfaceElevated : colors.softFill),
                  },
                  pressed && controls.buttonPressed,
                ]}
              >
                <Text
                  style={[
                    styles.monthOptionText,
                    {
                      color: active
                        ? (palette.isDark ? darkTheme.selectionText : colors.sageDark)
                        : (palette.isDark ? darkTheme.text : colors.ink),
                    },
                  ]}
                >
                  {label}
                </Text>
                {active ? (
                  <Ionicons
                    name="checkmark-circle"
                    size={19}
                    color={palette.isDark ? darkTheme.selectionText : colors.sageDark}
                    accessible={false}
                  />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </LibrarySheet>
    </View>
  );
}

function StoryProgressSegment({
  state,
  progress,
  trackColor,
  fillColor,
}: {
  state: 'done' | 'active' | 'pending';
  progress: ReturnType<typeof useSharedValue<number>>;
  trackColor: string;
  fillColor: string;
}) {
  const animatedFill = useAnimatedStyle(() => ({
    width:
      state === 'done'
        ? '100%'
        : state === 'pending'
          ? '0%'
          : `${progress.value * 100}%`,
  }));

  return (
    <View style={[styles.progressTrack, { backgroundColor: trackColor }]}>
      <Animated.View style={[styles.progressFill, { backgroundColor: fillColor }, animatedFill]} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  captureHost: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: -1,
    opacity: 0.001,
  },
  liveContainer: {
    flex: 1,
  },
  slideTouchArea: {
    flex: 1,
  },
  topOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 16,
    gap: 10,
  },
  progressBarRow: {
    flexDirection: 'row',
    gap: 5,
  },
  progressTrack: {
    flex: 1,
    height: 3.5,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radii.full,
  },
  topControls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  monthChip: {
    minHeight: 34,
    paddingHorizontal: 13,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  monthChipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  closeButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomDock: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 20,
    gap: 10,
  },
  errorText: {
    fontSize: 12.5,
    textAlign: 'center',
    fontWeight: '500',
  },
  finalDockContent: {
    gap: 12,
  },
  themeSwatchesRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  swatchHit: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchDot: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  slideFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  sharePill: {
    minHeight: 44,
    paddingHorizontal: 16,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sharePillText: {
    fontSize: 14,
    fontWeight: '600',
  },
  nextButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: {
    flex: 1,
    paddingHorizontal: 24,
  },
  emptyClose: {
    alignSelf: 'flex-end',
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyBody: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
    maxWidth: 320,
    alignSelf: 'center',
  },
  emptyIconWell: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyTitle: {
    fontFamily: typography.editorial,
    fontSize: 24,
    lineHeight: 30,
    textAlign: 'center',
  },
  emptyCopy: {
    fontSize: 14.5,
    lineHeight: 21,
    textAlign: 'center',
    marginBottom: 8,
  },
  monthList: {
    gap: 8,
    paddingVertical: 6,
  },
  monthOption: {
    minHeight: 48,
    paddingHorizontal: 14,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  monthOptionText: {
    fontSize: 15,
    fontWeight: '600',
  },
});
