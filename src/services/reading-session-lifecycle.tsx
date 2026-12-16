import { useEffect } from 'react';
import { AppState } from 'react-native';
import { router, usePathname, useRootNavigationState } from 'expo-router';
import { TOUR } from '@/src/utils/onboarding';
import { useAuth } from '@/src/providers/auth-provider';
import { useLibraryStore } from '@/src/store/library-store';
import { readNativeTimer, readingSessionNative, type NativeTimerState } from '@/src/services/reading-session-native';

export function ReadingSessionLifecycle() {
  const hydrated = useLibraryStore(state => state._hasHydrated);
  const root = useRootNavigationState();
  const pathname = usePathname();
  const { isLoading } = useAuth();
  useEffect(() => {
    const native = readingSessionNative();
    if (!native || !hydrated) return;
    let alive = true;
    let reconciling = false;
    let activeScope: string | undefined;
    let coverKey = '';
    let requestedSession = '';
    const reconcile = () => {
      if (!alive || reconciling) return;
      reconciling = true;
      try {
        const store = useLibraryStore.getState();
        const scope = useLibraryStore.persist.getOptions().name!;
        // Commands already update native controls. Re-activate only on entry, account switch or resume.
        const snapshot: NativeTimerState = activeScope === scope
          ? JSON.parse(native.read(scope))
          : readNativeTimer(scope, store.activeReadingTimer)!;
        activeScope = scope;
        const timer = snapshot.timer ?? undefined;
        if (JSON.stringify(timer, timer && Object.keys(timer).sort()) !== JSON.stringify(store.activeReadingTimer, store.activeReadingTimer && Object.keys(store.activeReadingTimer).sort())) {
          const step = store.onboardingStep;
          const guided = store.onboardingStatus === 'in_progress' && timer?.bookId === store.activeBookId;
          useLibraryStore.setState({ activeReadingTimer: timer,
            ...(guided && step === TOUR.pause && timer?.phase === 'paused' ? { onboardingStep: TOUR.resume } : {}),
            ...(guided && step === TOUR.resume && timer?.phase === 'running' ? { onboardingStep: TOUR.memory } : {}),
          });
        }
        if (timer && timer.phase !== 'review' && AppState.currentState === 'active' && requestedSession !== `${scope}:${timer.id}`) {
          requestedSession = `${scope}:${timer.id}`;
          native.requestControls();
        }
        if (timer && snapshot.pendingReview && root?.key && !isLoading && pathname !== '/auth/callback' && AppState.currentState === 'active') {
          router.navigate({ pathname: '/reading-timer', params: { sessionId: timer.id, fromRoom: '1' } });
        }
        const book = timer && store.books.find(book => book.id === timer.bookId);
        const key = timer ? `${scope}:${timer.id}:${book?.artwork?.faces.cover?.version ?? book?.coverUrl ?? ''}` : '';
        if (timer && book && key !== coverKey) {
          coverKey = key;
          void cacheSessionCover(scope, timer.id, book).then(uri => {
            if (alive && uri) return native.setCover(scope, timer.id, uri);
          }).catch(() => { /* Missing artwork never blocks a reading session. */ });
        }
      } catch (error) { console.warn('Não foi possível sincronizar os controles da sessão.', error); }
      finally { reconciling = false; }
    };
    reconcile();
    const unsubscribe = useLibraryStore.subscribe((state, previous) => {
      if (state.activeReadingTimer !== previous.activeReadingTimer || state.books !== previous.books) reconcile();
    });
    const event = native.addListener('onChange', reconcile);
    const app = AppState.addEventListener('change', state => {
      if (state !== 'active') return;
      activeScope = undefined;
      reconcile();
    });
    return () => { alive = false; unsubscribe(); event.remove(); app.remove(); };
  }, [hydrated, root?.key, pathname, isLoading]);
  return null;
}

async function cacheSessionCover(scope: string, id: string, book: import('@/src/types/book').Book) {
  const { resolveBookTexture } = await import('@/src/services/book-textures');
  const { supabase } = await import('@/src/services/supabase');
  const photo = book.artwork?.faces.cover;
  const userScope = scope.split('user:')[1] ?? 'guest';
  const preferred = photo ? await resolveBookTexture(supabase, userScope, photo).catch(() => undefined) : undefined;
  const { Directory, File, Paths } = await import('expo-file-system');
  const candidates = [...new Set([preferred, photo?.localUri, book.coverUrl].filter((uri): uri is string => Boolean(uri)))];
  for (const uri of candidates) {
    try {
      if (uri.startsWith('file:')) { if (new File(uri).exists) return uri; continue; }
      const directory = new Directory(Paths.cache, 'reading-session');
      directory.create({ intermediates: true, idempotent: true });
      const file = new File(directory, `${id.replace(/[^a-zA-Z0-9_-]/g, '_')}.jpg`);
      return (await File.downloadFileAsync(uri, file, { idempotent: true })).uri;
    } catch { /* Try the official cover only after the scanned one is unavailable. */ }
  }
  return undefined;
}
