import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import {
  buildAppCommunityLink,
  buildAppCommunityShareMessage,
  canResumeDeepLink,
  deepLinkDestination,
  normalizeCommunityHandle,
  widgetContainerState,
  widgetNavigationState,
} from '../src/utils/deep-links';

test('HTTPS and legacy links resolve to the same destination with query parameters', () => {
  for (const link of ['https://nooklyapp.site/app/book-progress?bookId=123',
    'https://www.nooklyapp.site/app/book-progress?bookId=123', 'mybookroom://book-progress?bookId=123',
    '/book-progress?bookId=123']) assert.equal(deepLinkDestination(link), '/book-progress?bookId=123');
  for (const link of ['https://nooklyapp.site/app/monthly-wrapped?month=2026-10',
    'mybookroom://monthly-wrapped?month=2026-10']) assert.equal(deepLinkDestination(link), '/monthly-wrapped?month=2026-10');
  for (const link of ['https://nooklyapp.site/app/wrapped-history',
    'mybookroom://wrapped-history']) assert.equal(deepLinkDestination(link), '/wrapped-history');
  assert.equal(deepLinkDestination('https://nooklyapp.site/app/'), '/');
});

test('foreign hosts, website pages, OAuth, malformed URLs and internal reward routes are rejected', () => {
  for (const link of ['https://evil.test/app/books', 'https://nooklyapp.site/privacy',
    'https://nooklyapp.site.evil.test/app/books', 'mybookroom://auth/callback?code=secret',
    'mybookroom://book-reward', 'https://user@nooklyapp.site/app/books', 'https://[',
    'javascript:alert(1)', 'mybookroom://unknown', 'https://nooklyapp.site/app/%2Fbooks']) {
    assert.equal(deepLinkDestination(link), undefined, link);
  }
});

test('destination waits for onboarding, rewards and onboarding paywall to finish', () => {
  const ready = { onboardingStatus: 'completed' };
  assert.equal(canResumeDeepLink(ready, '/'), true);
  assert.equal(canResumeDeepLink({ onboardingStatus: 'skipped' }, '/'), true);
  for (const status of ['not_started', 'in_progress']) assert.equal(canResumeDeepLink({ onboardingStatus: status }, '/'), false);
  for (const key of ['onboardingRewardPending', 'onboardingPaywallPending', 'coverRewardBookId', 'completingBookId']) {
    assert.equal(canResumeDeepLink({ ...ready, [key]: true }, '/'), false);
  }
  for (const path of ['/onboarding', '/onboarding-reward', '/book-reward', '/plus', '/auth/callback']) {
    assert.equal(canResumeDeepLink(ready, path), false);
  }
});

test('domain association files match the actual native application identifiers', () => {
  const config = JSON.parse(readFileSync('app.json', 'utf8')).expo;
  const apple = JSON.parse(readFileSync('landing/.well-known/apple-app-site-association', 'utf8'));
  assert.equal(apple.applinks.details[0].appIDs[0], `4T33U224F6.${config.ios.bundleIdentifier}`);
  const android = JSON.parse(readFileSync('landing/.well-known/assetlinks.json', 'utf8'))[0].target;
  assert.equal(android.package_name, config.android.package);
  assert.ok(android.sha256_cert_fingerprints.every((value: string) => /^(?:[A-F0-9]{2}:){31}[A-F0-9]{2}$/.test(value)));
  assert.deepEqual(config.ios.associatedDomains, ['applinks:nooklyapp.site', 'applinks:www.nooklyapp.site']);
});

test('pending destination waits for all rewards and resumes only after onboarding', () => {
  for (const status of ['not_started', 'in_progress']) {
    assert.equal(canResumeDeepLink({ onboardingStatus: status }, '/open-link'), false);
  }
  for (const status of ['completed', 'skipped']) {
    const state = { onboardingStatus: status };
    assert.equal(canResumeDeepLink(state, '/open-link'), true);
    for (const path of ['/onboarding-reward', '/book-reward', '/plus', '/auth/callback']) {
      assert.equal(canResumeDeepLink(state, path), false);
    }
    for (const pending of [{ onboardingRewardPending: true }, { onboardingPaywallPending: true }, { completingBookId: 'book' }, { coverRewardBookId: 'book' }]) {
      assert.equal(canResumeDeepLink({ ...state, ...pending }, '/'), false);
    }
  }
});

test('incoming destinations persist while OAuth callbacks bypass the queue', async (t) => {
  const module = require('node:module') as { _load: (request: string, parent: unknown, isMain: boolean) => unknown };
  const original = module._load;
  const saved = new Map<string, string>();
  t.mock.method(module, '_load', function(request: string, parent: unknown, isMain: boolean) {
    if (request === '@react-native-async-storage/async-storage') return {
      setItem: async (key: string, value: string) => { saved.set(key, value); },
    };
    if (request === 'expo-router' || request === '@/src/providers/auth-provider' || request === '@/src/store/library-store') return {};
    return original(request, parent, isMain);
  });
  const { receiveDeepLink } = require('../src/services/deep-links') as typeof import('../src/services/deep-links');
  assert.equal(await receiveDeepLink('https://nooklyapp.site/app/book-progress?bookId=123'), '/open-link');
  const pending = saved.get('nookly:pending-deep-link')!;
  assert.equal(JSON.parse(pending).path, '/book-progress?bookId=123');
  assert.equal(await receiveDeepLink('mybookroom://auth/callback?code=private'), '/auth/callback?code=private');
  assert.equal(await receiveDeepLink('mybookroom:///auth/callback?code=private'), '/auth/callback?code=private');
  assert.equal(saved.get('nookly:pending-deep-link'), pending);
  assert.equal(await receiveDeepLink('/'), '/');
  assert.equal(await receiveDeepLink(''), '/');
  assert.equal(saved.get('nookly:pending-deep-link'), pending);
  assert.equal(await receiveDeepLink('https://evil.test/app/books'), '/');
  assert.equal(saved.get('nookly:pending-deep-link'), pending);
  assert.equal(await receiveDeepLink('mybookroom://books?source=widget', false), '');
  assert.equal(JSON.parse(saved.get('nookly:pending-deep-link')!).origin, 'widget');
  assert.equal(JSON.parse(saved.get('nookly:pending-deep-link')!).path, '/books');
  assert.equal(await receiveDeepLink('mybookroom://book-progress?bookId=legacy', false), '');
  assert.equal(JSON.parse(saved.get('nookly:pending-deep-link')!).origin, 'widget');
  assert.equal(await receiveDeepLink('mybookroom:///?source=widget', true), '/open-link');
  assert.equal(JSON.parse(saved.get('nookly:pending-deep-link')!).path, '/');
});


test('widgets restauram a raiz e repetidos toques não acumulam páginas', () => {
  const { createRequire } = require('node:module') as typeof import('node:module');
  const localRequire = createRequire(import.meta.url);
  const { StackRouter } = localRequire('../node_modules/expo-router/build/react-navigation/routers/StackRouter.js');
  const { reset } = localRequire('../node_modules/expo-router/build/react-navigation/routers/CommonActions.js');
  const options = { routeNames: ['(tabs)', 'book-progress', 'open-link'], routeParamList: {}, routeGetIdList: {} };
  const stack = StackRouter({ initialRouteName: '(tabs)' });
  let state = stack.getInitialState(options);
  for (let count = 0; count < 5; count++) {
    state = stack.getRehydratedState(stack.getStateForAction(state, reset(widgetNavigationState('/book-progress?bookId=one')), options), options);
    assert.deepEqual(state.routes.map((route: { name: string }) => route.name), ['(tabs)', 'book-progress']);
  }
  state = stack.getRehydratedState(stack.getStateForAction(state, reset(widgetNavigationState('/books')), options), options);
  assert.deepEqual(state.routes.map((route: { name: string }) => route.name), ['(tabs)']);
  assert.equal(state.routes[0].state.index, 2);
  state = stack.getRehydratedState(stack.getStateForAction(state, reset(widgetNavigationState('/')), options), options);
  assert.equal(state.routes[0].state.index, 0);
});


test('atalho restaura dentro do __root real do Expo, sem deixar open-link preso', () => {
  const { createRequire } = require('node:module') as typeof import('node:module');
  const localRequire = createRequire(import.meta.url);
  const { StackRouter } = localRequire('../node_modules/expo-router/build/react-navigation/routers/StackRouter.js');
  const { reset } = localRequire('../node_modules/expo-router/build/react-navigation/routers/CommonActions.js');
  const options = { routeNames: ['__root', '_sitemap', '+not-found'], routeParamList: {}, routeGetIdList: {} };
  const stack = StackRouter({ initialRouteName: '__root' });
  const root = stack.getInitialState(options);
  assert.equal(stack.getStateForAction(root, reset(widgetNavigationState('/books')), options), null,
    'the previous reset was ignored by Expo because tabs do not belong to its internal navigator');
  for (const destination of ['/books', '/', '/book-progress?bookId=one']) {
    const next = stack.getRehydratedState(stack.getStateForAction(root, reset(widgetContainerState(destination, root)), options), options);
    assert.equal(next.routes.length, 1);
    assert.equal(next.routes[0].name, '__root');
    assert.equal(next.routes[0].key, root.routes[0].key);
    assert.equal(next.routes[0].state.routes[0].name, '(tabs)');
    assert.ok(!next.routes[0].state.routes.some((route: { name: string }) => route.name === 'open-link'));
  }
});

test('community handle links resolve to profile, room and library routes and validate handles', () => {
  assert.equal(normalizeCommunityHandle('  @Maria_Leitora '), 'maria_leitora');
  assert.equal(normalizeCommunityHandle('a'), undefined);
  assert.equal(normalizeCommunityHandle('maria/leitora'), undefined);

  assert.equal(buildAppCommunityLink('@Maria_Leitora'), 'https://nooklyapp.site/app/@maria_leitora');
  assert.equal(buildAppCommunityLink('maria', 'room'), 'https://nooklyapp.site/app/@maria/room');
  assert.equal(buildAppCommunityLink('maria', 'library'), 'https://nooklyapp.site/app/@maria/library');
  assert.equal(
    buildAppCommunityShareMessage('maria', 'room')?.message,
    'Visite meu cantinho de leitura no Nookly: https://nooklyapp.site/app/@maria/room',
  );

  for (const link of [
    'https://nooklyapp.site/app/@Maria_Leitora',
    'https://www.nooklyapp.site/app/@Maria_Leitora/',
    'mybookroom:///@maria_leitora',
    'mybookroom://@maria_leitora',
  ]) {
    assert.equal(deepLinkDestination(link), '/community?view=profile&handle=maria_leitora', link);
  }

  for (const link of [
    'https://nooklyapp.site/app/@maria/room',
    'mybookroom://@maria/room',
    'mybookroom:///@maria/room',
  ]) {
    assert.equal(deepLinkDestination(link), '/community?view=room&handle=maria', link);
  }

  assert.equal(
    deepLinkDestination('https://nooklyapp.site/app/@maria/library?bookTitle=Dom%20Casmurro'),
    '/community?view=library&handle=maria&bookTitle=Dom+Casmurro',
  );
  assert.equal(
    deepLinkDestination('https://nooklyapp.site/app/community?view=profile&handle=maria'),
    '/community?view=profile&handle=maria',
  );

  for (const invalid of [
    'https://nooklyapp.site/app/@a',
    'https://nooklyapp.site/app/@maria/settings',
    'https://nooklyapp.site/app/community?view=hacked',
    'https://nooklyapp.site/app/community?view=profile&handle=bad/handle',
    'https://nooklyapp.site/app/@maria:pass/room',
  ]) {
    assert.equal(deepLinkDestination(invalid), undefined, invalid);
  }
});
