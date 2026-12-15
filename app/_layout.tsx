import { useBetaUnlockAll } from '@/src/config/features';
import { CommunityLifecycle } from '@/src/components/community-access';
import { ChristmasGiftLaunchDialog } from '@/src/components/christmas-gift-sheet';
import { MilestoneRewardModal } from '@/src/components/celebrations/milestone-reward-modal';
import { trackEvent } from '@/src/services/analytics';
import { HomeWidgetsLifecycle } from '@/src/components/home-widgets-lifecycle';
import { MonthlyWrappedLaunchDialog } from '@/src/components/wrapped/monthly-wrapped-launch-dialog';
import { NotificationLifecycle } from '@/src/services/notification-lifecycle';
import { DeepLinkLifecycle } from '@/src/services/deep-links';
import { ReadingSessionLifecycle } from '@/src/services/reading-session-lifecycle';
import { onboardingStepName, resumedTourStep, TOUR } from '@/src/utils/onboarding';
import { useReducedMotion } from 'react-native-reanimated';
import { SaveFeedback } from '@/src/components/save-feedback';
import { AppDialog } from '@/src/components/app-dialog';
import { PlusUnlock } from '@/src/components/celebrations/plus-unlock';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider, usePathname, useRouter, type Href } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { watchImportedBooks } from '@/src/services/import-catalog';
import { useEffect, useMemo, useRef } from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { ScreenBackButton } from '@/src/components/screen-header';
import { useLibraryAppearance } from '@/src/hooks/use-library-appearance';
import { useRoomPhase } from '@/src/hooks/use-room-phase';
import { roomThemes, surfaceTheme } from '@/src/components/area-theme';
import { CollectionPurchasesLifecycle } from '@/src/services/collection-purchases';
import { AnalyticsProvider } from '@/src/providers/analytics-provider';
import { AuthProvider, useAuth } from '@/src/providers/auth-provider';
import { useLibraryStore } from '@/src/store/library-store';
import { AppThemeContext, appTheme } from '@/src/app-theme';
import { visibleTheme } from '@/src/profile-theme';
import { useCollectionPurchases } from '@/src/services/collection-access';

void SplashScreen.preventAutoHideAsync().catch(() => undefined);
SplashScreen.setOptions({
  duration: 260,
  fade: true,
});

export const unstable_settings = { anchor: '(tabs)' };

function StartupSplash() {
  const { isLoading } = useAuth();
  const dismissed = useRef(false);
  const ready = !isLoading;
  useEffect(() => {
    if (dismissed.current) return;
    const dismiss = () => {
      dismissed.current = true;
      void SplashScreen.hideAsync().catch(() => undefined);
    };
    if (ready) { dismiss(); return; }
    // A stalled network must not trap the user behind a native splash.
    const timer = setTimeout(dismiss, 8000);
    return () => clearTimeout(timer);
  }, [ready]);
  return null;
}

function OnboardingRewardRedirect() {
  const pending = useLibraryStore(state => state.onboardingRewardPending);
  const hydrated = useLibraryStore(state => state._hasHydrated);
  const status = useLibraryStore(state => state.onboardingStatus);
  const pathname = usePathname();
  const router = useRouter();
  useEffect(() => {
    if (hydrated && pending && (status === 'completed' || status === 'skipped')
      && pathname !== '/onboarding' && pathname !== '/auth/callback' && pathname !== '/onboarding-reward') {
      router.replace('/onboarding-reward');
    }
  }, [hydrated, pending, status, pathname, router]);
  return null;
}

function OnboardingRedirect() {
  const { isLoading } = useAuth();
  const onboardingStatus = useLibraryStore((state) => state.onboardingStatus);
  const step = useLibraryStore(state => state.onboardingStep);
  const hydrated = useLibraryStore(state => state._hasHydrated);
  const timer = useLibraryStore(state => state.activeReadingTimer);
  const books = useLibraryStore(state => state.books);
  const activeBookId = useLibraryStore(state => state.activeBookId);
  const initialRouteChecked = useRef(false);
  useEffect(() => useLibraryStore.subscribe((state, previous) => {
    if (previous.onboardingStatus === 'in_progress' && state.onboardingStatus === 'in_progress'
      && state.onboardingStep !== previous.onboardingStep) {
      const path = state.onboardingAnswers.path;
      trackEvent('onboarding_step_changed', {
        step: previous.onboardingStep,
        next_step: state.onboardingStep,
        step_name: onboardingStepName(previous.onboardingStep),
        next_step_name: onboardingStepName(state.onboardingStep),
        ...(path ? { path } : {}),
      });
    }
  }), []);
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!hydrated || isLoading || pathname === '/auth/callback') return;
    const initialRoute = !initialRouteChecked.current;
    initialRouteChecked.current = true;
    if (onboardingStatus !== 'not_started' && onboardingStatus !== 'in_progress') return;
    const store = useLibraryStore.getState();
    if (step >= TOUR.room && step < TOUR.goal && store.activeReadingTimer
      && store.activeBookId !== store.activeReadingTimer.bookId) {
      store.selectActiveBook(store.activeReadingTimer.bookId);
    }
    const next = resumedTourStep(step, store.activeReadingTimer?.phase,
      store.books.some(book => book.id === store.activeBookId && book.status === 'reading'), store.onboardingAnswers.path);
    if (next !== step) {
      store.setOnboardingStep(next);
      if (next === TOUR.library) router.replace('/(tabs)/books');
      return;
    }
    if (pathname === '/open-link') {
      router.replace(step < TOUR.room || step === TOUR.goal ? '/onboarding' : step === TOUR.library ? '/(tabs)/books' : '/(tabs)');
      return;
    }
    if (step < TOUR.room || step === TOUR.goal) {
      if (pathname !== '/onboarding' && !(step === TOUR.goal && ['/reading-timer', '/reading-session'].includes(pathname))) {
        router.replace('/onboarding' as Href);
      }
      return;
    }
    if (step === TOUR.library && (pathname === '/onboarding' || (initialRoute && pathname === '/'))) {
      const path = store.onboardingAnswers.path;
      if (path === 'import') router.replace('/library-import');
      else if (path === 'organize' || path === 'wishlist' || (path === 'resume' && !books.some(book => book.status === 'reading'))) {
        router.replace({ pathname: '/books/catalog', params: { from: 'onboarding', status: path === 'wishlist' ? 'want-to-read' : 'reading' } });
      } else router.replace('/(tabs)/books');
    } else if (pathname === '/onboarding') router.replace('/(tabs)');
  }, [hydrated, isLoading, onboardingStatus, pathname, router, step, timer, books, activeBookId]);
  return null;
}

export default function RootLayout() {
  const betaUnlockAll = useBetaUnlockAll();
  useEffect(watchImportedBooks, []);
  const reduceMotion = useReducedMotion();
  const pathname = usePathname();
  const hasHydrated = useLibraryStore((state) => state._hasHydrated);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const { isDarkSurface: libraryIsDark, palette: libraryPalette } = useLibraryAppearance();
  const onboardingStatus = useLibraryStore((state) => state.onboardingStatus);
  const router = useRouter();
  const phase = useRoomPhase(ambienceMode);
  const roomNight = phase === 'night';
  const edition = useLibraryStore(state => state.profile.profileTheme);
  const plus = useCollectionPurchases(state => state.plus);
  const appearance = appTheme(visibleTheme(edition, plus), roomNight);
  const { colors, darkTheme, isNight } = appearance;
  const isBookshelfRoute =
    pathname === '/books'
    || pathname === '/(tabs)/books'
    || pathname === '/books/appearance'
    || pathname === '/(tabs)/books/appearance';
  const overlayTheme = useMemo(() => {
    if (pathname === '/') return roomThemes[phase];
    return isBookshelfRoute ? surfaceTheme(libraryPalette) : appearance;
  }, [pathname, phase, isBookshelfRoute, libraryPalette, appearance]);
  const statusBarLight = isBookshelfRoute ? libraryIsDark : (pathname === '/' || isNight);
  const completingBookId = useLibraryStore((state) => state.completingBookId);
  const coverRewardBookId = useLibraryStore((state) => state.coverRewardBookId);

  useEffect(() => {
    if (completingBookId) useLibraryStore.getState().finalizeCompletion(completingBookId);
  }, [completingBookId]);

  useEffect(() => {
    if (!hasHydrated || !coverRewardBookId) return;
    useLibraryStore.getState().dismissCoverReward();
    if (onboardingStatus !== 'completed' && onboardingStatus !== 'skipped') return;
    const completionId = useLibraryStore.getState().books.find(book => book.id === coverRewardBookId)?.completions?.at(-1)?.id;
    router.push({ pathname: '/book-reward', params: { bookId: coverRewardBookId, completionId } } as Href);
  }, [coverRewardBookId, hasHydrated, onboardingStatus, router]);


  useEffect(() => {
    void useLibraryStore.persist.rehydrate();
  }, []);

  const theme = useMemo(() => {
    if (isNight) {
      return {
        ...DarkTheme,
        colors: {
          ...DarkTheme.colors,
          primary: darkTheme.accent,
          background: darkTheme.bg,
          card: darkTheme.surface,
          text: darkTheme.text,
          border: darkTheme.border,
        },
      };
    }
    return {
      ...DefaultTheme,
      colors: {
        ...DefaultTheme.colors,
        primary: colors.terracotta,
        background: colors.cream,
        card: colors.paper,
        text: colors.ink,
        border: colors.line,
      },
    };
  }, [colors, darkTheme, isNight]);

  if (!hasHydrated) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <AuthProvider>
      <CommunityLifecycle />
      <CollectionPurchasesLifecycle />
      <DeepLinkLifecycle />
      <ReadingSessionLifecycle />
      <HomeWidgetsLifecycle />
      <NotificationLifecycle />
      <StartupSplash />
      <AnalyticsProvider>
      <OnboardingRedirect />
      <OnboardingRewardRedirect />
      <AppThemeContext.Provider value={appearance}>
      <ThemeProvider value={theme}>
        <StatusBar animated style={statusBarLight ? 'light' : 'dark'} />
        <Stack
          screenOptions={{
            animation: reduceMotion ? 'none' : 'default',
            contentStyle: { backgroundColor: isNight ? darkTheme.bg : colors.cream },
            headerShadowVisible: false,
            headerStyle: { backgroundColor: isNight ? darkTheme.surface : colors.paper },
            headerBackVisible: false,
            headerLeft: ({ canGoBack }) => canGoBack ? <ScreenBackButton isNight={isNight} onPress={() => router.back()} /> : null,
            headerTintColor: isNight ? darkTheme.text : colors.ink,
            headerTitleStyle: { fontWeight: '700', color: isNight ? darkTheme.text : colors.ink },
          }}
        >
        <Stack.Screen name="book-reward" options={{ headerShown: false, presentation: 'fullScreenModal', animation: reduceMotion ? 'none' : 'fade' }} />
        <Stack.Screen name="monthly-wrapped" options={{ headerShown: false, presentation: 'fullScreenModal', animation: reduceMotion ? 'none' : 'fade' }} />
        <Stack.Screen name="wrapped-history" options={{ headerShown: false, animation: reduceMotion ? 'none' : 'slide_from_right' }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
        <Stack.Screen name="diary/note" options={{ headerShown: false, animation: reduceMotion ? 'none' : 'slide_from_right' }} />
        <Stack.Screen
          name="onboarding"
          options={{
            animation: reduceMotion ? 'none' : 'fade',
            gestureEnabled: false,
            headerShown: false,
          }}
        />
        <Stack.Screen
          name="account"
          options={{
            presentation: process.env.EXPO_OS === 'ios' ? 'formSheet' : 'modal',
            sheetAllowedDetents: [0.75, 1],
            sheetGrabberVisible: true,
            headerShown: false,
            title: 'Conta e sincronização',
            contentStyle: { backgroundColor: isNight ? darkTheme.bg : colors.cream },
          }}
        />
        <Stack.Screen
          name="add-book"
          options={{
            presentation: process.env.EXPO_OS === 'ios' ? 'formSheet' : 'modal',
            sheetAllowedDetents: [0.75, 1],
            sheetGrabberVisible: true,
            headerShown: false,
            contentStyle: { height: '100%', width: '100%', flex: 1, backgroundColor: isNight ? darkTheme.bg : colors.cream },
          }}
        />
        <Stack.Screen
          name="book-progress"
          options={{
            presentation: 'card',
            animation: reduceMotion ? 'none' : 'slide_from_right',
            gestureEnabled: true,
            headerShown: false,
            contentStyle: { backgroundColor: isNight ? darkTheme.bg : colors.terracotta },
          }}
        />
        <Stack.Screen name="sticker-rewards" options={{headerShown:false}} />
        <Stack.Screen name="sticker-credits" options={{headerShown:false}} />
        <Stack.Screen name="reading-log" options={{ headerBackButtonDisplayMode: 'minimal', animation: reduceMotion ? 'none' : 'slide_from_right' }} />
        {/* The timer confirms exit before starting a pop. An interactive swipe would expose the previous screen first. */}
        <Stack.Screen name="book-scanner" options={{ headerShown: false }} />
        <Stack.Screen name="reading-timer" options={{ headerShown: false, animation: reduceMotion ? 'none' : 'slide_from_right', gestureEnabled: false }} />
        <Stack.Screen name="book-completion-activity" options={{ headerShown: false, animation: reduceMotion ? 'none' : 'slide_from_right' }} />
        <Stack.Screen name="book-collection" options={{ headerShown: false, animation: reduceMotion ? 'none' : 'slide_from_right' }} />
        <Stack.Screen name="book-journal" options={{ headerShown: false, animation: reduceMotion ? 'none' : 'slide_from_right' }} />
        <Stack.Screen name="reading-session" options={{ headerShown: false, animation: reduceMotion ? 'none' : 'slide_from_right' }} />
        <Stack.Screen name="subscription" options={{ headerShown: false, animation: reduceMotion ? 'none' : 'slide_from_right' }} />
        <Stack.Screen
          name="edit-profile"
          options={{
            presentation: 'card',
            animation: reduceMotion ? 'none' : 'slide_from_right',
            gestureEnabled: true,
            headerShown: false,
            contentStyle: { backgroundColor: isNight ? darkTheme.bg : colors.cream },
          }}
        />
        <Stack.Screen
          name="customize-room"
          options={{
            presentation: process.env.EXPO_OS === 'ios' ? 'formSheet' : 'modal',
            sheetAllowedDetents: [0.55, 0.85],
            sheetGrabberVisible: true,
            headerShown: false,
            contentStyle: { height: '100%', width: '100%', flex: 1, backgroundColor: isNight ? darkTheme.bg : colors.paper },
          }}
        />
        </Stack>
        <AppThemeContext.Provider value={overlayTheme}>
          <SaveFeedback />
          {!betaUnlockAll && <PlusUnlock />}
          <MonthlyWrappedLaunchDialog />
          <ChristmasGiftLaunchDialog />
          <MilestoneRewardModal />
          <AppDialog enabled={pathname !== '/account' && pathname !== '/book-reward' && pathname !== '/reading-session'} />
        </AppThemeContext.Provider>
      </ThemeProvider>
      </AppThemeContext.Provider>
      </AnalyticsProvider>
    </AuthProvider>
    </GestureHandlerRootView>
  );
}
