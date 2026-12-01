const routes = new Set([
  '/', '/books', '/books/catalog', '/books/appearance', '/diary', '/diary/note',
  '/diary/collection', '/profile', '/activity', '/account', '/settings', '/edit-profile',
  '/customize-room', '/book-collection', '/book-journal', '/book-progress',
  '/book-scanner', '/add-book', '/reading-goals', '/reading-goal', '/reading-insights',
  '/monthly-wrapped', '/wrapped-history', '/reading-timer', '/reading-session', '/reading-log',
  '/book-completion-activity', '/plus',
]);

// Only published app routes are accepted; website pages and OAuth codes aren't queued.
export function deepLinkDestination(input: string): string | undefined {
  try {
    const url = new URL(input, 'mybookroom://');
    let path: string;
    if (url.protocol === 'https:' && ['nooklyapp.site', 'www.nooklyapp.site'].includes(url.hostname)) {
      if (!url.pathname.startsWith('/app/')) return;
      path = url.pathname.slice(4);
    } else if (url.protocol === 'mybookroom:') {
      path = url.hostname ? `/${url.hostname}${url.pathname}` : url.pathname;
    } else return;
    path = path.replace(/\/$/, '') || '/';
    if (!routes.has(path) || url.username || url.password) return;
    return path + url.search;
  } catch { return; }
}

export function canResumeDeepLink(state: {
  onboardingStatus: string; onboardingRewardPending?: boolean; onboardingPaywallPending?: boolean;
  completingBookId?: string; coverRewardBookId?: string;
}, pathname: string) {
  return ['completed', 'skipped'].includes(state.onboardingStatus)
    && !state.onboardingRewardPending && !state.onboardingPaywallPending && !state.completingBookId && !state.coverRewardBookId
    && !['/onboarding', '/onboarding-reward', '/book-reward', '/auth/callback', '/plus', '/notifications', '/monthly-wrapped'].includes(pathname);
}

// Widgets are entry points, not extra history entries on top of an existing flow.
export function widgetNavigationState(destination: string) {
  const url = new URL(destination, 'mybookroom://');
  const library = url.pathname === '/books';
  const tabs = { name: '(tabs)' as const, state: { index: library ? 2 : 0,
    routes: [{ name: 'index' }, { name: 'diary' }, { name: 'books', state: { index: 0, routes: [{ name: 'index' }] } }, { name: 'activity' }, { name: 'profile' }] } };
  const bookId = url.pathname === '/book-progress' ? url.searchParams.get('bookId') : null;
  return bookId ? { index: 1, routes: [tabs, { name: 'book-progress' as const, params: { bookId } }] }
    : { index: 0, routes: [tabs] };
}

// Expo SDK 57 wraps app/_layout in its own __root navigator.
export function widgetContainerState(destination: string, root: { routes: readonly { key: string; name: string }[] }) {
  const app = root.routes.find(route => route.name === '__root');
  const state = widgetNavigationState(destination);
  return app ? { index: 0, routes: [{ ...app, state }] } : state;
}
