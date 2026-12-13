import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Redirect, router, Stack } from 'expo-router';
import { useEffect, useRef, useState, type ComponentProps } from 'react';
import {
  ActivityIndicator,
  AppState,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { showAlert } from '@/src/components/app-dialog';
import { LibrarySheet } from '@/src/components/library-sheet';
import { PrimaryButton } from '@/src/components/primary-button';
import { ScreenHeader } from '@/src/components/screen-header';
import { ACCOUNT_SYNC_ENABLED, BETA_UNLOCK_ALL, COLLECTION_IAP_ENABLED, IAP_ENABLED } from '@/src/config/features';
import { useAuth } from '@/src/providers/auth-provider';
import {
  PAID_COLLECTIONS,
  useCollectionPurchases,
  type PaidCollection,
  type PlusPlanPeriod,
  type PlusSubscriptionDetails,
} from '@/src/services/collection-access';
import {
  openCollectionPaywall,
  openPlusPaywall,
  openSubscriptionManagement,
  refreshSubscriptionStatus,
  requestPlusRefund,
  restoreCollectionPurchases,
} from '@/src/services/collection-purchases';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';

type IconName = ComponentProps<typeof Ionicons>['name'];
type PendingSheetAction = 'cancel_store' | null;

function formatPtDate(iso: string | null): string | null {
  if (!iso) return null;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

function planHeadline(plus: boolean, details: PlusSubscriptionDetails): string {
  if (!plus && details.status === 'expired') return 'Assinatura encerrada';
  if (!plus) return 'Plano gratuito';
  const labels: Record<PlusPlanPeriod, string> = {
    annual: 'Nookly+ Anual',
    monthly: 'Nookly+ Mensal',
    lifetime: 'Nookly+ Vitalício',
    unknown: 'Nookly+',
  };
  return labels[details.plan];
}

function storeDisplayName(store: string | null): string {
  switch (store) {
    case 'APP_STORE':
    case 'MAC_APP_STORE':
      return 'App Store';
    case 'PLAY_STORE':
      return 'Google Play';
    case 'TEST_STORE':
      return 'Loja de testes (RevenueCat)';
    case 'PROMOTIONAL':
      return 'Cortesia Nookly';
    default:
      return Platform.OS === 'ios' ? 'App Store' : 'Google Play';
  }
}

export default function SubscriptionScreen() {
  const subscribed = useCollectionPurchases(state => state.plus);
  if (BETA_UNLOCK_ALL && !subscribed) return <Redirect href="/settings" />;
  return <SubscriptionDetails />;
}

function SubscriptionDetails() {
  const insets = useSafeAreaInsets();
  const { user, isLoading: authLoading } = useAuth();
  const ambienceMode = useLibraryStore(state => state.ambienceMode);
  const isNight = resolveAmbience(ambienceMode) === 'night';

  const plus = useCollectionPurchases(state => state.plus);
  const details = useCollectionPurchases(state => state.plusDetails);
  const owned = useCollectionPurchases(state => state.owned);
  const busy = useCollectionPurchases(state => state.busy);
  const checked = useCollectionPurchases(state => state.checked);

  const [cancelSheetOpen, setCancelSheetOpen] = useState(false);
  const [activeAction, setActiveAction] = useState<'manage' | 'restore' | 'refund' | 'plus' | null>(null);
  const pendingAfterSheet = useRef<PendingSheetAction>(null);

  useEffect(() => {
    void refreshSubscriptionStatus();
    const sub = AppState.addEventListener('change', next => {
      if (next === 'active') void refreshSubscriptionStatus();
    });
    return () => sub.remove();
  }, []);

  const bg = isNight ? darkTheme.bg : colors.cream;
  const surface = isNight ? darkTheme.surface : colors.paper;
  const softSurface = isNight ? darkTheme.surfaceElevated : colors.softFill;
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const border = isNight ? darkTheme.borderSubtle : colors.lineSubtle;
  const line = isNight ? darkTheme.border : colors.line;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const selection = isNight ? darkTheme.selection : colors.sageSoft;
  const warmAccent = isNight ? darkTheme.accent : colors.terracottaDark;
  const warmSurface = isNight ? 'rgba(217, 149, 115, 0.16)' : colors.terracottaSoft;
  const danger = isNight ? darkTheme.danger : colors.danger;
  const dangerSurface = isNight ? 'rgba(238, 155, 141, 0.14)' : 'rgba(182, 65, 53, 0.09)';

  const expirationLabel = formatPtDate(details.expirationDate);
  const storeName = storeDisplayName(details.store);
  const nativeStoreName = Platform.OS === 'ios' ? 'App Store' : 'Google Play';
  const isTestEnvironment = details.isSandbox || details.store === 'TEST_STORE';
  const canCancelRenewal = plus
    && details.status !== 'canceling'
    && details.plan !== 'lifetime'
    && details.ownershipType !== 'FAMILY_SHARED'
    && details.store !== 'PROMOTIONAL';

  const haptic = () => {
    if (Platform.OS === 'ios') void Haptics.selectionAsync();
  };

  const runWithLoading = async (
    kind: 'manage' | 'restore' | 'refund' | 'plus',
    operation: () => Promise<unknown>,
  ) => {
    if (busy || activeAction) return;
    haptic();
    setActiveAction(kind);
    try {
      await operation();
    } finally {
      setActiveAction(null);
    }
  };

  const handleSubscribeOrViewPlans = () => {
    if (authLoading) return;
    if (!user) {
      router.push({ pathname: '/plus' });
      return;
    }
    void runWithLoading('plus', () => openPlusPaywall());
  };

  const openLegal = (page: 'terms' | 'privacy') => {
    void Linking.openURL(`https://www.nooklyapp.site/${page}.html`).catch(() =>
      showAlert('Não foi possível abrir o link', 'Tente novamente em instantes.'),
    );
  };

  const badge = (() => {
    if (!IAP_ENABLED) {
      return { label: 'Indisponível nesta versão', fg: muted, bg: softSurface, icon: 'information-circle-outline' as IconName };
    }
    if (details.status === 'grace_period') {
      return { label: 'Pagamento pendente', fg: danger, bg: dangerSurface, icon: 'alert-circle-outline' as IconName };
    }
    if (details.status === 'canceling') {
      return { label: 'Cancelada · Acesso ativo', fg: warmAccent, bg: warmSurface, icon: 'time-outline' as IconName };
    }
    if (plus && details.periodType === 'trial') {
      return { label: 'Período de avaliação', fg: accent, bg: selection, icon: 'sparkles' as IconName };
    }
    if (plus && details.ownershipType === 'FAMILY_SHARED') {
      return { label: 'Compartilhado em família', fg: accent, bg: selection, icon: 'people-outline' as IconName };
    }
    if (plus) {
      return { label: 'Assinatura ativa', fg: accent, bg: selection, icon: 'checkmark-circle' as IconName };
    }
    if (details.status === 'expired') {
      return { label: 'Ciclo encerrado', fg: muted, bg: softSurface, icon: 'calendar-outline' as IconName };
    }
    return { label: 'Biblioteca essencial', fg: muted, bg: softSurface, icon: 'book-outline' as IconName };
  })();

  const statusCopy = (() => {
    if (!IAP_ENABLED) {
      return 'As assinaturas e compras na loja estão desativadas nesta compilação do Nookly.';
    }
    if (details.status === 'grace_period') {
      return `A ${storeName} encontrou um problema ao processar a renovação. Atualize sua forma de pagamento para manter o Nookly+ sem interrupções.`;
    }
    if (details.status === 'canceling') {
      return expirationLabel
        ? `A renovação automática já está desativada. Todos os recursos do Nookly+ seguem liberados para você até ${expirationLabel}.`
        : 'A renovação automática já está desativada. Seus recursos do Nookly+ seguem liberados até o fim do período atual.';
    }
    if (plus && details.plan === 'lifetime') {
      return 'Seu acesso ao Nookly+ é permanente e não possui cobranças recorrentes.';
    }
    if (plus) {
      return expirationLabel
        ? `Todos os recursos do Nookly+ estão liberados na sua biblioteca. Próxima renovação automática em ${expirationLabel}.`
        : 'Todos os recursos do Nookly+ estão liberados na sua biblioteca.';
    }
    if (details.status === 'expired') {
      return expirationLabel
        ? `Sua assinatura encerrou em ${expirationLabel}. Sua sala, seus livros e todas as suas memórias continuam salvos com você.`
        : 'Sua assinatura foi encerrada. Sua sala, seus livros e todas as suas memórias continuam salvos com você.';
    }
    return 'Sua sala, acervo, cronômetro e diário funcionam gratuitamente. Assine o Nookly+ quando quiser liberar a rotina de leitura e até três destaques no perfil.';
  })();

  return (
    <View style={[styles.screen, { backgroundColor: bg }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader title="Assinatura e compras" isNight={isNight} onBack={() => router.back()} />

      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 20) + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Status principal */}
        <View style={[styles.heroCard, { backgroundColor: surface, borderColor: border }]}>
          <View style={styles.badgeRow}>
            <View style={[styles.badge, { backgroundColor: badge.bg }]}>
              <Ionicons name={badge.icon} size={14} color={badge.fg} accessible={false} />
              <Text style={[styles.badgeText, { color: badge.fg }]}>{badge.label}</Text>
            </View>
            {isTestEnvironment && plus ? (
              <View style={[styles.badge, { backgroundColor: softSurface }]}>
                <Text style={[styles.badgeText, { color: muted }]}>
                  {details.store === 'TEST_STORE' ? 'Test Store' : 'Sandbox'}
                </Text>
              </View>
            ) : null}
          </View>

          <Text accessibilityRole="header" style={[styles.planTitle, { color: ink }]}>
            {!checked && IAP_ENABLED ? 'Verificando assinatura…' : planHeadline(plus, details)}
          </Text>
          <Text style={[styles.statusBody, { color: muted }]}>{statusCopy}</Text>

          {plus ? (
            <View style={[styles.metaBox, { backgroundColor: softSurface }]}>
              <View style={styles.metaRow}>
                <Text style={[styles.metaLabel, { color: muted }]}>Gerenciada por</Text>
                <Text style={[styles.metaValue, { color: ink }]}>{storeName}</Text>
              </View>
              {expirationLabel ? (
                <>
                  <View style={[styles.metaDivider, { backgroundColor: line }]} />
                  <View style={styles.metaRow}>
                    <Text style={[styles.metaLabel, { color: muted }]}>
                      {details.status === 'canceling' ? 'Acesso garantido até' : 'Próxima renovação'}
                    </Text>
                    <Text style={[styles.metaValue, { color: ink }]}>{expirationLabel}</Text>
                  </View>
                </>
              ) : null}
            </View>
          ) : null}

          {!IAP_ENABLED ? null : !user && ACCOUNT_SYNC_ENABLED && !plus ? (
            <PrimaryButton
              label="Conectar conta para assinar ou restaurar"
              isNight={isNight}
              onPress={() => router.push('/account')}
            />
          ) : details.status === 'grace_period' ? (
            <PrimaryButton
              label={`Atualizar pagamento na ${nativeStoreName}`}
              loading={activeAction === 'manage'}
              disabled={busy}
              isNight={isNight}
              onPress={() => void runWithLoading('manage', openSubscriptionManagement)}
            />
          ) : details.status === 'canceling' ? (
            <PrimaryButton
              label={`Reativar ou gerenciar na ${nativeStoreName}`}
              loading={activeAction === 'manage'}
              disabled={busy}
              isNight={isNight}
              onPress={() => void runWithLoading('manage', openSubscriptionManagement)}
            />
          ) : !plus ? (
            <PrimaryButton
              label={details.status === 'expired' ? 'Assinar o Nookly+ novamente' : 'Conhecer o Nookly+'}
              loading={activeAction === 'plus'}
              disabled={busy}
              isNight={isNight}
              onPress={handleSubscribeOrViewPlans}
            />
          ) : null}
        </View>

        {/* Gerenciamento */}
        {IAP_ENABLED ? (
          <View style={styles.section}>
            <Text accessibilityRole="header" style={[styles.sectionTitle, { color: ink }]}>
              Gerenciar assinatura
            </Text>
            <View style={[styles.group, { backgroundColor: surface, borderColor: border }]}>
              {plus ? (
                <>
                  <ActionRow
                    icon="swap-horizontal-outline"
                    title="Alterar plano"
                    subtitle="Trocar entre os ciclos Mensal e Anual pela loja"
                    accent={accent}
                    iconFill={selection}
                    ink={ink}
                    muted={muted}
                    loading={activeAction === 'manage'}
                    disabled={busy}
                    external
                    onPress={() => void runWithLoading('manage', openSubscriptionManagement)}
                  />
                  <View style={[styles.rowDivider, { backgroundColor: line }]} />
                  <ActionRow
                    icon="card-outline"
                    title="Pagamento e cobrança"
                    subtitle={`Abrir assinaturas da sua conta na ${nativeStoreName}`}
                    accent={accent}
                    iconFill={selection}
                    ink={ink}
                    muted={muted}
                    disabled={busy}
                    external
                    onPress={() => void runWithLoading('manage', openSubscriptionManagement)}
                  />
                </>
              ) : (
                <>
                  <ActionRow
                    icon="sparkles-outline"
                    title="Ver planos do Nookly+"
                    subtitle="Compare os recursos e valores do plano Mensal e Anual"
                    accent={accent}
                    iconFill={selection}
                    ink={ink}
                    muted={muted}
                    loading={activeAction === 'plus'}
                    disabled={busy}
                    onPress={handleSubscribeOrViewPlans}
                  />
                  <View style={[styles.rowDivider, { backgroundColor: line }]} />
                  <ActionRow
                    icon="storefront-outline"
                    title={`Assinaturas na ${nativeStoreName}`}
                    subtitle="Conferir assinaturas vinculadas à conta da loja deste aparelho"
                    accent={accent}
                    iconFill={selection}
                    ink={ink}
                    muted={muted}
                    loading={activeAction === 'manage'}
                    disabled={busy}
                    external
                    onPress={() => void runWithLoading('manage', openSubscriptionManagement)}
                  />
                </>
              )}

              <View style={[styles.rowDivider, { backgroundColor: line }]} />
              <ActionRow
                icon="refresh-outline"
                title="Restaurar compras"
                subtitle="Sincronizar Nookly+ e coleções compradas neste aparelho"
                accent={accent}
                iconFill={selection}
                ink={ink}
                muted={muted}
                loading={activeAction === 'restore'}
                disabled={busy}
                onPress={() => void runWithLoading('restore', restoreCollectionPurchases)}
              />

              {Platform.OS === 'ios' && (plus || details.status === 'expired') && details.store !== 'PROMOTIONAL' ? (
                <>
                  <View style={[styles.rowDivider, { backgroundColor: line }]} />
                  <ActionRow
                    icon="receipt-outline"
                    title="Solicitar reembolso"
                    subtitle="Enviar pedido de análise de cobrança para a Apple"
                    accent={accent}
                    iconFill={selection}
                    ink={ink}
                    muted={muted}
                    loading={activeAction === 'refund'}
                    disabled={busy}
                    onPress={() => void runWithLoading('refund', requestPlusRefund)}
                  />
                </>
              ) : null}

              {canCancelRenewal ? (
                <>
                  <View style={[styles.rowDivider, { backgroundColor: line }]} />
                  <ActionRow
                    icon="close-circle-outline"
                    title="Cancelar assinatura"
                    subtitle={
                      expirationLabel
                        ? `Desativar a renovação automática mantendo o acesso até ${expirationLabel}`
                        : 'Desativar a renovação automática mantendo o acesso até o fim do período'
                    }
                    accent={danger}
                    iconFill={dangerSurface}
                    ink={danger}
                    muted={muted}
                    disabled={busy}
                    onPress={() => {
                      haptic();
                      setCancelSheetOpen(true);
                    }}
                  />
                </>
              ) : null}
            </View>
          </View>
        ) : null}

        {/* Coleções avulsas da sala */}
        <View style={styles.section}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: ink }]}>
            Coleções da sala
          </Text>
          <View style={[styles.group, { backgroundColor: surface, borderColor: border }]}>
            {(Object.keys(PAID_COLLECTIONS) as PaidCollection[]).map((id, index) => {
              const unlocked = !COLLECTION_IAP_ENABLED || !IAP_ENABLED || owned.includes(id);
              return (
                <View key={id}>
                  {index > 0 ? <View style={[styles.rowDivider, { backgroundColor: line }]} /> : null}
                  <Pressable
                    accessibilityRole="button"
                    accessibilityState={{ disabled: unlocked || busy }}
                    disabled={unlocked || busy}
                    onPress={() => void openCollectionPaywall(id)}
                    style={({ pressed }) => [styles.row, pressed && !unlocked && styles.pressed]}
                  >
                    <View style={[styles.rowIcon, { backgroundColor: unlocked ? selection : softSurface }]}>
                      <Ionicons
                        name={unlocked ? 'checkmark-circle' : 'color-palette-outline'}
                        size={19}
                        color={unlocked ? accent : muted}
                        accessible={false}
                      />
                    </View>
                    <View style={styles.rowCopy}>
                      <Text style={[styles.rowTitle, { color: ink }]}>{PAID_COLLECTIONS[id].name}</Text>
                      <Text style={[styles.rowSubtitle, { color: unlocked ? accent : muted }]}>
                        {owned.includes(id) ? 'Desbloqueada · Acesso vitalício' : unlocked ? 'Gratuita' : 'Compra única · Toque para conhecer'}
                      </Text>
                    </View>
                    {!unlocked ? <Ionicons name="chevron-forward" size={18} color={muted} accessible={false} /> : null}
                  </Pressable>
                </View>
              );
            })}
          </View>
          <Text style={[styles.footnote, { color: muted }]}>
            {COLLECTION_IAP_ENABLED ? 'As coleções compradas continuam disponíveis mesmo se você cancelar o Nookly+.' : 'Todas as coleções estão gratuitas por tempo limitado.'}
          </Text>
        </View>

        {/* Nota transparente & termos */}
        <View style={styles.legalSection}>
          <Text style={[styles.legalNote, { color: muted }]}>
            Por segurança, cobranças, trocas de plano e cancelamentos são processados diretamente pela {nativeStoreName}. O Nookly nunca armazena dados do seu cartão.
          </Text>
          <View style={styles.legalLinks}>
            <Pressable accessibilityRole="link" onPress={() => openLegal('terms')} style={styles.legalButton}>
              <Text style={[styles.legalLinkText, { color: accent }]}>Termos de uso</Text>
            </Pressable>
            <Text style={[styles.legalDot, { color: muted }]} accessible={false}>·</Text>
            <Pressable accessibilityRole="link" onPress={() => openLegal('privacy')} style={styles.legalButton}>
              <Text style={[styles.legalLinkText, { color: accent }]}>Política de privacidade</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>

      {/* Resumo gentil antes de abrir o gerenciamento da loja */}
      <LibrarySheet
        title="Cancelar o Nookly+?"
        description={
          expirationLabel
            ? `Se você cancelar hoje, seu acesso ao Nookly+ continua funcionando normalmente até ${expirationLabel}.`
            : 'Se você cancelar hoje, seu acesso ao Nookly+ continua funcionando normalmente até o último dia do período pago.'
        }
        visible={cancelSheetOpen}
        onClose={() => setCancelSheetOpen(false)}
        onDismiss={() => {
          const next = pendingAfterSheet.current;
          pendingAfterSheet.current = null;
          if (next === 'cancel_store') void runWithLoading('manage', openSubscriptionManagement);
        }}
        backgroundColor={surface}
        textColor={ink}
        mutedColor={muted}
      >
        <View style={styles.sheetBody}>
          <View style={[styles.reassuranceCard, { backgroundColor: softSurface, borderColor: line }]}>
            <ReassuranceItem
              icon="library-outline"
              title="Sua biblioteca e sua sala continuam intactas"
              description="Todos os seus livros, páginas lidas, sessões, memórias do diário, stickers e móveis permanecem salvos."
              accent={accent}
              iconFill={selection}
              ink={ink}
              muted={muted}
            />
            <View style={[styles.sheetDivider, { backgroundColor: line }]} />
            <ReassuranceItem
              icon="calendar-outline"
              title={expirationLabel ? `Recursos Plus liberados até ${expirationLabel}` : 'Recursos Plus até o fim do ciclo'}
              description="Após essa data, sua conta volta ao plano gratuito sem nenhuma nova cobrança."
              accent={accent}
              iconFill={selection}
              ink={ink}
              muted={muted}
            />
          </View>

          <Text style={[styles.sheetStoreHint, { color: muted }]}>
            {details.store === 'TEST_STORE'
              ? 'Esta assinatura foi criada na Test Store (ambiente de desenvolvimento) e expira sozinha em poucos minutos.'
              : `No próximo passo, abriremos a tela oficial de assinaturas da ${nativeStoreName} para você confirmar o cancelamento.`}
          </Text>

          <View style={styles.sheetActions}>
            <PrimaryButton
              label={details.store === 'TEST_STORE' ? 'Entendi como funciona no teste' : `Continuar na ${nativeStoreName}`}
              isNight={isNight}
              onPress={() => {
                pendingAfterSheet.current = 'cancel_store';
                setCancelSheetOpen(false);
              }}
            />
            <PrimaryButton
              label="Manter meu Nookly+"
              tone="secondary"
              isNight={isNight}
              onPress={() => {
                pendingAfterSheet.current = null;
                setCancelSheetOpen(false);
              }}
            />
          </View>
        </View>
      </LibrarySheet>
    </View>
  );
}

function ActionRow({
  icon,
  title,
  subtitle,
  accent,
  iconFill,
  ink,
  muted,
  loading = false,
  disabled = false,
  external = false,
  onPress,
}: {
  icon: IconName;
  title: string;
  subtitle: string;
  accent: string;
  iconFill: string;
  ink: string;
  muted: string;
  loading?: boolean;
  disabled?: boolean;
  external?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      disabled={disabled || loading}
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed, disabled && !loading && styles.disabled]}
    >
      <View style={[styles.rowIcon, { backgroundColor: iconFill }]}>
        <Ionicons name={icon} size={19} color={accent} accessible={false} />
      </View>
      <View style={styles.rowCopy}>
        <Text style={[styles.rowTitle, { color: ink }]}>{title}</Text>
        <Text style={[styles.rowSubtitle, { color: muted }]}>{subtitle}</Text>
      </View>
      {loading ? (
        <ActivityIndicator size="small" color={accent} />
      ) : (
        <Ionicons name={external ? 'open-outline' : 'chevron-forward'} size={18} color={muted} accessible={false} />
      )}
    </Pressable>
  );
}

function ReassuranceItem({
  icon,
  title,
  description,
  accent,
  iconFill,
  ink,
  muted,
}: {
  icon: IconName;
  title: string;
  description: string;
  accent: string;
  iconFill: string;
  ink: string;
  muted: string;
}) {
  return (
    <View style={styles.reassuranceRow}>
      <View style={[styles.reassuranceIcon, { backgroundColor: iconFill }]}>
        <Ionicons name={icon} size={18} color={accent} accessible={false} />
      </View>
      <View style={styles.reassuranceCopy}>
        <Text style={[styles.reassuranceTitle, { color: ink }]}>{title}</Text>
        <Text style={[styles.reassuranceDescription, { color: muted }]}>{description}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 8,
    gap: 24,
  },
  heroCard: {
    padding: 20,
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 14,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  badgeText: {
    fontFamily: typography.ui,
    fontSize: 12,
    fontWeight: '600',
  },
  planTitle: {
    fontFamily: typography.editorial,
    fontSize: 28,
    lineHeight: 35,
  },
  statusBody: {
    fontFamily: typography.ui,
    fontSize: 14,
    lineHeight: 21,
  },
  metaBox: {
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 10,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  metaLabel: {
    fontFamily: typography.ui,
    fontSize: 13,
  },
  metaValue: {
    fontFamily: typography.ui,
    fontSize: 13,
    fontWeight: '600',
    flexShrink: 1,
    textAlign: 'right',
  },
  metaDivider: {
    height: StyleSheet.hairlineWidth,
  },
  section: {
    gap: 10,
  },
  sectionTitle: {
    fontFamily: typography.editorial,
    fontSize: 22,
    lineHeight: 30,
  },
  group: {
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    minHeight: 70,
    padding: 15,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: radii.small,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowCopy: {
    flex: 1,
    gap: 3,
  },
  rowTitle: {
    fontFamily: typography.ui,
    fontSize: 15,
    fontWeight: '600',
  },
  rowSubtitle: {
    fontFamily: typography.ui,
    fontSize: 13,
    lineHeight: 18,
  },
  rowDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 67,
    marginRight: 15,
  },
  footnote: {
    fontFamily: typography.ui,
    fontSize: 12,
    lineHeight: 18,
    paddingHorizontal: 4,
  },
  legalSection: {
    gap: 10,
    paddingHorizontal: 4,
    paddingTop: 2,
  },
  legalNote: {
    fontFamily: typography.ui,
    fontSize: 12,
    lineHeight: 18,
    textAlign: 'center',
  },
  legalLinks: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  legalButton: {
    minHeight: 36,
    paddingHorizontal: 6,
    justifyContent: 'center',
  },
  legalLinkText: {
    fontFamily: typography.ui,
    fontSize: 13,
    fontWeight: '600',
  },
  legalDot: {
    fontSize: 13,
  },
  sheetBody: {
    gap: 16,
    paddingTop: 2,
  },
  reassuranceCard: {
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 15,
    gap: 14,
  },
  reassuranceRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  reassuranceIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  reassuranceCopy: {
    flex: 1,
    gap: 3,
  },
  reassuranceTitle: {
    fontFamily: typography.ui,
    fontSize: 14,
    fontWeight: '600',
    lineHeight: 19,
  },
  reassuranceDescription: {
    fontFamily: typography.ui,
    fontSize: 13,
    lineHeight: 18,
  },
  sheetDivider: {
    height: StyleSheet.hairlineWidth,
  },
  sheetStoreHint: {
    fontFamily: typography.ui,
    fontSize: 13,
    lineHeight: 19,
  },
  sheetActions: {
    gap: 8,
    paddingTop: 2,
  },
  pressed: controls.buttonPressed,
  disabled: controls.buttonDisabled,
});
