import { BETA_UNLOCK_ALL } from '@/src/config/features';
import { Redirect, router, Stack } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DecorUnlock } from '@/src/components/celebrations/decor-unlock';
import { PlusUnlock } from '@/src/components/celebrations/plus-unlock';
import { StickerPackUnlock } from '@/src/components/celebrations/sticker-pack-unlock';
import { CollectionUnlock } from '@/src/components/room/collection-unlock';
import { ScreenHeader } from '@/src/components/screen-header';
import { PAID_COLLECTIONS, type PaidCollection } from '@/src/services/collection-access';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';
import { DECOR_MODELS, type DecorModel } from '@/src/types/room-decor';
import { hasScannedBookArtwork } from '@/src/utils/book-celebration-palette';
import { STICKER_PACKS, type StickerPack } from '@/src/utils/sticker-rewards';

// Animation preview hub (DEV only): never grants access, spends credits, or simulates purchases.
export default function CollectionUnlockPreview() {
  const insets = useSafeAreaInsets();
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const books = useLibraryStore((state) => state.books);
  const isNight = resolveAmbience(ambienceMode) === 'night';

  const [collection, setCollection] = useState<PaidCollection>();
  const [stickerPack, setStickerPack] = useState<StickerPack>();
  const [plusOpen, setPlusOpen] = useState(false);
  const [decorModel, setDecorModel] = useState<DecorModel>();

  if (!__DEV__) return <Redirect href="/" />;

  const bg = isNight ? darkTheme.bg : colors.cream;
  const surface = isNight ? darkTheme.surface : colors.paper;
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const border = isNight ? darkTheme.border : colors.lineSubtle;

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
          <Text style={[styles.sectionTitle, { color: ink }]}>Coleções da sala</Text>
          <View style={styles.grid}>
            {(Object.keys(PAID_COLLECTIONS) as PaidCollection[]).map((id) => (
              <Pressable
                key={id}
                accessibilityRole="button"
                onPress={() => setCollection(id)}
                style={({ pressed }) => [
                  styles.chip,
                  { backgroundColor: surface, borderColor: border },
                  pressed && controls.buttonPressed,
                ]}
              >
                <Text style={[styles.chipText, { color: ink }]}>{PAID_COLLECTIONS[id].name}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {!BETA_UNLOCK_ALL && (
          <View style={styles.section}>
            <Text style={[styles.sectionTitle, { color: ink }]}>Nookly+</Text>
            <View style={styles.grid}>
              <Pressable
                accessibilityRole="button"
                onPress={() => setPlusOpen(true)}
                style={({ pressed }) => [
                  styles.chip,
                  { backgroundColor: surface, borderColor: border },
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
                  { backgroundColor: surface, borderColor: border },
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
                  { backgroundColor: surface, borderColor: border },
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
                  { backgroundColor: surface, borderColor: border },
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
                  { backgroundColor: surface, borderColor: border },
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

      <CollectionUnlock preview={collection} onPreviewClose={() => setCollection(undefined)} />
      <PlusUnlock
        preview={plusOpen}
        onPreviewClose={() => setPlusOpen(false)}
      />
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
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  chipText: { fontSize: 14, fontWeight: '600' },
  chipSub: { fontSize: 12 },
});
