import { useNotifications } from '@/src/store/notification-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router, type Href, usePathname, useRootNavigationState } from 'expo-router';
import { useEffect } from 'react';
import { useAuth } from '@/src/providers/auth-provider';
import { useLibraryStore } from '@/src/store/library-store';
import { canResumeDeepLink, deepLinkDestination } from '@/src/utils/deep-links';

const key = 'nookly:pending-deep-link';
export async function receiveDeepLink(path: string) {
  // A regular cold launch must not erase a link waiting for onboarding.
  if (!path || path === '/') return '/';
  // OAuth must reach its existing callback without saving credentials in storage.
  const callback = new URL(path, 'mybookroom://');
  const callbackPath = callback.hostname ? `/${callback.hostname}${callback.pathname}` : callback.pathname;
  if (callback.protocol === 'mybookroom:' && callbackPath === '/auth/callback') return callbackPath + callback.search;
  const destination = deepLinkDestination(path);
  if (!destination) return '/';
  await AsyncStorage.setItem(key, JSON.stringify({ path: destination, at: Date.now() }));
  return '/open-link';
}

export function DeepLinkLifecycle() {
  const notificationHydrated = useNotifications(state => state.hydrated);
  const invitation = useNotifications(state => state.invitation);
  const hydrated = useLibraryStore(state => state._hasHydrated);
  const reward = useLibraryStore(state => state.onboardingRewardPending);
  const status = useLibraryStore(state => state.onboardingStatus);
  const completing = useLibraryStore(state => state.completingBookId);
  const cover = useLibraryStore(state => state.coverRewardBookId);
  const pathname = usePathname();
  const root = useRootNavigationState();
  const { isLoading } = useAuth();
  useEffect(() => {
    let active = true;
    let draining = false;
    const drain = async () => {
      if (!active || draining || !notificationHydrated || invitation === 'pending' || !hydrated || isLoading || reward || completing || cover || !root?.key
        || !canResumeDeepLink(useLibraryStore.getState(), pathname)) return;
      draining = true;
      try {
        const raw = await AsyncStorage.getItem(key);
        if (!active || !canResumeDeepLink(useLibraryStore.getState(), pathname)) return;
        if (!raw) { if (pathname === '/open-link') router.replace('/(tabs)'); return; }
        const pending = JSON.parse(raw) as { path?: string; at?: number };
        const destination = typeof pending.path === 'string' ? deepLinkDestination(pending.path) : undefined;
        if (await AsyncStorage.getItem(key) !== raw || !active) return;
        await AsyncStorage.removeItem(key);
        if (active) router.replace(destination && typeof pending.at === 'number'
          && Date.now() - pending.at >= 0 && Date.now() - pending.at < 86400000
          ? destination as Href : '/(tabs)');
      } catch {
        if (active && pathname === '/open-link') router.replace('/(tabs)');
      }
      finally { draining = false; }
    };
    const changed = () => { void drain(); };
    changed();
    return () => { active = false; };
  }, [notificationHydrated, invitation, hydrated, isLoading, root?.key, pathname, reward, status, completing, cover]);
  return null;
}
