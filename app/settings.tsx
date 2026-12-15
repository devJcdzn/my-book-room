import { useAppTheme } from '@/src/app-theme';
import { useBetaUnlockAll } from '@/src/config/features';
import Ionicons from '@expo/vector-icons/Ionicons';
import { showMenu } from '@/src/components/app-dialog';
import { DevRewardsPreviewSection } from '@/src/components/celebrations/dev-rewards-preview';
import { paperSurfaceStyle } from '@/src/components/paper-surface';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { router, Stack, type Href } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { AMBIENCE_ICONS, AMBIENCE_LABELS } from '@/src/types/ambience';
import { useCollectionPurchases } from '@/src/services/collection-access';
import { useCommunity } from '@/src/services/community';
import { useLibraryStore } from '@/src/store/library-store';
import { useDeveloperPurchaseMode } from '@/src/store/developer-purchase-mode';
import { controls, radii, typography } from '@/src/theme';

export default function SettingsScreen() {
  const { colors, darkTheme, isNight } = useAppTheme();
  const insets = useSafeAreaInsets();
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const setAmbienceMode = useLibraryStore((state) => state.setAmbienceMode);
  const restartOnboarding = useLibraryStore((state) => state.restartOnboarding);
  const betaUnlockAll = useBetaUnlockAll();
  const purchaseTesting = useDeveloperPurchaseMode((state) => state.purchaseTesting);
  const setPurchaseTesting = useDeveloperPurchaseMode((state) => state.setPurchaseTesting);
  const plus = useCollectionPurchases((state) => state.plus);
  const plusDetails = useCollectionPurchases((state) => state.plusDetails);
  const purchasesReady = useCollectionPurchases((state) => state.ready);
  const purchasesChecked = useCollectionPurchases((state) => state.checked);
  const communityProfile = useCommunity((state) => state.profile);
  const palette = {
    background: isNight ? darkTheme.bg : colors.cream,
    surface: isNight ? darkTheme.surface : colors.paper,
    text: isNight ? darkTheme.text : colors.ink,
    muted: isNight ? darkTheme.textMuted : colors.muted,
    border: isNight ? darkTheme.border : colors.line,
    accent: isNight ? darkTheme.selectionText : colors.sageDark,
    selection: isNight ? darkTheme.selection : colors.sageSoft,
    danger: isNight ? darkTheme.danger : colors.danger,
  };

  const subscriptionDescription = (() => {
    if (plusDetails.status === 'grace_period') return 'Pagamento pendente · Toque para atualizar';
    if (plusDetails.status === 'canceling') {
      const end = plusDetails.expirationDate ? new Date(plusDetails.expirationDate) : null;
      const dateText = end && !Number.isNaN(end.getTime())
        ? end.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' })
        : null;
      return dateText ? `Ativo até ${dateText} · Renovação desativada` : 'Acesso ativo até o fim do período';
    }
    if (plus) {
      const cycle = plusDetails.plan === 'annual' ? 'Anual' : plusDetails.plan === 'monthly' ? 'Mensal' : '';
      return `Nookly+${cycle ? ` ${cycle}` : ''} ativo · Alterar plano ou cancelar`;
    }
    return 'Planos, cancelamento e restauração do Nookly+; coleções gratuitas.';
  })();

  const modeLabel = AMBIENCE_LABELS[ambienceMode];
  const communityStatus = communityProfile?.chosen
    ? communityProfile.visible
      ? 'Público'
      : 'Privado'
    : undefined;
  const communityDescription = communityProfile?.chosen
    ? communityProfile.visible
      ? 'Leituras, resenhas e cantinho visíveis'
      : 'Atividades e cantinho visíveis só para você'
    : 'Privacidade, atividades públicas e cantinho';
  const communityIcon = communityProfile?.chosen
    ? communityProfile.visible
      ? 'globe-outline'
      : 'lock-closed-outline'
    : 'people-outline';
  const links: readonly {
    title: string;
    description: string;
    icon: keyof typeof Ionicons.glyphMap;
    route: Href;
    badge?: string;
    badgeActive?: boolean;
  }[] = [
    {
      title: 'Comunidade e privacidade',
      description: communityDescription,
      icon: communityIcon,
      route: '/community?view=settings',
      badge: communityStatus,
      badgeActive: Boolean(communityProfile?.chosen && communityProfile.visible),
    },
    { title: 'Importar biblioteca', description: 'Kindle, Goodreads, StoryGraph e arquivos CSV', icon: 'download-outline', route: '/library-import' },
    { title: 'Editar perfil', description: 'Foto, nome e bio', icon: 'person-outline', route: '/edit-profile' },
    { title: 'Conta e sincronização', description: 'Acesso e dados salvos', icon: 'cloud-outline', route: '/account' },
  ];

  return (
    <ScrollView contentInsetAdjustmentBehavior="never" contentContainerStyle={[styles.content, { paddingTop: insets.top + 14, paddingBottom: insets.bottom + 24 }]} showsVerticalScrollIndicator={false} style={{ flex: 1, backgroundColor: palette.background }}>
      <Stack.Screen options={{ headerShown: false }} />
      <View style={styles.header}>
        <Pressable accessibilityRole="button" accessibilityLabel="Voltar" onPress={() => router.back()} style={({ pressed }) => [styles.backButton, { backgroundColor: palette.surface, borderColor: palette.border }, pressed && styles.pressed]}>
          <Ionicons name="chevron-back" size={22} color={palette.accent} />
        </Pressable>
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[styles.headerTitle, { color: palette.text }]}>Configurações</Text>
      </View>
      <View style={styles.section}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, { color: palette.text }]}>Notificações</Text>
        <View style={[styles.group, { backgroundColor: palette.surface }, paperSurfaceStyle({ borderColor: palette.border })]}>
          <Pressable accessibilityRole="button" onPress={() => router.navigate({ pathname: '/notifications', params: { from: 'settings' } })}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
            <View style={[styles.rowIcon, { backgroundColor: palette.selection }]}><Ionicons name="notifications-outline" size={19} color={palette.accent} accessible={false} /></View>
            <View style={styles.copy}>
              <Text style={[styles.label, { color: palette.text }]}>Preferências de notificações</Text>
              <Text style={[styles.description, { color: palette.muted }]}>Leitura, comunidade e retrospectiva mensal</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={palette.muted} />
          </Pressable>
        </View>
      </View>
      {(!betaUnlockAll || plus) && (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: palette.text }]}>Assinatura e compras</Text>
          <View style={[styles.group, { backgroundColor: palette.surface }, paperSurfaceStyle({ borderColor: palette.border })]}>
            <Pressable
              accessibilityRole="button"
              onPress={() => router.navigate('/subscription')}
              style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            >
              <View style={[styles.rowIcon, { backgroundColor: palette.selection }]}>
                <Ionicons name="sparkles-outline" size={19} color={palette.accent} accessible={false} />
              </View>
              <View style={styles.copy}>
                <Text style={[styles.label, { color: palette.text }]}>Nookly+ e compras</Text>
                <Text
                  style={[
                    styles.description,
                    { color: plusDetails.status === 'grace_period' ? palette.danger : plus ? palette.accent : palette.muted },
                  ]}
                >
                  {subscriptionDescription}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={18} color={palette.muted} />
            </Pressable>
          </View>
        </View>
      )}

      <View style={styles.section}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, { color: palette.text }]}>Perfil e conta</Text>
        <View style={[styles.group, { backgroundColor: palette.surface }, paperSurfaceStyle({ borderColor: palette.border })]}>
          {links.map((link, index) => (
            <View key={String(link.route)}>
              {index > 0 ? <View style={[styles.divider, { backgroundColor: palette.border }]} /> : null}
              <Pressable accessibilityRole="button" onPress={() => router.navigate(link.route)} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
                <View style={[styles.rowIcon, { backgroundColor: palette.selection }]}><Ionicons name={link.icon} size={19} color={palette.accent} accessible={false} /></View>
                <View style={styles.copy}>
                  <Text style={[styles.label, { color: palette.text }]}>{link.title}</Text>
                  <Text style={[styles.description, { color: palette.muted }]}>{link.description}</Text>
                </View>
                {link.badge ? (
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: link.badgeActive ? palette.selection : palette.background,
                        borderColor: link.badgeActive ? 'transparent' : palette.border,
                      },
                    ]}
                  >
                    <Text
                      numberOfLines={1}
                      style={[
                        styles.statusBadgeText,
                        { color: link.badgeActive ? palette.accent : palette.muted },
                      ]}
                    >
                      {link.badge}
                    </Text>
                  </View>
                ) : null}
                <Ionicons name="chevron-forward" size={18} color={palette.muted} />
              </Pressable>
            </View>
          ))}
        </View>
      </View>

      <View style={styles.section}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, { color: palette.text }]}>Atmosfera da sala</Text>
        <View style={[styles.group, { backgroundColor: palette.surface }, paperSurfaceStyle({ borderColor: palette.border })]}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Modo de iluminação"
            accessibilityValue={{ text: modeLabel }}
            style={({ pressed }) => [styles.row, pressed && styles.pressed]}
            onPress={() => showMenu('Modo de iluminação', (['auto', 'day', 'sunset', 'night'] as const).map(mode => ({
              text: AMBIENCE_LABELS[mode],
              selected: mode === ambienceMode,
              onPress: () => {
                if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                setAmbienceMode(mode);
              },
            })))}
          >
              <View style={[styles.rowIcon, { backgroundColor: palette.selection }]}>
                <Ionicons name={AMBIENCE_ICONS[ambienceMode]} size={19} color={palette.accent} accessible={false} />
              </View>
              <View style={styles.copy}>
                <Text style={[styles.label, { color: palette.text }]}>Modo de iluminação</Text>
                <Text style={[styles.description, { color: palette.accent }]}>{modeLabel}</Text>
              </View>
              <Ionicons name="chevron-expand" size={18} color={palette.muted} accessible={false} />
          </Pressable>
        </View>
      </View>

      <View style={styles.section}>
        <Text accessibilityRole="header" style={[styles.sectionTitle, { color: palette.text }]}>Sobre o Nookly</Text>
        <Pressable accessibilityRole="button" accessibilityHint="Abre novamente a apresentação inicial" onPress={() => {
          if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
          restartOnboarding();
          router.push({ pathname: '/onboarding', params: { from: 'profile' } } as Href);
        }} style={({ pressed }) => [styles.group, styles.row, { backgroundColor: palette.surface }, paperSurfaceStyle({ borderColor: palette.border }), pressed && styles.pressed]}>
          <View style={[styles.rowIcon, { backgroundColor: palette.selection }]}><Ionicons name="sparkles-outline" size={19} color={palette.accent} accessible={false} /></View>
          <View style={styles.copy}>
            <Text style={[styles.label, { color: palette.text }]}>Conheça o Nookly</Text>
            <Text style={[styles.description, { color: palette.muted }]}>Veja novamente a apresentação inicial.</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={palette.muted} />
        </Pressable>
      </View>

      {__DEV__ ? (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: palette.text }]}>Desenvolvimento</Text>
          <View style={[styles.group, { backgroundColor: palette.surface }, paperSurfaceStyle({ borderColor: palette.border })]}>
            <View style={styles.row}>
              <View style={[styles.rowIcon, { backgroundColor: palette.selection }]}>
                <Ionicons name="card-outline" size={19} color={palette.accent} accessible={false} />
              </View>
              <View style={styles.copy}>
                <Text style={[styles.label, { color: palette.text }]}>Testar assinatura Nookly+</Text>
                <Text style={[styles.description, { color: palette.muted }]}>
                  {!purchaseTesting
                    ? 'Mantém todos os recursos liberados e as compras desligadas nesta sessão.'
                    : !purchasesChecked
                      ? 'Conectando ao RevenueCat…'
                      : purchasesReady
                        ? 'Compras ativas; os recursos Nookly+ exigem entitlement.'
                        : 'RevenueCat indisponível nesta build. Confira as chaves de desenvolvimento.'}
                </Text>
              </View>
              <Switch
                accessibilityLabel="Testar assinatura Nookly+"
                value={purchaseTesting}
                onValueChange={setPurchaseTesting}
                trackColor={{ false: palette.border, true: palette.accent }}
                thumbColor={palette.surface}
              />
            </View>
          </View>
        </View>
      ) : null}

      {__DEV__ ? <DevRewardsPreviewSection isNight={isNight} palette={palette} /> : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', padding: 18, paddingBottom: 36, gap: 26 },
  header: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  backButton: { ...controls.iconButton, position: 'absolute', left: 0, borderWidth: 1 },
  headerTitle: { fontFamily: typography.editorial, fontSize: 26, lineHeight: 36, textAlign: 'center', paddingHorizontal: 52 },
  section: { gap: 10 },
  sectionTitle: { fontFamily: typography.editorial, fontSize: 22, lineHeight: 30 },
  group: { borderRadius: radii.large, borderCurve: 'continuous', overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  row: { minHeight: 68, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 14 },
  rowIcon: { width: 36, height: 36, borderRadius: radii.small, borderCurve: 'continuous', alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 4 },
  label: { fontFamily: typography.ui, fontSize: 15, fontWeight: '600' },
  description: { fontSize: 13, lineHeight: 19 },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: radii.full, borderWidth: StyleSheet.hairlineWidth, flexShrink: 0 },
  statusBadgeText: { fontFamily: typography.ui, fontSize: 12, fontWeight: '600' },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 64, marginRight: 14 },
  pressed: { opacity: 0.72 },
});
