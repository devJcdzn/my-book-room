import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { router } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { PurchasesOffering } from 'react-native-purchases';
import { PrimaryButton } from '@/src/components/primary-button';
import { showAlert } from '@/src/components/app-dialog';
import { PlusPendingRelease, type PlusReleaseState } from '@/src/components/plus-pending-release';
import { getLibraryPalette } from '@/src/library-palette';
import { completePlusPurchase, confirmPlusPurchase, getPlusPurchaseDiagnostics, type PlusPurchaseDiagnostics } from '@/src/services/collection-purchases';
import { trackEvent } from '@/src/services/analytics';
import { useCollectionPurchases } from '@/src/services/collection-access';
import { colors, controls, darkTheme, nooklyWordmark, radii, typography } from '@/src/theme';
import { PLUS_FEATURES, PLUS_GENERAL_PAYWALL, type PlusFeature, type PlusOutcome } from '@/src/utils/plus-paywall';

const FEATURE_HERO_ART = {
  general: require('@/assets/onboarding/niko-reading.webp'),
  routine: require('@/assets/onboarding/niko-rhythm.webp'),
  favorites: require('@/assets/onboarding/book-stack.webp'),
} as const;

export function ContextualPlusPaywall({
  feature = null,
  offering,
  loading = false,
  errorMessage = '',
  fromOnboarding = false,
  night,
  accountId,
  onClose,
}: {
  feature?: PlusFeature | null;
  offering?: PurchasesOffering;
  loading?: boolean;
  errorMessage?: string;
  fromOnboarding?: boolean;
  night: boolean;
  accountId: string | null;
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const [period, setPeriod] = useState<'annual' | 'monthly'>('annual');
  const [compareWithPlus, setCompareWithPlus] = useState(true);
  const [working, setWorking] = useState<'purchase' | 'restore' | null>(null);
  const submitting = useRef(false);
  const releasing = useRef(false);
  const mounted = useRef(true);
  const [release, setRelease] = useState<PlusReleaseState | null>(null);
  const [diagnostics, setDiagnostics] = useState<PlusPurchaseDiagnostics | null>(null);
  const busy = useCollectionPurchases(state => state.busy);
  useEffect(() => () => { mounted.current = false; }, []);
  useEffect(() => {
    trackEvent('plus_paywall_opened', {
      source: fromOnboarding ? 'onboarding' : feature ? 'contextual' : 'general',
      feature: feature ?? 'general',
    });
  }, [feature, fromOnboarding]);

  const specific = feature ? PLUS_FEATURES[feature] : null;
  const copy = specific ?? PLUS_GENERAL_PAYWALL;

  // Distinctive Botanical Sage Canvas from Nookly's Library Palette
  const sageTheme = getLibraryPalette('sage')[night ? 'dark' : 'light'];
  const pageBg = sageTheme.background;
  const surface = sageTheme.surface;
  const softSurface = sageTheme.mutedSurface;
  const ink = sageTheme.text;
  const muted = sageTheme.mutedText;
  const border = sageTheme.border;
  const line = sageTheme.border;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const selection = night ? darkTheme.selection : colors.sageSoft;
  const terracotta = night ? darkTheme.accent : colors.terracotta;

  const selected = offering?.[period];

  const haptic = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
  };

  const complete = async (restore = false) => {
    if (submitting.current || busy || (!restore && !selected)) return;
    if (!accountId) {
      showAlert('Conecte sua conta', 'Entre com Apple ou Google antes de assinar para vincular suas compras.');
      return;
    }
    submitting.current = true;
    setWorking(restore ? 'restore' : 'purchase');
    try {
      const result = await completePlusPurchase(accountId, restore ? undefined : selected!, feature);
      if (result === 'active') onClose();
      else if (result === 'inactive' && restore) showAlert(
        'Nenhuma assinatura ativa',
        'Nenhum plano Nookly+ ativo foi encontrado na conta da loja. Confira a conta usada na compra.',
      );
      else if (result === 'inactive') void awaitRelease();
      else if (result === 'stale') showAlert('Sua conta mudou', 'Volte e abra os planos novamente para continuar com sua conta atual.');
    } catch (error) {
      const failure = error as { userCancelled?: boolean; code?: string; message?: string };
      if (!failure.userCancelled) {
        const { PURCHASES_ERROR_CODE } = await import('react-native-purchases');
        if (failure.code === PURCHASES_ERROR_CODE.PAYMENT_PENDING_ERROR) setRelease('approval');
        else showAlert('Não foi possível continuar', failure.message || 'Verifique sua conexão e tente novamente.');
      }
    } finally {
      submitting.current = false;
      setWorking(null);
    }
  };

  // The store already charged: keep the reader informed while the entitlement arrives.
  const awaitRelease = async () => {
    if (!accountId || releasing.current) return;
    releasing.current = true;
    setRelease('checking');
    try {
      const result = await confirmPlusPurchase(accountId);
      if (!mounted.current) return;
      setDiagnostics(getPlusPurchaseDiagnostics());
      if (result === 'active') { setRelease(null); onClose(); }
      else if (result === 'stale') {
        setRelease(null);
        showAlert('Sua conta mudou', 'Volte e abra os planos novamente para continuar com sua conta atual.');
      } else setRelease('delayed');
    } finally {
      releasing.current = false;
    }
  };

  const legalLink = (page: 'terms' | 'privacy') => {
    void Linking.openURL(`https://www.nooklyapp.site/${page}.html`).catch(() =>
      showAlert('Não foi possível abrir o link', 'Tente novamente em instantes.'),
    );
  };

  const heroArt = FEATURE_HERO_ART[feature ?? 'general'];

  return (
    <View style={{ flex: 1, backgroundColor: pageBg }}>
      <View style={[styles.header, { paddingTop: insets.top + 8 }]}>
        <Text accessibilityRole="header" style={[styles.wordmark, { color: ink }]}>nookly</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={fromOnboarding ? 'Continuar grátis' : 'Fechar planos'}
          onPress={onClose}
          style={({ pressed }) => [
            fromOnboarding ? styles.continueFree : [styles.close, { backgroundColor: surface, borderColor: line }],
            pressed && controls.buttonPressed,
          ]}
        >
          {fromOnboarding
            ? <Text style={{ color: accent, fontSize: 16, fontWeight: '600' }}>Continuar grátis</Text>
            : <Ionicons name="close" size={20} color={ink} />}
        </Pressable>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {specific ? (
          <>
            <View style={styles.heroHeader}>
              <Text style={[styles.eyebrow, { color: accent }]}>{specific.eyebrow}</Text>
              <Text accessibilityRole="header" style={[styles.title, { color: ink }]}>{specific.title}</Text>
            </View>

            <View style={[styles.compareTrack, { backgroundColor: softSurface }]}>
              {([
                { id: false, label: specific.withoutLabel },
                { id: true, label: specific.withLabel },
              ] as const).map(option => {
                const active = compareWithPlus === option.id;
                return (
                  <Pressable
                    key={String(option.id)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      if (!active) haptic();
                      setCompareWithPlus(option.id);
                    }}
                    style={({ pressed }) => [
                      styles.compareSegment,
                      active && { backgroundColor: option.id ? accent : surface },
                      pressed && controls.buttonPressed,
                    ]}
                  >
                    <Text
                      style={[
                        styles.compareLabel,
                        { color: active ? (option.id ? (night ? darkTheme.bg : colors.white) : ink) : muted },
                        active && styles.compareLabelActive,
                      ]}
                    >
                      {option.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.nicheStage}>
              <Image
                source={heroArt}
                contentFit="contain"
                style={[styles.nicheHeroImage, !compareWithPlus && { opacity: 0.42 }]}
                accessible={false}
              />
              <View style={styles.bigStatWrap}>
                <Text style={[styles.bigStatValue, { color: compareWithPlus ? ink : muted }]}>
                  {compareWithPlus ? specific.statValue : specific.withoutStatValue}
                </Text>
                <Text style={[styles.bigStatLabel, { color: compareWithPlus ? accent : muted }]}>
                  {compareWithPlus ? specific.statLabel : specific.withoutStatLabel}
                </Text>
              </View>
            </View>

            <View style={[styles.outcomesList, !compareWithPlus && { opacity: 0.48 }]}>
              {specific.outcomes.map((item) => (
                <OutcomeCard
                  key={item.title}
                  item={item}
                  surface={surface}
                  border={border}
                  selection={softSurface}
                  accent={accent}
                  ink={ink}
                  muted={muted}
                />
              ))}
            </View>
          </>
        ) : (
          <>
            <View style={styles.generalHero}>
              <Image source={heroArt} contentFit="contain" style={styles.generalHeroImage} accessible={false} />
              {!fromOnboarding && <Text style={[styles.eyebrow, { color: accent }]}>{PLUS_GENERAL_PAYWALL.eyebrow}</Text>}
              <Text accessibilityRole="header" style={[styles.title, { color: ink }]}>{fromOnboarding ? 'Conheça o Nookly+' : PLUS_GENERAL_PAYWALL.title}</Text>
              <Text style={[styles.description, { color: muted }]}>{fromOnboarding ? 'Sua estante, o diário e os Insights são gratuitos. A assinatura acrescenta dois recursos.' : PLUS_GENERAL_PAYWALL.description}</Text>
            </View>

            <View style={styles.outcomesList}>
              {PLUS_GENERAL_PAYWALL.outcomes.map((item) => (
                <OutcomeCard
                  key={item.title}
                  item={item}
                  surface={surface}
                  border={border}
                  selection={softSurface}
                  accent={accent}
                  ink={ink}
                  muted={muted}
                />
              ))}
            </View>
          </>
        )}

      </ScrollView>

      <View style={[styles.footer, { backgroundColor: surface, borderTopColor: border }]}>
        {offering ? (
          <>
            <View accessibilityRole="radiogroup" style={styles.plans}>
              {(['annual', 'monthly'] as const).map(value => {
                const pack = offering[value];
                if (!pack) return null;
                const active = period === value;
                const isAnnual = value === 'annual';
                return (
                  <Pressable
                    key={value}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: active, disabled: Boolean(working) }}
                    disabled={Boolean(working)}
                    onPress={() => {
                      haptic();
                      setPeriod(value);
                      if (!active) trackEvent('plus_plan_selected', { plan: value, feature: feature ?? 'general' });
                    }}
                    style={({ pressed }) => [
                      styles.plan,
                      {
                        backgroundColor: active ? selection : softSurface,
                        borderColor: active ? accent : line,
                        borderWidth: active ? 2 : 1,
                      },
                      pressed && controls.buttonPressed,
                    ]}
                  >
                    {isAnnual && (
                      <View style={[styles.planBadge, { backgroundColor: terracotta }]}>
                        <Text style={styles.planBadgeText}>Mais escolhido</Text>
                      </View>
                    )}
                    <View style={styles.planHeaderRow}>
                      <Ionicons name={active ? 'checkmark-circle' : 'ellipse-outline'} size={19} color={active ? accent : muted} />
                      <Text style={[styles.planName, { color: ink }]}>{isAnnual ? 'Anual' : 'Mensal'}</Text>
                    </View>
                    <Text style={[styles.price, { color: active ? accent : muted }]}>
                      {pack.product.priceString}
                      <Text style={{ fontWeight: '400', color: muted }}> {isAnnual ? '/ ano' : '/ mês'}</Text>
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <PrimaryButton
              label={accountId ? copy.action : 'Conectar conta para continuar'}
              onPress={() => accountId ? void complete() : router.push('/account')}
              loading={working === 'purchase'}
              disabled={busy || working === 'restore' || !selected}
              isNight={night}
            />

            <Text style={[styles.legalCaption, { color: muted }]}>
              {selected ? `${selected.product.priceString} ${period === 'annual' ? 'por ano' : 'por mês'}. ` : ''}
              Renovação automática. Cancele quando quiser na loja.
            </Text>
          </>
        ) : (
          <View style={styles.fallbackFooter}>
            {loading ? (
              <View style={styles.loadingRow}>
                <ActivityIndicator size="small" color={accent} />
                <Text style={[styles.loadingText, { color: muted }]}>Carregando planos…</Text>
              </View>
            ) : errorMessage ? (
              <Text style={[styles.errorText, { color: muted }]}>{errorMessage}</Text>
            ) : null}
            <PrimaryButton
              label={!accountId ? 'Conectar conta para assinar' : fromOnboarding ? 'Ir para minha sala' : 'Voltar'}
              onPress={() => !accountId ? router.push('/account') : onClose()}
              isNight={night}
            />
          </View>
        )}

        <View style={[styles.links, { paddingBottom: Math.max(insets.bottom, 10) }]}>
          {offering ? (
            <Pressable accessibilityRole="button" disabled={busy || Boolean(working)} onPress={() => void complete(true)} style={styles.link}>
              <Text style={[styles.linkText, { color: accent, fontWeight: '600' }]}>
                {working === 'restore' ? 'Restaurando…' : 'Restaurar compras'}
              </Text>
            </Pressable>
          ) : null}
          <Pressable accessibilityRole="link" onPress={() => legalLink('terms')} style={styles.link}>
            <Text style={[styles.linkText, { color: muted }]}>Termos</Text>
          </Pressable>
          <Pressable accessibilityRole="link" onPress={() => legalLink('privacy')} style={styles.link}>
            <Text style={[styles.linkText, { color: muted }]}>Privacidade</Text>
          </Pressable>
        </View>
      </View>

      <PlusPendingRelease
        state={release}
        night={night}
        diagnostics={diagnostics}
        onRetry={() => void awaitRelease()}
        onDismiss={() => { setRelease(null); onClose(); }}
      />
    </View>
  );
}

function OutcomeCard({
  item,
  surface,
  border,
  selection,
  accent,
  ink,
  muted,
}: {
  item: PlusOutcome;
  surface: string;
  border: string;
  selection: string;
  accent: string;
  ink: string;
  muted: string;
}) {
  return (
    <View style={[styles.outcomeCard, { backgroundColor: surface, borderColor: border }]}>
      <View style={[styles.outcomeIcon, { backgroundColor: selection }]}>
        <Ionicons name={item.icon} size={19} color={accent} accessible={false} />
      </View>
      <View style={styles.outcomeCopy}>
        <Text style={[styles.outcomeTitle, { color: ink }]}>{item.title}</Text>
        <Text style={[styles.outcomeDescription, { color: muted }]}>{item.description}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    paddingHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 6,
  },
  wordmark: {
    fontSize: 22,
    fontWeight: nooklyWordmark.fontWeight,
    letterSpacing: 22 * nooklyWordmark.tracking,
  },
  continueFree: { minHeight: 44, flexShrink: 1, justifyContent: 'center' },
  close: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingTop: 12,
    paddingBottom: 32,
    gap: 20,
  },
  heroHeader: {
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  generalHero: {
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 8,
  },
  generalHeroImage: {
    width: 118,
    height: 118,
    marginBottom: 4,
  },
  eyebrow: {
    fontFamily: typography.ui,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  title: {
    fontFamily: typography.editorial,
    fontSize: 29,
    lineHeight: 36,
    textAlign: 'center',
  },
  description: {
    fontFamily: typography.ui,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    maxWidth: 360,
  },
  compareTrack: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: radii.full,
    gap: 4,
  },
  compareSegment: {
    flex: 1,
    minHeight: 38,
    paddingHorizontal: 14,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compareLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  compareLabelActive: {
    fontWeight: '600',
  },
  nicheStage: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  nicheHeroImage: {
    width: 116,
    height: 116,
  },
  bigStatWrap: {
    alignItems: 'center',
    gap: 2,
  },
  bigStatValue: {
    fontFamily: typography.editorial,
    fontSize: 40,
    lineHeight: 46,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
  },
  bigStatLabel: {
    fontFamily: typography.ui,
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
  },
  outcomesList: {
    gap: 10,
  },
  outcomeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 15,
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  outcomeIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  outcomeCopy: {
    flex: 1,
    gap: 2,
  },
  outcomeTitle: {
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 19,
  },
  outcomeDescription: {
    fontSize: 13,
    lineHeight: 18,
  },
  footer: {
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    paddingHorizontal: 22,
    paddingTop: 16,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 10,
  },
  plans: {
    flexDirection: 'row',
    gap: 10,
  },
  plan: {
    flex: 1,
    minHeight: 74,
    borderRadius: 18,
    borderCurve: 'continuous',
    padding: 12,
    paddingTop: 14,
    justifyContent: 'space-between',
    gap: 6,
  },
  planBadge: {
    position: 'absolute',
    top: -10,
    right: 12,
    paddingHorizontal: 9,
    paddingVertical: 2.5,
    borderRadius: radii.full,
  },
  planBadgeText: {
    color: colors.white,
    fontSize: 10,
    fontWeight: '700',
  },
  planHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  planName: {
    fontFamily: typography.ui,
    fontSize: 15,
    fontWeight: '700',
  },
  price: {
    fontFamily: typography.ui,
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  legalCaption: {
    fontFamily: typography.ui,
    fontSize: 11,
    lineHeight: 15,
    textAlign: 'center',
  },
  fallbackFooter: {
    gap: 10,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 6,
  },
  loadingText: {
    fontSize: 13,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  links: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    columnGap: 18,
  },
  link: {
    minHeight: 34,
    justifyContent: 'center',
  },
  linkText: {
    fontFamily: typography.ui,
    fontSize: 12,
  },
});
