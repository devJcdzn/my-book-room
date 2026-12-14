import AsyncStorage from '@react-native-async-storage/async-storage';
import { HimetricaProvider, useHimetrica } from '@himetrica/tracker-react-native/react';
import { nativeApplicationVersion, nativeBuildVersion } from 'expo-application';
import Constants from 'expo-constants';
import { useSegments } from 'expo-router';
import { useEffect, useRef, useState, type PropsWithChildren } from 'react';
import { AppState, Platform } from 'react-native';

import { useAuth } from './auth-provider';
import { loadAcquisitionAttribution } from '../services/acquisition';
import { connectAnalytics, initializeAnalytics, identifyAnalytics, retryAnalyticsIdentity, setAnalyticsAttribution, trackAnalyticsScreen, trackEvent } from '../services/analytics';
import { useLibraryStore } from '../store/library-store';

const apiKey = process.env.EXPO_PUBLIC_HIMETRICA_API_KEY;
const enabled = !__DEV__ && process.env.EXPO_PUBLIC_ENABLE_ANALYTICS === 'true' && Boolean(apiKey);
const appVersion = nativeApplicationVersion ?? Constants.expoConfig?.version ?? 'unknown';
const analyticsContext = {
  platform: Platform.OS,
  app_version: appVersion,
  build_number: nativeBuildVersion ?? 'unknown',
  release_track: process.env.EXPO_PUBLIC_RELEASE_TRACK ?? 'unknown',
};
const accountKey = 'nookly_analytics_account';

function AnalyticsBridge() {
  const client = useHimetrica();
  const { user, provider, isLoading, isAuthenticating } = useAuth();
  const name = useLibraryStore((state) => state.profile.name);
  const segments = useSegments();
  const route = JSON.stringify(segments);
  const recordedLaunch = useRef(false);
  const recordedAttribution = useRef(false);
  const [newAttribution, setNewAttribution] = useState<Awaited<ReturnType<typeof loadAcquisitionAttribution>>['value']>(null);

  useEffect(() => {
    const disconnect = connectAnalytics(client, analyticsContext,
      initializeAnalytics(client).then(() => AsyncStorage.getItem(accountKey)),
      (id) => id ? AsyncStorage.setItem(accountKey, id) : AsyncStorage.removeItem(accountKey));
    void loadAcquisitionAttribution().then((attribution) => {
      if (!attribution.value) return;
      setAnalyticsAttribution(attribution.value);
      if (attribution.captured) setNewAttribution(attribution.value);
    });
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') void retryAnalyticsIdentity();
    });
    return () => { subscription.remove(); disconnect(); };
  }, [client]);

  useEffect(() => {
    if (isLoading || isAuthenticating) return;
    void identifyAnalytics(user ? {
      userId: user.id,
      ...(name ? { name } : {}),
      ...(user.email ? { email: user.email } : {}),
      metadata: { ...(provider ? { provider } : {}), ...(user.created_at ? { created_at: user.created_at } : {}) },
    } : null)?.then(() => {
      if (!recordedLaunch.current) {
        recordedLaunch.current = true;
        trackEvent('app_opened');
      }
    });
  }, [isLoading, isAuthenticating, name, provider, user]);

  useEffect(() => {
    if (isLoading || isAuthenticating || !newAttribution || recordedAttribution.current) return;
    recordedAttribution.current = true;
    trackEvent('acquisition_attributed', newAttribution);
  }, [isAuthenticating, isLoading, newAttribution]);

  useEffect(() => {
    if (!isLoading) trackAnalyticsScreen(JSON.parse(route) as string[]);
  }, [isLoading, route]);
  return null;
}

export function AnalyticsProvider({ children }: PropsWithChildren) {
  if (!enabled) return children;
  return <HimetricaProvider apiKey={apiKey!} appVersion={appVersion} autoTrackScreens={false} enableLogging={false}>
    <AnalyticsBridge />
    {children}
  </HimetricaProvider>;
}
