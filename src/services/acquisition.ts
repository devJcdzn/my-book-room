import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import * as Linking from 'expo-linking';
import { NativeModules, Platform } from 'react-native';

export type AcquisitionAttribution = {
  acquisition_source: string;
  acquisition_medium?: string;
  campaign?: string;
  campaign_id?: number;
  ad_group_id?: number;
  keyword_id?: number;
  ad_id?: number;
  placement?: string;
};

const storageKey = 'nookly_acquisition_attribution';

const fromParams = (params: URLSearchParams): AcquisitionAttribution | null => {
  const source = params.get('utm_source');
  if (!source) return null;
  return {
    acquisition_source: source,
    ...(params.get('utm_medium') ? { acquisition_medium: params.get('utm_medium')! } : {}),
    ...(params.get('utm_campaign') ? { campaign: params.get('utm_campaign')! } : {}),
  };
};

export const parseInstallReferrer = (referrer: string) => fromParams(new URLSearchParams(referrer));

export const parseCampaignUrl = (url: string) => {
  try { return fromParams(new URL(url).searchParams); }
  catch { return null; }
};

async function captureAttribution(): Promise<AcquisitionAttribution | null> {
  const initialUrl = await Linking.getInitialURL();
  const campaign = initialUrl ? parseCampaignUrl(initialUrl) : null;
  if (campaign) return campaign;

  if (Platform.OS === 'android') {
    const referrer = await Application.getInstallReferrerAsync();
    return parseInstallReferrer(referrer) ?? { acquisition_source: 'google_play', acquisition_medium: 'organic' };
  }

  if (Platform.OS === 'ios') {
    const module = NativeModules.AppleAdsAttribution as {
      getAdServicesAttributionData?: () => Promise<Record<string, unknown>>;
    } | undefined;
    if (!module?.getAdServicesAttributionData) return null;
    const data = await module.getAdServicesAttributionData();
    if (data.attribution !== true) return { acquisition_source: 'app_store', acquisition_medium: 'organic' };
    return {
      acquisition_source: 'apple_ads',
      acquisition_medium: 'paid_search',
      ...(typeof data.campaignId === 'number' ? { campaign_id: data.campaignId } : {}),
      ...(typeof data.adGroupId === 'number' ? { ad_group_id: data.adGroupId } : {}),
      ...(typeof data.keywordId === 'number' ? { keyword_id: data.keywordId } : {}),
      ...(typeof data.adId === 'number' ? { ad_id: data.adId } : {}),
      ...(typeof data.supplyPlacement === 'string' ? { placement: data.supplyPlacement } : {}),
    };
  }

  return null;
}

export async function loadAcquisitionAttribution() {
  const stored = await AsyncStorage.getItem(storageKey);
  if (stored) return { value: JSON.parse(stored) as AcquisitionAttribution, captured: false };
  try {
    const value = await captureAttribution();
    if (!value) return { value: null, captured: false };
    await AsyncStorage.setItem(storageKey, JSON.stringify(value));
    return { value, captured: true };
  } catch {
    return { value: null, captured: false };
  }
}
