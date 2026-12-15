import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { usePathname } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { getCelebrationWorld, resolveWorldTone } from '@/src/components/celebrations/theme-worlds';
import { UnlockRevealStage } from '@/src/components/celebrations/unlock-reveal-stage';
import { tactileReliefStyle } from '@/src/components/tactile-card';
import { TransitionModal } from '@/src/components/transition-modal';
import { useCollectionPurchases } from '@/src/services/collection-access';
import { radii, typography } from '@/src/theme';
import { PLUS_FEATURES, type PlusFeature } from '@/src/utils/plus-paywall';

const NIKO_MOMENT = require('@/assets/onboarding/niko-moment.webp');

function PlusUnlockScene({
  feature,
  onClose,
}: {
  feature?: PlusFeature | null;
  onClose: () => void;
}) {
  const { isNight, colors } = useAppTheme();
  const [playKey, setPlayKey] = useState(0);

  const world = useMemo(() => getCelebrationWorld('botanical-plus'), []);
  const tone = useMemo(() => resolveWorldTone(world, isNight), [world, isNight]);

  const specificFeature = feature ? PLUS_FEATURES[feature] : null;
  const descriptionText = specificFeature
    ? `${specificFeature.eyebrow} e todos os recursos do Nookly+ já estão disponíveis na sua biblioteca.`
    : world.tagline;

  const badgeBg = isNight ? 'rgba(237, 196, 125, 0.16)' : colors.paper;
  const badgeBorder = isNight ? 'rgba(237, 196, 125, 0.34)' : tone.border;
  const badgeColor = isNight ? colors.plusGoldLight : colors.plusGoldDark;

  return (
    <UnlockRevealStage
      tone={tone}
      isNight={isNight}
      eyebrow="Assinatura ativa"
      title="Nookly+"
      description={descriptionText}
      heroImage={NIKO_MOMENT}
      playKey={playKey}
      onReplay={() => setPlayKey((n) => n + 1)}
      onClose={onClose}
      headerBadge={
        <View
          style={[
            styles.plusBadge,
            { backgroundColor: badgeBg },
            tactileReliefStyle(isNight, { borderColor: badgeBorder, compact: true }),
          ]}
        >
          <Ionicons name="star" size={13} color={badgeColor} accessible={false} />
          <Text style={[styles.plusBadgeText, { color: badgeColor }]}>Nookly+</Text>
        </View>
      }
      primaryAction={{
        label: 'Continuar',
        onPress: onClose,
      }}
    />
  );
}

export function PlusUnlock({
  preview = false,
  previewFeature,
  onPreviewClose,
}: {
  preview?: boolean;
  previewFeature?: PlusFeature | null;
  onPreviewClose?: () => void;
} = {}) {
  const pathname = usePathname();
  const celebration = useCollectionPurchases((state) => state.plusCelebration);
  const [settled, setSettled] = useState(false);

  const shouldPresentLive = !preview && celebration.active && pathname !== '/plus';
  const [prevShouldPresent, setPrevShouldPresent] = useState(shouldPresentLive);
  if (prevShouldPresent !== shouldPresentLive) {
    setPrevShouldPresent(shouldPresentLive);
    if (!shouldPresentLive) setSettled(false);
  }

  useEffect(() => {
    if (!shouldPresentLive) return;
    const timer = setTimeout(() => setSettled(true), 260);
    return () => clearTimeout(timer);
  }, [shouldPresentLive]);

  const visible = preview || (shouldPresentLive && settled);
  const feature = preview ? previewFeature : celebration.feature;

  const close = () => {
    if (preview) {
      onPreviewClose?.();
      return;
    }
    useCollectionPurchases.setState({ plusCelebration: { active: false } });
  };

  return (
    <TransitionModal visible={visible} presentationStyle="fullScreen" onRequestClose={close}>
      <SafeAreaProvider>
        {visible ? <PlusUnlockScene feature={feature} onClose={close} /> : null}
      </SafeAreaProvider>
    </TransitionModal>
  );
}

const styles = StyleSheet.create({
  plusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  plusBadgeText: {
    fontFamily: typography.ui,
    fontSize: 12.5,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
});
