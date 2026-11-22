import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync } from 'node:fs';
import { deepLinkDestination, canResumeDeepLink } from '../src/utils/deep-links';

test('HTTPS and legacy links resolve to the same destination with query parameters', () => {
  for (const link of ['https://nooklyapp.site/app/book-progress?bookId=123',
    'https://www.nooklyapp.site/app/book-progress?bookId=123', 'mybookroom://book-progress?bookId=123',
    '/book-progress?bookId=123']) assert.equal(deepLinkDestination(link), '/book-progress?bookId=123');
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
  for (const key of ['onboardingRewardPending', 'coverRewardBookId', 'completingBookId']) {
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
    for (const pending of [{ onboardingRewardPending: true }, { completingBookId: 'book' }, { coverRewardBookId: 'book' }]) {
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
});
