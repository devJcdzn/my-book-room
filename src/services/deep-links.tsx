import { useNotifications } from '@/src/store/notification-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, type Href, usePathname, useRootNavigationState, useNavigationContainerRef } from 'expo-router';
import { useEffect, useRef } from 'react';
import { useAuth } from '@/src/providers/auth-provider';
import { useLibraryStore } from '@/src/store/library-store';
import { canResumeDeepLink, deepLinkDestination, readingDestination, widgetContainerState } from '@/src/utils/deep-links';

const key = 'nookly:pending-deep-link';
const pendingListeners = new Set<() => void>();
export async function receiveDeepLink(path: string, initial = true) {
  // A regular cold launch must not erase a link waiting for onboarding.
  if (!path || path === '/') return '/';
  // OAuth must reach its existing callback without saving credentials in storage.
  const callback = new URL(path, 'mybookroom://');
  const callbackPath = callback.hostname ? `/${callback.hostname}${callback.pathname}` : callback.pathname;
  if (callback.protocol === 'mybookroom:' && callbackPath === '/auth/callback') return callbackPath + callback.search;
  const destination = deepLinkDestination(path);
  if (!destination) return '/';
  const url = new URL(destination, 'mybookroom://');
  const widget = ['/', '/books', '/book-progress'].includes(url.pathname)
    && (url.searchParams.get('source') === 'widget' || !initial);
  if (widget) url.searchParams.delete('source');
  await AsyncStorage.setItem(key, JSON.stringify({ path: widget ? url.pathname + url.search : destination, at: Date.now(), ...(widget ? { origin: 'widget' } : {}) }));
  for (const listener of pendingListeners) listener();
  // Suppress React Navigation's automatic push for warm widget and session launches.
  return !initial && (widget || url.pathname === '/reading-timer') ? '' : '/open-link';
}

export function DeepLinkLifecycle() {
  const initialLaunch = useRef(true);
  const notificationHydrated = useNotifications(state => state.hydrated);
  const invitation = useNotifications(state => state.invitation);
  const hydrated = useLibraryStore(state => state._hasHydrated);
  const reward = useLibraryStore(state => state.onboardingRewardPending);
  const paywall = useLibraryStore(state => state.onboardingPaywallPending);
  const status = useLibraryStore(state => state.onboardingStatus);
  const completing = useLibraryStore(state => state.completingBookId);
  const cover = useLibraryStore(state => state.coverRewardBookId);
  const pathname = usePathname();
  const root = useRootNavigationState();
  const navigation = useNavigationContainerRef();
  const { isLoading } = useAuth();
  useEffect(() => {
    let active = true;
    let draining = false;
    let retry = false;
    const drain = async () => {
      if (!active || draining || !notificationHydrated || invitation === 'pending' || !hydrated || isLoading || reward || completing || cover || !root?.key
        || !canResumeDeepLink(useLibraryStore.getState(), pathname)) return;
      draining = true;
      try {
        const raw = await AsyncStorage.getItem(key);
        if (!active || !canResumeDeepLink(useLibraryStore.getState(), pathname)) return;
        const initial = initialLaunch.current;
        initialLaunch.current = false;
        if (!raw) {
          const state = useLibraryStore.getState();
          if (pathname === '/open-link') router.replace('/(tabs)');
          else if (initial && pathname === '/' && state.activeReadingTimer && state.focusSessionId === state.activeReadingTimer.id) {
            router.push('/reading-timer');
          }
          return;
        }
        const pending = JSON.parse(raw) as { path?: string; at?: number; origin?: string };
        const destination = typeof pending.path === 'string' ? deepLinkDestination(pending.path) : undefined;
        if (await AsyncStorage.getItem(key) !== raw || !active) return;
        await AsyncStorage.removeItem(key);
        const valid = destination && typeof pending.at === 'number'
          && Date.now() - pending.at >= 0 && Date.now() - pending.at < 86400000;
        if (active) {
          if (valid && destination.split('?')[0] === '/reading-timer') {
            const id = new URL(destination, 'mybookroom://').searchParams.get('sessionId');
            const target = readingDestination(useLibraryStore.getState(), id);
            if (target !== pathname) router.dismissTo(target);
          } else if (valid && pending.origin === 'widget') navigation.resetRoot(widgetContainerState(destination, navigation.getRootState()));
          else router.replace(valid ? destination as Href : '/(tabs)');
        }
      } catch {
        if (active && pathname === '/open-link') router.replace('/(tabs)');
      }
      finally { draining = false; if (active && retry) { retry = false; void drain(); } }
    };
    const changed = () => { if (draining) retry = true; else void drain(); };
    pendingListeners.add(changed);
    changed();
    return () => { active = false; pendingListeners.delete(changed); };
  }, [notificationHydrated, invitation, hydrated, isLoading, root?.key, pathname, reward, paywall, status, completing, cover, navigation]);
  return null;
}
