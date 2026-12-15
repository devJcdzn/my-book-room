import { useAppTheme } from '@/src/app-theme';
import { useBetaUnlockAll } from '@/src/config/features';
import { Redirect, router, Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DecorUnlock } from '@/src/components/celebrations/decor-unlock';
import { useMilestonePrompt } from '@/src/components/celebrations/milestone-reward-modal';
import { PlusUnlock } from '@/src/components/celebrations/plus-unlock';
import {
  SPECIAL_EVENT_PRESETS,
  SpecialEventModal,
  type SpecialEventConfig,
} from '@/src/components/celebrations/special-event-modal';
import { StickerPackUnlock } from '@/src/components/celebrations/sticker-pack-unlock';
import { CollectionUnlock } from '@/src/components/room/collection-unlock';
import { ScreenHeader } from '@/src/components/screen-header';
import { tactileReliefStyle } from '@/src/components/tactile-card';
import { PAID_COLLECTIONS, type PaidCollection } from '@/src/services/collection-access';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import { DECOR_MODELS, type DecorModel } from '@/src/types/room-decor';
import { hasScannedBookArtwork } from '@/src/utils/book-celebration-palette';
import { READING_MILESTONES } from '@/src/utils/reading-milestones';
import { STICKER_PACKS, type StickerPack } from '@/src/utils/sticker-rewards';

// Animation preview hub (DEV only): never grants access, spends credits, or simulates purchases.
export default function CollectionUnlockPreview() {
  const betaUnlockAll = useBetaUnlockAll();
  const { colors, darkTheme, isNight } = useAppTheme();
  const insets = useSafeAreaInsets();
  const books = useLibraryStore((state) => state.books);
  const openMilestonePreview = useMilestonePrompt((state) => state.openPreview);

  const [collection, setCollection] = useState<PaidCollection>();
  const [stickerPack, setStickerPack] = useState<StickerPack>();
  const [plusOpen, setPlusOpen] = useState(false);
  const [decorModel, setDecorModel] = useState<DecorModel>();
  const [specialEvent, setSpecialEvent] = useState<SpecialEventConfig>();

  if (!__DEV__) return <Redirect href="/" />;

  const bg = isNight ? darkTheme.bg : colors.cream;
  const surface = isNight ? darkTheme.surface : colors.paper;
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const border = isNight ? darkTheme.border : colors.line;

  const themedDecor = DECOR_MODELS.filter((item) => item.cost > 0);
  const completedBooks = books.filter((book) => book.status === 'completed');
  const scannedCompleted = completedBooks.find((book) => hasScannedBookArtwork(book));
  const flatCompleted = completedBooks.find((book) => !hasScannedBookArtwork(book));

  return (
    <View style={[styles.screen, { backgroundColor: bg }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader
        title="Prévias de animações"
        isNight={isNight}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
      />

      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 16) + 24 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: ink }]}>Eventos e marcos</Text>
          <View style={styles.grid}>
            <Pressable
              accessibilityRole="button"
              onPress={() => setSpecialEvent(SPECIAL_EVENT_PRESETS['natal-2026'])}
              style={({ pressed }) => [
                styles.chip,
                { backgroundColor: surface },
                tactileReliefStyle(isNight, { borderColor: border, compact: true }),
                pressed && controls.buttonPressed,
              ]}
            >
              <Text style={[styles.chipText, { color: ink }]}>Natal no seu cantinho</Text>
              <Text style={[styles.chipSub, { color: muted }]}>Evento sazonal</Text>
            </Pressable>
            <Pressable
              accessibilityRole="button"
              onPress={() => setSpecialEvent(SPECIAL_EVENT_PRESETS['edicao-especial'])}
              style={({ pressed }) => [
                styles.chip,
                { backgroundColor: surface },
                tactileReliefStyle(isNight, { borderColor: border, compact: true }),
                pressed && controls.buttonPressed,
              ]}
            >
              <Text style={[styles.chipText, { color: ink }]}>Edição comemorativa</Text>
              <Text style={[styles.chipSub, { color: muted }]}>Liberação especial</Text>
            </Pressable>
            {READING_MILESTONES.map((milestone) => (
              <Pressable
                key={milestone.id}
                accessibilityRole="button"
                onPress={() => openMilestonePreview(milestone.id, false)}
                style={({ pressed }) => [
                  styles.chip,
                  { backgroundColor: surface },
                  tactileReliefStyle(isNight, { borderColor: border, compact: true }),
                  pressed && controls.buttonPressed,
                ]}
              >
                <Text style={[styles.chipText, { color: ink }]}>{milestone.title}</Text>
                <Text style={[styles.chipSub, { color: muted }]}>{milestone.eyebrow}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: ink }]}>Coleções da sala</Text>
          <View style={styles.grid}>
            {(Object.keys(PAID_COLLECTIONS) as PaidCollection[]).map((id) => (
              <Pressable
                key={id}
                accessibilityRole="button"
                onPress={() => setCollection(id)}
                style={({ pressed }) => [
                  styles.chip,
                  { backgroundColor: surface },
                  tactileReliefStyle(isNight, { borderColor: border, compact: true }),
                  pressed && controls.buttonPressed,
                ]}
              >
                <Text style={[styles.chipText, { color: ink }]}>{PAID_COLLECTIONS[id].name}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {!betaUnlockAll && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: ink }]}>Nookly+</Text>
            <View style={styles.grid}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setPlusOpen(true)}
                style={({ pressed }) => [
                  styles.chip,
                  { backgroundColor: surface },
                  tactileReliefStyle(isNight, { borderColor: border, compact: true }),
                  pressed && controls.buttonPressed,
                ]}
              >
                <Text style={[styles.chipText, { color: ink }]}>Assinatura Nookly+</Text>
              </Pressable>
            </View>
          </View>
        )}

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: ink }]}>Conjuntos de stickers (10)</Text>
          <View style={styles.grid}>
            {STICKER_PACKS.map((pack) => (
              <Pressable
                key={pack.id}
                accessibilityRole="button"
                onPress={() => setStickerPack(pack)}
                style={({ pressed }) => [
                  styles.chip,
                  { backgroundColor: surface },
                  tactileReliefStyle(isNight, { borderColor: border, compact: true }),
                  pressed && controls.buttonPressed,
                ]}
              >
                <Text style={[styles.chipText, { color: ink }]}>{pack.name}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: ink }]}>Peças 3D temáticas da sala (12)</Text>
          <View style={styles.grid}>
            {themedDecor.map((model) => (
              <Pressable
                key={model.id}
                accessibilityRole="button"
                onPress={() => setDecorModel(model)}
                style={({ pressed }) => [
                  styles.chip,
                  { backgroundColor: surface },
                  tactileReliefStyle(isNight, { borderColor: border, compact: true }),
                  pressed && controls.buttonPressed,
                ]}
              >
                <Text style={[styles.chipText, { color: ink }]}>{model.name}</Text>
                <Text style={[styles.chipSub, { color: muted }]}>{model.collection}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: ink }]}>Conclusão de livro</Text>
          <View style={styles.grid}>
            {scannedCompleted ? (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.push({
                    pathname: '/book-reward',
                    params: { bookId: scannedCompleted.id },
                  })
                }
                style={({ pressed }) => [
                  styles.chip,
                  { backgroundColor: surface },
                  tactileReliefStyle(isNight, { borderColor: border, compact: true }),
                  pressed && controls.buttonPressed,
                ]}
              >
                <Text style={[styles.chipText, { color: ink }]}>
                  Modo 3D: {scannedCompleted.title}
                </Text>
                <Text style={[styles.chipSub, { color: muted }]}>Livro escaneado</Text>
              </Pressable>
            ) : null}
            {flatCompleted ? (
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  router.push({
                    pathname: '/book-reward',
                    params: { bookId: flatCompleted.id },
                  })
                }
                style={({ pressed }) => [
                  styles.chip,
                  { backgroundColor: surface },
                  tactileReliefStyle(isNight, { borderColor: border, compact: true }),
                  pressed && controls.buttonPressed,
                ]}
              >
                <Text style={[styles.chipText, { color: ink }]}>
                  Modo Pôster: {flatCompleted.title}
                </Text>
                <Text style={[styles.chipSub, { color: muted }]}>Livro sem scan 3D</Text>
              </Pressable>
            ) : null}
            {!scannedCompleted && !flatCompleted ? (
              <Text style={[styles.chipSub, { color: muted }]}>
                Conclua um livro na estante para testar a celebração de conclusão.
              </Text>
            ) : null}
          </View>
        </View>
      </ScrollView>

      <SpecialEventModal
        visible={Boolean(specialEvent)}
        event={specialEvent}
        isNight={isNight}
        onClaim={() => true}
        onClose={() => setSpecialEvent(undefined)}
      />
      <CollectionUnlock preview={collection} onPreviewClose={() => setCollection(undefined)} />
      <PlusUnlock preview={plusOpen} onPreviewClose={() => setPlusOpen(false)} />
      <StickerPackUnlock
        pack={stickerPack}
        isNight={isNight}
        onClose={() => setStickerPack(undefined)}
      />
      <DecorUnlock
        model={decorModel}
        isNight={isNight}
        ownedCount={2}
        totalCount={3}
        onClose={() => setDecorModel(undefined)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 20, paddingTop: 8, gap: 22 },
  section: { gap: 10 },
  sectionTitle: { fontFamily: typography.editorial, fontSize: 22 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: radii.medium,
    gap: 2,
  },
  chipText: { fontSize: 14, fontWeight: '600' },
  chipSub: { fontSize: 12 },
});
