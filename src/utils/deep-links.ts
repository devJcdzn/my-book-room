const routes = new Set([
  '/', '/books', '/books/catalog', '/books/appearance', '/diary', '/diary/note',
  '/diary/collection', '/profile', '/activity', '/account', '/settings', '/edit-profile',
  '/customize-room', '/book-collection', '/book-journal', '/book-progress',
  '/book-scanner', '/add-book', '/reading-goals', '/reading-goal', '/reading-insights',
  '/reading-timer', '/reading-session', '/reading-log', '/book-completion-activity', '/plus',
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
  onboardingStatus: string; onboardingRewardPending?: boolean;
  completingBookId?: string; coverRewardBookId?: string;
}, pathname: string) {
  return ['completed', 'skipped'].includes(state.onboardingStatus)
    && !state.onboardingRewardPending && !state.completingBookId && !state.coverRewardBookId
    && !['/onboarding', '/onboarding-reward', '/book-reward', '/auth/callback', '/plus', '/notifications'].includes(pathname);
}
