import Ionicons from '@expo/vector-icons/Ionicons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Haptics from 'expo-haptics';
import { router, usePathname } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { useHasActiveAppDialog } from '@/src/components/app-dialog';
import { BookCover } from '@/src/components/book-cover';
import { PrimaryButton } from '@/src/components/primary-button';
import { TransitionModal } from '@/src/components/transition-modal';
import { WrappedSwirlBackdrop } from '@/src/components/wrapped/wrapped-graphics';
import { useMonthlyWrappedAvailability } from '@/src/hooks/use-monthly-wrapped-banner';
import { useAuth } from '@/src/providers/auth-provider';
import { useCollectionPurchases } from '@/src/services/collection-access';
import {
  computeMonthlyWrapped,
  shouldShowWrappedLaunchDialog,
} from '@/src/services/monthly-wrapped';
import { useLibraryStore } from '@/src/store/library-store';
import { useNotifications } from '@/src/store/notification-store';
import { useRoomEditor } from '@/src/store/room-editor-store';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';
import { formatReadingDuration } from '@/src/utils/reading-session';

const PENDING_DEEP_LINK_KEY = 'nookly:pending-deep-link';
const SETTLE_DELAY_MS = 550;

export function MonthlyWrappedLaunchDialog() {
  const { width: windowWidth } = useWindowDimensions();
  const pathname = usePathname();
  const { isLoading: isAuthLoading } = useAuth();
  const availability = useMonthlyWrappedAvailability();

  const books = useLibraryStore((state) => state.books);
  const sessions = useLibraryStore((state) => state.readingSessions);
  const profile = useLibraryStore((state) => state.profile);
  const readingDays = useLibraryStore((state) => state.readingDays);
  const legacyReadingDays = useLibraryStore((state) => state.legacyReadingDays);
  const readingHistoryVersion = useLibraryStore((state) => state.readingHistoryVersion);
  const onboardingStatus = useLibraryStore((state) => state.onboardingStatus);
  const onboardingPaywallPending = useLibraryStore(state => state.onboardingPaywallPending);
  const onboardingRewardPending = useLibraryStore((state) => state.onboardingRewardPending);
  const completingBookId = useLibraryStore((state) => state.completingBookId);
  const coverRewardBookId = useLibraryStore((state) => state.coverRewardBookId);
  const activeReadingTimer = useLibraryStore((state) => state.activeReadingTimer);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);

  const notificationHydrated = useNotifications((state) => state.hydrated);
  const notificationInvitation = useNotifications((state) => state.invitation);
  const hasUnlockedCollection = useCollectionPurchases((state) => state.unlocked.length > 0);
  const isOrganizingRoom = useRoomEditor((state) => Boolean(state.draft));
  const hasOpenDialog = useHasActiveAppDialog();

  const [readyToPresent, setReadyToPresent] = useState(false);
  const [closingToOpen, setClosingToOpen] = useState(false);
  const [headerWidth, setHeaderWidth] = useState(() => Math.min(windowWidth - 48, 356));
  const pendingOpenMonthRef = useRef<string | null>(null);
  const openFallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const eligibleBase = !onboardingPaywallPending && shouldShowWrappedLaunchDialog({
    isLoaded: availability.isLoaded,
    previousMonthKey: availability.previousMonthKey,
    hasPreviousMonthActivity: availability.hasPreviousMonthWrapped,
    seenMonth: availability.seenMonth,
    dialogHandledMonth: availability.dialogHandledMonth,
    onboardingStatus,
    onboardingRewardPending,
    completingBookId,
    coverRewardBookId,
    notificationHydrated,
    notificationInvitation,
    hasPendingDeepLink: false,
    hasActiveTimer: Boolean(activeReadingTimer),
    hasUnlockedCollection,
    isOrganizingRoom,
    hasOpenDialog,
    isAuthLoading,
    pathname,
  });

  const [prevEligible, setPrevEligible] = useState(eligibleBase);
  if (prevEligible !== eligibleBase) {
    setPrevEligible(eligibleBase);
    if (!eligibleBase) setReadyToPresent(false);
  }

  // Wait briefly for the home screen & deep link queue to settle before presenting
  useEffect(() => {
    if (!eligibleBase) return;

    let cancelled = false;
    const timer = setTimeout(() => {
      void AsyncStorage.getItem(PENDING_DEEP_LINK_KEY)
        .then((pendingLink) => {
          if (cancelled || pendingLink) return;
          setReadyToPresent(true);
        })
        .catch(() => {
          if (!cancelled) setReadyToPresent(true);
        });
    }, SETTLE_DELAY_MS);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [eligibleBase]);

  const flushPendingNavigation = useCallback(() => {
    const month = pendingOpenMonthRef.current;
    if (!month) {
      setClosingToOpen(false);
      return;
    }
    pendingOpenMonthRef.current = null;
    setClosingToOpen(false);
    if (openFallbackTimerRef.current) {
      clearTimeout(openFallbackTimerRef.current);
      openFallbackTimerRef.current = null;
    }
    router.push({ pathname: '/monthly-wrapped', params: { month } });
  }, []);

  useEffect(() => {
    return () => {
      if (openFallbackTimerRef.current) {
        clearTimeout(openFallbackTimerRef.current);
      }
    };
  }, []);

  const visible = eligibleBase && readyToPresent;

  // On Android (where Modal.onDismiss doesn't reliably fire), flush navigation after close
  useEffect(() => {
    if (visible || Platform.OS === 'ios' || !pendingOpenMonthRef.current) return;
    const frame = requestAnimationFrame(flushPendingNavigation);
    return () => cancelAnimationFrame(frame);
  }, [visible, flushPendingNavigation]);

  const activeWrapped = useMemo(() => {
    if (!visible && !closingToOpen) return null;
    return computeMonthlyWrapped(
      {
        books,
        sessions,
        profile,
        readingDays,
        legacyReadingDays,
        readingHistoryVersion,
      },
      availability.previousMonthKey,
    );
  }, [
    visible,
    closingToOpen,
    books,
    sessions,
    profile,
    readingDays,
    legacyReadingDays,
    readingHistoryVersion,
    availability.previousMonthKey,
  ]);

  if ((!visible && !closingToOpen) || !activeWrapped || !activeWrapped.hasActivity) return null;

  const isNight = resolveAmbience(ambienceMode) === 'night';
  const paper = isNight ? darkTheme.surface : colors.paper;
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const border = isNight ? darkTheme.border : colors.line;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const softPill = isNight ? darkTheme.surfaceElevated : colors.softFill;

  const previewParts: string[] = [];
  if (activeWrapped.totalPages > 0) {
    previewParts.push(`${activeWrapped.totalPages.toLocaleString('pt-BR')} págs`);
  }
  if (activeWrapped.totalSeconds > 0) {
    previewParts.push(formatReadingDuration(activeWrapped.totalSeconds));
  }
  if (activeWrapped.completedBooks.length > 0) {
    previewParts.push(
      `${activeWrapped.completedBooks.length} ${
        activeWrapped.completedBooks.length === 1 ? 'concluído' : 'concluídos'
      }`,
    );
  }
  if (previewParts.length === 0 && activeWrapped.activeDaysCount > 0) {
    previewParts.push(
      `${activeWrapped.activeDaysCount} ${
        activeWrapped.activeDaysCount === 1 ? 'dia de leitura' : 'dias de leitura'
      }`,
    );
  }

  const featuredBooks = activeWrapped.books.slice(0, 2);

  const handleOpenWrapped = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    pendingOpenMonthRef.current = availability.previousMonthKey;
    setClosingToOpen(true);
    availability.markSeen(availability.previousMonthKey);
    setReadyToPresent(false);
    // Safety net in case iOS skips onDismiss under reduced motion
    if (Platform.OS === 'ios') {
      openFallbackTimerRef.current = setTimeout(flushPendingNavigation, 420);
    }
  };

  const handleDismiss = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    availability.dismissLaunchDialog();
    setReadyToPresent(false);
  };

  return (
    <TransitionModal
      transparent
      visible={visible}
      onRequestClose={handleDismiss}
      onDismiss={flushPendingNavigation}
      statusBarTranslucent
    >
      <View style={styles.overlay} accessibilityViewIsModal>
        <Pressable accessible={false} onPress={handleDismiss} style={StyleSheet.absoluteFill} />

        <View style={[styles.card, { backgroundColor: paper, borderColor: border }]}>
          {/* Editorial Poster Header */}
          <View
            style={styles.posterHeader}
            onLayout={(event) => {
              const nextWidth = Math.round(event.nativeEvent.layout.width);
              if (nextWidth > 0 && nextWidth !== headerWidth) setHeaderWidth(nextWidth);
            }}
          >
            <WrappedSwirlBackdrop
              width={headerWidth}
              height={196}
              stripeColor="#F3EFE6"
              ribbonColor="rgba(243, 239, 230, 0.24)"
              grainColor="#F3EFE6"
            />

            <View style={styles.headerTopRow}>
              <View style={styles.editionStamp}>
                <Text style={styles.editionStampText}>
                  EDIÇÃO DE {activeWrapped.monthName.toUpperCase()} · {activeWrapped.year}
                </Text>
              </View>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Fechar convite do Wrapped"
                hitSlop={10}
                onPress={handleDismiss}
                style={({ pressed }) => [styles.closeBtn, pressed && controls.buttonPressed]}
              >
                <Ionicons name="close" size={17} color="#F3EFE6" accessible={false} />
              </Pressable>
            </View>

            <View style={styles.coverStage}>
              {featuredBooks.length > 0 ? (
                <View style={styles.coversRow}>
                  {featuredBooks.map((item, idx) => (
                    <View
                      key={item.book.id}
                      style={[
                        styles.coverFrame,
                        featuredBooks.length > 1 && idx === 0 && styles.coverTiltLeft,
                        featuredBooks.length > 1 && idx === 1 && styles.coverTiltRight,
                      ]}
                    >
                      <BookCover
                        bookId={item.book.id}
                        color={item.book.coverColor}
                        coverUrl={item.book.coverUrl}
                        artwork={item.book.artwork}
                        style={styles.coverImage}
                      />
                    </View>
                  ))}
                </View>
              ) : (
                <View style={styles.emblemWrap}>
                  <Ionicons name="sparkles" size={28} color="#9BA8F2" accessible={false} />
                </View>
              )}
            </View>
          </View>

          {/* Warm Paper Editorial Body */}
          <View style={styles.body}>
            <Text accessibilityRole="header" style={[styles.title, { color: ink }]}>
              Seu Wrapped de {activeWrapped.monthName} chegou
            </Text>

            <Text style={[styles.subtitle, { color: muted }]}>
              {activeWrapped.readingStatus.phrase}
            </Text>

            <View style={[styles.summaryStrip, { backgroundColor: softPill, borderColor: border }]}>
              <Text style={[styles.statusLabel, { color: accent }]} numberOfLines={1}>
                {activeWrapped.readingStatus.title}
              </Text>
              {previewParts.length > 0 ? (
                <Text style={[styles.metricsText, { color: muted }]} numberOfLines={1}>
                  {previewParts.join(' · ')}
                </Text>
              ) : null}
            </View>

            <View style={styles.actions}>
              <PrimaryButton
                label="Ver meu Wrapped"
                isNight={isNight}
                onPress={handleOpenWrapped}
              />
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Ver depois"
                onPress={handleDismiss}
                style={({ pressed }) => [styles.laterButton, pressed && controls.buttonPressed]}
              >
                <Text style={[styles.laterText, { color: muted }]}>Ver depois</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </View>
    </TransitionModal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    backgroundColor: 'rgba(20, 17, 15, 0.56)',
  },
  card: {
    width: '100%',
    maxWidth: 356,
    borderRadius: 28,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    boxShadow: '0px 18px 42px rgba(0, 0, 0, 0.28)',
  },
  posterHeader: {
    height: 196,
    backgroundColor: '#171514',
    paddingHorizontal: 18,
    paddingTop: 16,
    paddingBottom: 18,
    justifyContent: 'space-between',
    overflow: 'hidden',
  },
  headerTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  editionStamp: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.full,
    backgroundColor: 'rgba(243, 239, 230, 0.14)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(243, 239, 230, 0.22)',
  },
  editionStampText: {
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 0.9,
    color: '#F3EFE6',
  },
  closeBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(243, 239, 230, 0.14)',
  },
  coverStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 6,
  },
  coversRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  coverFrame: {
    padding: 3,
    borderRadius: 9,
    backgroundColor: '#F3EFE6',
    boxShadow: '0px 8px 18px rgba(0, 0, 0, 0.36)',
  },
  coverTiltLeft: {
    transform: [{ rotate: '-4deg' }, { translateY: 2 }],
  },
  coverTiltRight: {
    transform: [{ rotate: '4deg' }, { translateY: -2 }],
  },
  coverImage: {
    width: 72,
    height: 106,
    borderRadius: 6,
  },
  emblemWrap: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: 'rgba(155, 168, 242, 0.18)',
    borderWidth: 1,
    borderColor: 'rgba(155, 168, 242, 0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    paddingHorizontal: 22,
    paddingTop: 20,
    paddingBottom: 18,
    gap: 12,
  },
  title: {
    fontFamily: typography.editorial,
    fontSize: 25,
    lineHeight: 31,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  summaryStrip: {
    borderRadius: 16,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 11,
    alignItems: 'center',
    gap: 3,
  },
  statusLabel: {
    fontSize: 13.5,
    fontWeight: '700',
  },
  metricsText: {
    fontSize: 12.5,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  actions: {
    marginTop: 4,
    gap: 6,
  },
  laterButton: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.medium,
  },
  laterText: {
    fontSize: 14,
    fontWeight: '600',
  },
});
