export const APP_DEEP_LINK_BASE = 'https://nooklyapp.site/app';
export type AppCommunitySection = 'profile' | 'room' | 'library';

const COMMUNITY_HANDLE_PATTERN = /^[a-z0-9._-]{2,32}$/;
const COMMUNITY_VIEWS = new Set([
  'profile', 'room', 'library', 'search', 'notifications', 'settings', 'visitors', 'blocked',
]);

export function normalizeCommunityHandle(input?: string | null): string | undefined {
  const normalized = input?.trim().replace(/^@+/, '').toLowerCase();
  if (!normalized || !COMMUNITY_HANDLE_PATTERN.test(normalized)) return undefined;
  return normalized;
}

export function buildAppCommunityLink(
  handle: string,
  section: AppCommunitySection = 'profile',
): string | undefined {
  const clean = normalizeCommunityHandle(handle);
  if (!clean) return undefined;
  if (section === 'profile') return `${APP_DEEP_LINK_BASE}/@${clean}`;
  return `${APP_DEEP_LINK_BASE}/@${clean}/${section}`;
}

export function buildAppCommunityShareMessage(
  handle: string,
  section: AppCommunitySection = 'profile',
): { url: string; message: string; title: string } | undefined {
  const url = buildAppCommunityLink(handle, section);
  if (!url) return undefined;
  if (section === 'room') {
    return {
      url,
      title: 'Meu cantinho no Nookly',
      message: `Visite meu cantinho de leitura no Nookly: ${url}`,
    };
  }
  if (section === 'library') {
    return {
      url,
      title: 'Minha biblioteca no Nookly',
      message: `Veja minha biblioteca no Nookly: ${url}`,
    };
  }
  return {
    url,
    title: 'Meu perfil no Nookly',
    message: `Veja meu perfil de leitura no Nookly: ${url}`,
  };
}

const routes = new Set([
  '/', '/books', '/books/catalog', '/books/appearance', '/diary', '/diary/note',
  '/diary/collection', '/profile', '/activity', '/account', '/settings', '/edit-profile',
  '/customize-room', '/book-collection', '/book-journal', '/book-progress',
  '/book-scanner', '/add-book', '/reading-goals', '/reading-goal', '/reading-insights',
  '/monthly-wrapped', '/wrapped-history', '/reading-timer', '/reading-session', '/reading-log',
  '/book-completion-activity', '/plus', '/community',
]);

// Only published app routes are accepted; website pages and OAuth codes aren't queued.
export function deepLinkDestination(input: string): string | undefined {
  try {
    const url = new URL(input, 'mybookroom://');
    if (url.username || url.password) return;
    let path: string;
    if (url.protocol === 'https:' && ['nooklyapp.site', 'www.nooklyapp.site'].includes(url.hostname)) {
      if (!url.pathname.startsWith('/app/')) return;
      path = url.pathname.slice(4);
    } else if (url.protocol === 'mybookroom:') {
      const bareAtHandle = /^mybookroom:\/\/@/i.test(input.trim());
      path = bareAtHandle
        ? `/@${url.hostname}${url.pathname}`
        : url.hostname ? `/${url.hostname}${url.pathname}` : url.pathname;
    } else return;
    path = path.replace(/\/$/, '') || '/';
    const handleMatch = path.match(/^\/@([a-z0-9._-]{2,32})(?:\/(room|library))?$/i);
    if (handleMatch) {
      const handle = normalizeCommunityHandle(handleMatch[1]);
      if (!handle) return;
      const section = (handleMatch[2]?.toLowerCase() as AppCommunitySection | undefined) ?? 'profile';
      const params = new URLSearchParams({ view: section, handle });
      const bookTitle = url.searchParams.get('bookTitle')?.trim();
      if (section === 'library' && bookTitle) params.set('bookTitle', bookTitle);
      return `/community?${params.toString()}`;
    }
    if (!routes.has(path)) return;
    if (path === '/community') {
      const view = url.searchParams.get('view') ?? 'search';
      if (!COMMUNITY_VIEWS.has(view)) return;
      const handle = url.searchParams.get('handle');
      if (handle !== null && !normalizeCommunityHandle(handle)) return;
    }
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

export function readingDestination(state: {
  activeReadingTimer?: { id: string; phase: string };
  focusSessionId?: string;
}, requestedId?: string | null) {
  const timer = state.activeReadingTimer;
  if (!timer || (requestedId && timer.id !== requestedId)) return '/';
  return timer.phase === 'review' || state.focusSessionId === timer.id ? '/reading-timer' : '/';
}
