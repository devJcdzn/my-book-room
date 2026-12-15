import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { showMenu } from '@/src/components/app-dialog';
import { DecorUnlock } from '@/src/components/celebrations/decor-unlock';
import { useMilestonePrompt } from '@/src/components/celebrations/milestone-reward-modal';
import {
  SPECIAL_EVENT_PRESETS,
  SpecialEventModal,
  type SpecialEventConfig,
} from '@/src/components/celebrations/special-event-modal';
import { StickerPackUnlock } from '@/src/components/celebrations/sticker-pack-unlock';
import {
  getCelebrationWorld,
  resolveWorldTone,
} from '@/src/components/celebrations/theme-worlds';
import { UnlockRevealStage } from '@/src/components/celebrations/unlock-reveal-stage';
import { TactileCard, tactileReliefStyle } from '@/src/components/tactile-card';
import { TransitionModal } from '@/src/components/transition-modal';
import { radii, typography } from '@/src/theme';
import { decorModel, type DecorModel } from '@/src/types/room-decor';
import { READING_MILESTONES } from '@/src/utils/reading-milestones';
import { STICKER_PACKS, type StickerPack } from '@/src/utils/sticker-rewards';

const FRAME_PREVIEW = require('@/assets/room-previews/frame.webp');

const PREVIEW_DECOR_IDS = [
  'study-ink-quill',
  'mare-stone-pedestal',
  'archive-pocket-watch',
  'mare-amphora',
  'archive-city-map',
  'study-clasp-book',
] as const;

const PREVIEW_PACK_IDS = [
  'mare-mitologica',
  'caminhos-antigos',
  'jardim-lunar',
  'estudo-encantado',
  'ceu-de-tempestade',
] as const;

type DevPalette = {
  surface: string;
  text: string;
  muted: string;
  border: string;
  accent: string;
  selection: string;
};

export function DevRewardsPreviewSection({
  isNight,
  palette,
}: {
  isNight: boolean;
  palette: DevPalette;
}) {
  const openMilestonePreview = useMilestonePrompt((s) => s.openPreview);
  const [previewDecor, setPreviewDecor] = useState<DecorModel>();
  const [previewPack, setPreviewPack] = useState<StickerPack>();
  const [previewFrame, setPreviewFrame] = useState(false);
  const [previewEvent, setPreviewEvent] = useState<SpecialEventConfig>();

  const frameTone = useMemo(
    () => resolveWorldTone(getCelebrationWorld('teahouse'), isNight),
    [isNight],
  );

  if (!__DEV__) return null;

  const haptic = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
  };

  const openMilestoneMenu = () => {
    haptic();
    showMenu('Diálogo de marco (Dev)', [
      ...READING_MILESTONES.map((milestone) => ({
        text: `${milestone.eyebrow} · ${milestone.title}`,
        onPress: () => openMilestonePreview(milestone.id, false),
      })),
      {
        text: 'Veterano (+1 escolha livre bônus)',
        onPress: () => openMilestonePreview('memories_3', true),
      },
    ]);
  };

  const openDecorMenu = () => {
    haptic();
    const models = PREVIEW_DECOR_IDS.map((id) => decorModel(id)).filter(
      (item): item is DecorModel => Boolean(item),
    );
    showMenu(
      'Animação de objeto 3D (Dev)',
      models.map((model) => ({
        text: `${model.name} · ${model.collection}`,
        onPress: () => setPreviewDecor(model),
      })),
    );
  };

  const openPackMenu = () => {
    haptic();
    const packs = PREVIEW_PACK_IDS.map((id) =>
      STICKER_PACKS.find((item) => item.id === id),
    ).filter((item): item is StickerPack => Boolean(item));
    showMenu(
      'Animação de stickers (Dev)',
      packs.map((pack) => ({
        text: pack.name,
        onPress: () => setPreviewPack(pack),
      })),
    );
  };

  const openEventMenu = () => {
    haptic();
    showMenu('Evento / Liberação especial (Dev)', [
      {
        text: 'Natal no seu cantinho · Evento sazonal',
        onPress: () => setPreviewEvent(SPECIAL_EVENT_PRESETS['natal-2026']),
      },
      {
        text: 'Edição comemorativa · Liberação especial',
        onPress: () => setPreviewEvent(SPECIAL_EVENT_PRESETS['edicao-especial']),
      },
    ]);
  };

  const rows: readonly {
    id: string;
    title: string;
    description: string;
    icon: keyof typeof Ionicons.glyphMap;
    trailingIcon: keyof typeof Ionicons.glyphMap;
    onPress: () => void;
  }[] = [
    {
      id: 'milestone-dialog',
      title: 'Diálogo de marco (escolha dupla)',
      description: 'Testa qualquer marco e abre a revelação sem salvar dados',
      icon: 'gift-outline',
      trailingIcon: 'play-outline',
      onPress: openMilestoneMenu,
    },
    {
      id: 'special-event',
      title: 'Evento / Liberação especial',
      description: 'Modelo pronto para campanhas sazonais e presentes especiais',
      icon: 'calendar-outline',
      trailingIcon: 'play-outline',
      onPress: openEventMenu,
    },
    {
      id: 'decor-reveal',
      title: 'Animação · Objeto da sala',
      description: 'Visualiza a revelação 60fps sem desbloquear nada',
      icon: 'cube-outline',
      trailingIcon: 'play-outline',
      onPress: openDecorMenu,
    },
    {
      id: 'sticker-reveal',
      title: 'Animação · Pacote de stickers',
      description: 'Visualiza a silhueta, o sunburst e o leque sem desbloquear nada',
      icon: 'albums-outline',
      trailingIcon: 'play-outline',
      onPress: openPackMenu,
    },
    {
      id: 'onboarding-frame',
      title: 'Animação · Quadro pós-onboarding',
      description: 'Visualiza a revelação do Marco 1 (Boas-vindas)',
      icon: 'image-outline',
      trailingIcon: 'play-outline',
      onPress: () => {
        haptic();
        setPreviewFrame(true);
      },
    },
    {
      id: 'all-previews',
      title: 'Central completa de animações',
      description: 'Abre coleções da sala, Nookly+, todos os stickers e conclusão de livro',
      icon: 'grid-outline',
      trailingIcon: 'chevron-forward',
      onPress: () => {
        haptic();
        router.push('/collection-unlock-preview');
      },
    },
  ];

  return (
    <>
      <View style={styles.section}>
        <View style={styles.titleRow}>
          <Text accessibilityRole="header" style={[styles.sectionTitle, { color: palette.text }]}>
            Prévia de recompensas
          </Text>
          <View style={[styles.devPill, { backgroundColor: palette.selection }]}>
            <Text style={[styles.devPillText, { color: palette.accent }]}>DEV</Text>
          </View>
        </View>

        <TactileCard
          isNight={isNight}
          radius={radii.large}
          backgroundColor={palette.surface}
          borderColor={palette.border}
        >
          {rows.map((row, index) => (
            <View key={row.id}>
              {index > 0 ? (
                <View style={[styles.divider, { backgroundColor: palette.border }]} />
              ) : null}
              <Pressable
                accessibilityRole="button"
                onPress={row.onPress}
                style={({ pressed }) => [styles.row, pressed && styles.pressed]}
              >
                <View
                  style={[
                    styles.rowIcon,
                    { backgroundColor: palette.selection },
                    tactileReliefStyle(isNight, { borderColor: palette.border, compact: true }),
                  ]}
                >
                  <Ionicons name={row.icon} size={18} color={palette.accent} accessible={false} />
                </View>
                <View style={styles.copy}>
                  <Text style={[styles.label, { color: palette.text }]}>{row.title}</Text>
                  <Text style={[styles.description, { color: palette.muted }]}>
                    {row.description}
                  </Text>
                </View>
                <Ionicons name={row.trailingIcon} size={18} color={palette.muted} accessible={false} />
              </Pressable>
            </View>
          ))}
        </TactileCard>
      </View>

      <DecorUnlock
        model={previewDecor}
        isNight={isNight}
        onClose={() => setPreviewDecor(undefined)}
      />

      <StickerPackUnlock
        pack={previewPack}
        isNight={isNight}
        onClose={() => setPreviewPack(undefined)}
      />

      <SpecialEventModal
        visible={Boolean(previewEvent)}
        event={previewEvent}
        isNight={isNight}
        onClaim={() => true}
        onClose={() => setPreviewEvent(undefined)}
      />

      <TransitionModal visible={previewFrame} onRequestClose={() => setPreviewFrame(false)}>
        <SafeAreaProvider>
          {previewFrame ? (
            <UnlockRevealStage
              tone={frameTone}
              isNight={isNight}
              eyebrow="Marco 1 · Boas-vindas"
              title="Seu primeiro quadro"
              description="Seu cantinho cresce conforme você lê. Abra o editor da sala para colocar uma foto na parede."
              heroImage={FRAME_PREVIEW}
              onClose={() => setPreviewFrame(false)}
              primaryAction={{
                label: 'Continuar',
                onPress: () => setPreviewFrame(false),
              }}
            />
          ) : null}
        </SafeAreaProvider>
      </TransitionModal>
    </>
  );
}

const styles = StyleSheet.create({
  section: { gap: 10 },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  sectionTitle: {
    fontFamily: typography.editorial,
    fontSize: 22,
    lineHeight: 30,
  },
  devPill: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  devPillText: {
    fontFamily: typography.ui,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.7,
  },
  row: {
    minHeight: 68,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  copy: { flex: 1, gap: 4 },
  label: { fontFamily: typography.ui, fontSize: 15, fontWeight: '600' },
  description: { fontSize: 13, lineHeight: 19 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 66, marginRight: 14 },
  pressed: { opacity: 0.72 },
});
