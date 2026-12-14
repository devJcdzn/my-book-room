import { useMemo } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { resolveDecorWorld, resolveWorldTone } from '@/src/components/celebrations/theme-worlds';
import { UnlockRevealStage } from '@/src/components/celebrations/unlock-reveal-stage';
import { DECOR_PREVIEWS } from '@/src/components/room/room-decor-assets';
import { TransitionModal } from '@/src/components/transition-modal';
import type { DecorModel } from '@/src/types/room-decor';

function placementHint(placement: DecorModel['placement']) {
  if (placement === 'wall') return 'Pronto para pendurar na parede da sua sala de leitura.';
  if (placement === 'support') return 'Pronto para apoiar em mesas, estantes ou no pedestal da sala.';
  return 'Pronto para posicionar no chão da sua sala de leitura.';
}

function DecorUnlockScene({
  model,
  isNight,
  eyebrowOverride,
  ownedCount,
  totalCount,
  onClose,
  onPlace,
}: {
  model: DecorModel;
  isNight: boolean;
  eyebrowOverride?: string;
  ownedCount?: number;
  totalCount?: number;
  onClose: () => void;
  onPlace?: (model: DecorModel) => void;
}) {
  const world = useMemo(
    () => resolveDecorWorld(model.collection, model.genres),
    [model.collection, model.genres],
  );
  const tone = useMemo(() => resolveWorldTone(world, isNight), [world, isNight]);

  const progressText =
    ownedCount !== undefined && totalCount !== undefined && totalCount > 0
      ? ` · ${ownedCount}/${totalCount}`
      : '';
  const eyebrow = eyebrowOverride ?? `${model.collection}${progressText}`;

  return (
    <UnlockRevealStage
      tone={tone}
      isNight={isNight}
      eyebrow={eyebrow}
      title={model.name}
      description={placementHint(model.placement)}
      heroImage={DECOR_PREVIEWS[model.id]}
      onClose={onClose}
      primaryAction={
        onPlace
          ? { label: 'Colocar na sala', onPress: () => onPlace(model) }
          : { label: 'Continuar', onPress: onClose }
      }
      secondaryAction={onPlace ? { label: 'Continuar', onPress: onClose } : undefined}
    />
  );
}

export function DecorUnlock({
  model,
  isNight,
  eyebrowOverride,
  ownedCount,
  totalCount,
  onClose,
  onPlace,
}: {
  model?: DecorModel;
  isNight: boolean;
  eyebrowOverride?: string;
  ownedCount?: number;
  totalCount?: number;
  onClose: () => void;
  onPlace?: (model: DecorModel) => void;
}) {
  return (
    <TransitionModal visible={Boolean(model)} onRequestClose={onClose}>
      <SafeAreaProvider>
        {model ? (
          <DecorUnlockScene
            key={model.id}
            model={model}
            isNight={isNight}
            eyebrowOverride={eyebrowOverride}
            ownedCount={ownedCount}
            totalCount={totalCount}
            onClose={onClose}
            onPlace={onPlace}
          />
        ) : null}
      </SafeAreaProvider>
    </TransitionModal>
  );
}
