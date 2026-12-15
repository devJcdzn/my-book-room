import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  ReduceMotion,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { PrimaryButton } from '@/src/components/primary-button';
import { TactileCard, tactileReliefStyle } from '@/src/components/tactile-card';
import { TransitionModal } from '@/src/components/transition-modal';
import type { PlusPurchaseDiagnostics } from '@/src/services/collection-purchases';
import { radii, typography } from '@/src/theme';

export type PlusReleaseState = 'checking' | 'delayed' | 'approval';

const COPY: Record<PlusReleaseState, { eyebrow: string; title: string; message: string }> = {
  checking: {
    eyebrow: 'Pagamento recebido',
    title: 'Liberando seu Nookly+',
    message:
      'A loja confirmou a compra e estamos ativando o acesso na sua conta. Costuma levar só alguns segundos.',
  },
  delayed: {
    eyebrow: 'Quase lá',
    title: 'A liberação está demorando',
    message:
      'Sua compra está registrada. Assim que a loja liberar, o Nookly+ aparece sozinho, mesmo que você feche esta tela.',
  },
  approval: {
    eyebrow: 'Pagamento em análise',
    title: 'Aguardando aprovação da loja',
    message:
      'A loja ainda está aprovando o pagamento. Você não precisa comprar de novo: o acesso é liberado assim que ela confirmar.',
  },
};

export function PlusPendingRelease({
  state,
  night,
  diagnostics,
  onRetry,
  onDismiss,
}: {
  state: PlusReleaseState | null;
  night: boolean;
  diagnostics?: PlusPurchaseDiagnostics | null;
  onRetry: () => void;
  onDismiss: () => void;
}) {
  const { colors, darkTheme, reading } = useAppTheme();
  const insets = useSafeAreaInsets();
  const reducedMotion = Boolean(useReducedMotion());
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const iconFill = night ? darkTheme.selection : colors.sageSoft;
  const copy = COPY[state ?? 'checking'];
  const checking = state === 'checking';
  const visible = state !== null;

  const progress = useSharedValue(reducedMotion ? 1 : 0);

  useEffect(() => {
    cancelAnimation(progress);
    if (!visible) {
      progress.set(0);
      return;
    }
    if (reducedMotion) {
      progress.set(1);
      return;
    }
    progress.set(0);
    progress.set(
      withSpring(1, {
        damping: 20,
        stiffness: 240,
        mass: 0.85,
        reduceMotion: ReduceMotion.System,
      }),
    );
    return () => cancelAnimation(progress);
  }, [progress, reducedMotion, visible]);

  const sheetMotion = useAnimatedStyle(() => ({
    opacity: withTiming(visible ? 1 : 0, { duration: 160, easing: Easing.out(Easing.quad) }),
    transform: [{ translateY: (1 - progress.get()) * 36 }],
  }));

  const steps = [
    {
      label: state === 'approval' ? 'Pedido enviado à loja' : 'Pagamento confirmado pela loja',
      status: 'done' as const,
    },
    {
      label: 'Ativando Nookly+ na sua conta',
      status: checking ? ('active' as const) : ('waiting' as const),
    },
  ];

  return (
    <TransitionModal
      transparent
      visible={visible}
      statusBarTranslucent
      onRequestClose={checking ? () => {} : onDismiss}
    >
      <View style={styles.overlay} accessibilityViewIsModal>
        <Animated.View
          accessibilityLiveRegion="polite"
          style={[
            styles.sheet,
            tactileReliefStyle(night, { borderColor: reading.border, flatShadow: true }),
            {
              backgroundColor: reading.surface,
              paddingBottom: Math.max(insets.bottom, 18) + 6,
            },
            sheetMotion,
          ]}
        >
          <View style={[styles.grabber, { backgroundColor: reading.border }]} />
          <Image
            source={require('@/assets/onboarding/niko-reading.webp')}
            contentFit="contain"
            style={styles.art}
            accessible={false}
          />

          <View style={styles.heading}>
            <Text style={[styles.eyebrow, { color: accent }]}>{copy.eyebrow}</Text>
            <Text accessibilityRole="header" style={[styles.title, { color: reading.text }]}>
              {copy.title}
            </Text>
            <Text style={[styles.message, { color: reading.muted }]}>{copy.message}</Text>
          </View>

          <TactileCard
            compact
            isNight={night}
            radius={16}
            backgroundColor={reading.surfaceAlt}
            borderColor={reading.border}
            style={styles.steps}
          >
            {steps.map((step) => (
              <View key={step.label} style={styles.step}>
                <View
                  style={[
                    styles.stepIcon,
                    { backgroundColor: step.status === 'done' ? accent : iconFill },
                    tactileReliefStyle(night, { borderColor: reading.border, compact: true }),
                  ]}
                >
                  {step.status === 'done' ? (
                    <Ionicons
                      name="checkmark"
                      size={14}
                      color={night ? darkTheme.bg : colors.white}
                      accessible={false}
                    />
                  ) : step.status === 'active' ? (
                    <ActivityIndicator size="small" color={accent} accessible={false} />
                  ) : (
                    <Ionicons name="time-outline" size={14} color={accent} accessible={false} />
                  )}
                </View>
                <Text
                  style={[
                    styles.stepLabel,
                    { color: step.status === 'done' ? reading.text : reading.muted },
                  ]}
                >
                  {step.label}
                </Text>
              </View>
            ))}
          </TactileCard>

          {__DEV__ && state === 'delayed' && diagnostics ? (
            <Text selectable style={[styles.debug, { color: reading.muted, borderColor: reading.border }]}>
              {`DEV · entitlement esperado: ${diagnostics.entitlement}\nativos: ${diagnostics.activeEntitlements.join(', ') || 'nenhum'}\nassinaturas: ${diagnostics.activeSubscriptions.join(', ') || 'nenhuma'}\nprodutos: ${diagnostics.purchasedProducts.join(', ') || 'nenhum'}`}
            </Text>
          ) : null}

          {checking ? (
            <Text style={[styles.hint, { color: reading.muted }]}>
              Não feche o app por um instante.
            </Text>
          ) : (
            <View style={styles.actions}>
              <PrimaryButton label="Verificar novamente" onPress={onRetry} isNight={night} />
              <PrimaryButton
                label="Continuar usando o Nookly"
                tone="secondary"
                onPress={onDismiss}
                isNight={night}
              />
            </View>
          )}
        </Animated.View>
      </View>
    </TransitionModal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(22, 18, 15, 0.46)' },
  sheet: {
    width: '100%',
    maxWidth: 500,
    alignSelf: 'center',
    borderTopLeftRadius: radii.large + 6,
    borderTopRightRadius: radii.large + 6,
    borderBottomWidth: 0,
    paddingHorizontal: 22,
    paddingTop: 10,
    gap: 16,
  },
  grabber: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: radii.full,
    marginBottom: 2,
  },
  art: { alignSelf: 'center', width: 96, height: 96 },
  heading: { alignItems: 'center', gap: 6, paddingHorizontal: 6 },
  eyebrow: { fontFamily: typography.ui, fontSize: 13, fontWeight: '600', textAlign: 'center' },
  title: { fontFamily: typography.editorial, fontSize: 25, lineHeight: 32, textAlign: 'center' },
  message: {
    fontFamily: typography.ui,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    maxWidth: 360,
  },
  steps: { padding: 14, gap: 12 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepIcon: {
    width: 28,
    height: 28,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepLabel: { flex: 1, fontFamily: typography.ui, fontSize: 14, fontWeight: '600' },
  debug: {
    fontSize: 11,
    lineHeight: 16,
    padding: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radii.small,
  },
  hint: { fontFamily: typography.ui, fontSize: 12, textAlign: 'center', paddingBottom: 4 },
  actions: { gap: 8 },
});
