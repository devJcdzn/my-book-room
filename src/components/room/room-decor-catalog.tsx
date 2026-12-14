import { useAppTheme } from '@/src/app-theme';
import { ChristmasGiftSheet } from '@/src/components/christmas-gift-sheet';
import { MenuView, type MenuAction } from '@expo/ui/community/menu';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRef, useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { DecorUnlock } from '@/src/components/celebrations/decor-unlock';
import { PendingMilestoneBanner } from '@/src/components/celebrations/milestone-reward-modal';
import { LibrarySheet } from '@/src/components/library-sheet';
import { PrimaryButton } from '@/src/components/primary-button';
import { TactileCard, tactileReliefStyle } from '@/src/components/tactile-card';
import { showAlert } from '@/src/components/app-dialog';
import { useLibraryStore } from '@/src/store/library-store';
import { DECOR_MODELS, DECOR_UTILITIES, decorUtility, ownsDecor, type DecorModel, type DecorUtility } from '@/src/types/room-decor';
import { findSupportPlacement, roomSupportSurfaces } from '@/src/types/room-supports';
import type { RoomLayout, RoomPiece } from '@/src/types/room-layout';
import { GENRES, type Genre, getCreditBalance, getStickerRedemptionPlan, matchesReaderGenres } from '@/src/utils/sticker-rewards';
import { controls, typography } from '@/src/theme';
import { DECOR_PREVIEWS } from './room-decor-assets';

export function RoomDecorCatalog({ night, free = false, onPlace }: { night: boolean; free?: boolean; onPlace: (model: DecorModel) => void }) {
  const [showGift, setShowGift] = useState(false);
  const [genre, setGenre] = useState<Genre | 'all'>('all');
  const [utility, setUtility] = useState<DecorUtility | 'all'>('all');
  const [selected, setSelected] = useState<DecorModel>();
  const [celebratingModel, setCelebratingModel] = useState<DecorModel>();
  const pendingCelebrationRef = useRef<DecorModel | undefined>(undefined);
  const rewards = useLibraryStore(s => s.stickerRewards);
  const redemptions = useLibraryStore(s => s.stickerRedemptions);
  const books = useLibraryStore(s => s.books);
  const readerGenres = [...new Set(books.flatMap(b => b.genres ?? []))];
  const { height, fontScale } = useWindowDimensions();
  const { colors, darkTheme } = useAppTheme();

  const sheetBg = night ? darkTheme.bg : colors.cream;
  const cardBg = night ? darkTheme.surface : colors.paper;
  const stageBg = night ? darkTheme.surfaceElevated : colors.softFill;
  const border = night ? darkTheme.border : colors.lineSubtle;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const selectionBg = night ? darkTheme.selection : colors.sageSoft;
  const ink = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;

  const catalog = DECOR_MODELS.filter(model => free ? model.cost === 0 && !model.campaign : model.cost > 0 || Boolean(model.campaign));
  const genres = [...new Set(catalog.flatMap(model => model.genres))];
  const models = catalog.filter(model => (genre === 'all' || model.genres.includes(genre))
    && (utility === 'all' || decorUtility(model) === utility));

  const genreActions: MenuAction[] = [
    { id: 'all', title: 'Todos os gêneros', state: genre === 'all' ? 'on' : 'off' },
    ...genres.map(value => ({
      id: value,
      title: GENRES[value],
      state: (genre === value ? 'on' : 'off') as 'on' | 'off',
    })),
  ];
  const utilityActions: MenuAction[] = [
    { id: 'all', title: 'Todas as utilidades', state: utility === 'all' ? 'on' : 'off' },
    ...Object.entries(DECOR_UTILITIES).map(([value, label]) => ({
      id: value,
      title: label,
      state: (utility === value ? 'on' : 'off') as 'on' | 'off',
    })),
  ];

  const groups = [...new Set(models.map(model => model.collection))];
  const owned = selected && ownsDecor(selected.id, redemptions);
  const plan = selected ? getStickerRedemptionPlan(selected, rewards, redemptions) : undefined;
  const balance = getCreditBalance(rewards, redemptions);

  return (
    <>
      {!free ? <PendingMilestoneBanner night={night} /> : null}
      {!free ? (
        <View style={styles.filterGroup}>
          <MenuView
            title="Filtrar por gênero"
            colorScheme={night ? 'dark' : 'light'}
            actions={genreActions}
            onPressAction={({ nativeEvent }) => {
              if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
              setGenre(nativeEvent.event as Genre | 'all');
            }}
            style={styles.filterFlex}
          >
            <View
              accessible
              accessibilityRole="button"
              accessibilityLabel={`Gênero: ${genre === 'all' ? 'Todos' : GENRES[genre]}`}
              style={[
                styles.filterPill,
                { backgroundColor: genre !== 'all' ? selectionBg : cardBg },
                tactileReliefStyle(night, { borderColor: genre !== 'all' ? accent : border, compact: true }),
              ]}
            >
              <Text numberOfLines={1} style={[styles.filterText, { color: genre !== 'all' ? accent : ink }]}>
                {genre === 'all' ? 'Gênero: Todos' : GENRES[genre]}
              </Text>
              <Ionicons name="chevron-down" size={14} color={genre !== 'all' ? accent : muted} accessible={false} />
            </View>
          </MenuView>

          <MenuView
            title="Filtrar por utilidade"
            colorScheme={night ? 'dark' : 'light'}
            actions={utilityActions}
            onPressAction={({ nativeEvent }) => {
              if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
              setUtility(nativeEvent.event as DecorUtility | 'all');
            }}
            style={styles.filterFlex}
          >
            <View
              accessible
              accessibilityRole="button"
              accessibilityLabel={`Utilidade: ${utility === 'all' ? 'Todas' : DECOR_UTILITIES[utility]}`}
              style={[
                styles.filterPill,
                { backgroundColor: utility !== 'all' ? selectionBg : cardBg },
                tactileReliefStyle(night, { borderColor: utility !== 'all' ? accent : border, compact: true }),
              ]}
            >
              <Text numberOfLines={1} style={[styles.filterText, { color: utility !== 'all' ? accent : ink }]}>
                {utility === 'all' ? 'Tipo: Todos' : DECOR_UTILITIES[utility]}
              </Text>
              <Ionicons name="chevron-down" size={14} color={utility !== 'all' ? accent : muted} accessible={false} />
            </View>
          </MenuView>
        </View>
      ) : null}

      {!models.length ? (
        <TactileCard isNight={night} compact backgroundColor={cardBg} borderColor={border} style={styles.emptyCard}>
          <Text style={[styles.body, { color: muted }]}>Nenhum item combina com estes filtros.</Text>
          <PrimaryButton
            label="Limpar filtros"
            tone="secondary"
            isNight={night}
            onPress={() => { setGenre('all'); setUtility('all'); }}
          />
        </TactileCard>
      ) : null}

      {groups.map(group => (
        <View key={group} style={styles.group}>
          <Text style={[styles.heading, { color: ink }]}>{group}</Text>
          <View style={styles.grid}>
            {models.filter(m => m.collection === group).map(model => {
              const available = ownsDecor(model.id, redemptions);
              const payment = getStickerRedemptionPlan(model, rewards, redemptions);
              const recommended = !available && !model.campaign && matchesReaderGenres(model.genres, readerGenres);
              const statusHint = available
                ? null
                : model.campaign
                  ? 'Presente gratuito'
                  : payment.complete
                    ? (recommended ? 'Combina · 1 escolha' : 'Resgatar · 1 escolha')
                    : '1 escolha';

              return (
                <TactileCard
                  key={model.id}
                  isNight={night}
                  compact
                  backgroundColor={cardBg}
                  borderColor={border}
                  radius={18}
                  style={[styles.itemCard, fontScale > 1.4 && styles.fullWidth]}
                >
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`${model.name}, ${available ? 'disponível para colocar' : model.campaign ? 'presente gratuito de Natal' : '1 escolha'}`}
                    onPress={() => {
                      if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                      if (model.campaign && !available) setShowGift(true);
                      else setSelected(model);
                    }}
                    style={({ pressed }) => [styles.itemInner, pressed && controls.buttonPressed]}
                  >
                    <View style={[styles.previewStage, { backgroundColor: stageBg }]}>
                      <Image source={DECOR_PREVIEWS[model.id]} style={styles.preview} contentFit="contain" />
                    </View>
                    <View style={styles.itemCopy}>
                      <View style={styles.itemHeading}>
                        <Text numberOfLines={2} style={[styles.itemName, styles.flex, { color: ink }]}>{model.name}</Text>
                        <Ionicons
                          name={available ? 'checkmark-circle' : 'lock-closed-outline'}
                          size={16}
                          color={available ? accent : muted}
                          style={styles.itemStatusIcon}
                          accessible={false}
                        />
                      </View>
                      {statusHint ? (
                        <Text numberOfLines={1} style={[styles.itemHint, { color: recommended || model.campaign ? accent : muted }]}>
                          {statusHint}
                        </Text>
                      ) : null}
                    </View>
                  </Pressable>
                </TactileCard>
              );
            })}
          </View>
        </View>
      ))}

      <LibrarySheet
        visible={Boolean(selected)}
        title={selected?.name ?? 'Decoração'}
        onClose={() => setSelected(undefined)}
        onDismiss={() => {
          const unlocked = pendingCelebrationRef.current;
          if (unlocked) {
            pendingCelebrationRef.current = undefined;
            setCelebratingModel(unlocked);
          }
        }}
        height={Math.min(height * .8, 620)}
        backgroundColor={sheetBg}
        borderColor={border}
        textColor={ink}
        mutedColor={muted}
        footer={selected ? (
          <PrimaryButton
            isNight={night}
            label={owned ? 'Colocar na sala' : 'Usar 1 escolha e liberar'}
            disabled={!owned && !plan?.complete}
            onPress={() => {
              if (!owned) {
                if (!useLibraryStore.getState().redeemRoomDecor(selected.id)) {
                  showAlert('Saldo atualizado', 'Confira suas escolhas disponíveis e tente novamente.');
                  return;
                }
                pendingCelebrationRef.current = selected;
                setSelected(undefined);
                return;
              }
              onPlace(selected);
              setSelected(undefined);
            }}
          />
        ) : null}
      >
        {selected ? (
          <View style={styles.detailStack}>
            <TactileCard isNight={night} backgroundColor={cardBg} borderColor={border} radius={20} style={styles.heroCard}>
              <View style={[styles.heroStage, { backgroundColor: stageBg }]}>
                <Image source={DECOR_PREVIEWS[selected.id]} style={styles.hero} contentFit="contain" />
              </View>
              <Text style={[styles.body, { color: muted }]}>
                {selected.placement === 'support'
                  ? 'Para mesas e prateleiras com espaço disponível.'
                  : selected.placement === 'wall'
                    ? 'Para a parede do fundo ou a parede esquerda.'
                    : 'Para o chão da sala.'}
              </Text>
            </TactileCard>
            <TactileCard isNight={night} compact backgroundColor={cardBg} borderColor={border} radius={18} style={styles.detailInfoCard}>
              {!owned ? (
                <>
                  <Text style={[styles.name, { color: ink }]}>Custo: 1 escolha de leitura</Text>
                  <Text style={[styles.body, { color: muted }]}>Escolhas disponíveis: {balance.total}</Text>
                  {!plan?.complete ? (
                    <Text style={[styles.body, { color: muted }]}>Conclua um livro para ganhar 1 escolha livre para seu cantinho.</Text>
                  ) : null}
                  {plan?.credits.map(credit => (
                    <Text key={credit.workId} style={[styles.body, { color: ink }]}>
                      Usar leitura · {credit.title || 'Livro concluído'}
                    </Text>
                  ))}
                  <Text style={[styles.body, { color: muted }]}>
                    Saldo após resgate: {plan?.complete ? Math.max(0, balance.total - 1) : balance.total}
                  </Text>
                </>
              ) : (
                <Text style={[styles.body, { color: muted }]}>Modelo liberado para reutilizar na sua sala.</Text>
              )}
            </TactileCard>
          </View>
        ) : null}
      </LibrarySheet>

      <ChristmasGiftSheet visible={showGift} night={night} onClose={() => setShowGift(false)} />

      <DecorUnlock
        model={celebratingModel}
        isNight={night}
        ownedCount={
          celebratingModel
            ? DECOR_MODELS.filter(
                (item) =>
                  item.collection === celebratingModel.collection &&
                  item.cost > 0 &&
                  ownsDecor(item.id, redemptions),
              ).length
            : undefined
        }
        totalCount={
          celebratingModel
            ? DECOR_MODELS.filter(
                (item) => item.collection === celebratingModel.collection && item.cost > 0,
              ).length
            : undefined
        }
        onClose={() => setCelebratingModel(undefined)}
        onPlace={(model) => {
          setCelebratingModel(undefined);
          onPlace(model);
        }}
      />
    </>
  );
}

export function RoomSupportPicker({ piece, layout, night, onClose, onPlace }: { piece?: RoomPiece; layout: RoomLayout; night: boolean; onClose: () => void; onPlace: (piece: RoomPiece) => void }) {
  const { height } = useWindowDimensions();
  const { colors, darkTheme } = useAppTheme();
  const sheetBg = night ? darkTheme.bg : colors.cream;
  const cardBg = night ? darkTheme.surface : colors.paper;
  const border = night ? darkTheme.border : colors.lineSubtle;
  const divider = night ? darkTheme.borderSubtle : colors.line;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const ink = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const supports = layout.pieces.filter(p => roomSupportSurfaces(p).length);

  return (
    <LibrarySheet
      visible={Boolean(piece)}
      title="Colocar em…"
      onClose={onClose}
      height={Math.min(height * .8, 620)}
      backgroundColor={sheetBg}
      borderColor={border}
      textColor={ink}
      mutedColor={muted}
    >
      <View style={styles.supportStack}>
        {piece ? supports.map((support, index) => (
          <TactileCard key={support.id} isNight={night} compact backgroundColor={cardBg} borderColor={border} radius={18} style={styles.supportCard}>
            <Text style={[styles.supportHeading, { color: ink }]}>
              {DECOR_MODELS.find(m => m.id === support.modelId)?.name ?? (support.category === 'desk' ? 'Mesa' : 'Estante')} {index + 1}
            </Text>
            {roomSupportSurfaces(support).map((area, areaIndex) => {
              const candidate = findSupportPlacement(piece, layout.pieces, support.id, area.id);
              return (
                <View key={area.id}>
                  {areaIndex > 0 && <View style={[styles.supportDivider, { backgroundColor: divider }]} />}
                  <Pressable
                    accessibilityRole="button"
                    disabled={!candidate}
                    accessibilityState={{ disabled: !candidate }}
                    onPress={() => { if (candidate) { onPlace(candidate); onClose(); } }}
                    style={({ pressed }) => [styles.supportRow, pressed && candidate && controls.buttonPressed]}
                  >
                    <View style={styles.supportRowCopy}>
                      <Text style={[styles.name, { color: candidate ? ink : muted }]}>{area.name}</Text>
                      <Text style={[styles.body, { color: candidate ? accent : muted }]}>
                        {candidate ? 'Colocar aqui' : 'Sem espaço compatível'}
                      </Text>
                    </View>
                    {candidate ? <Ionicons name="chevron-forward" size={17} color={muted} accessible={false} /> : null}
                  </Pressable>
                </View>
              );
            })}
          </TactileCard>
        )) : null}
        {!supports.length ? (
          <TactileCard isNight={night} compact backgroundColor={cardBg} borderColor={border} style={styles.emptyCard}>
            <Text style={[styles.body, { color: muted }]}>
              Adicione uma mesa, estante ou coluna para apoiar esta peça.
            </Text>
          </TactileCard>
        ) : null}
      </View>
    </LibrarySheet>
  );
}

const styles = StyleSheet.create({
  filterGroup: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  filterFlex: { flex: 1 },
  filterPill: {
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 13,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  filterText: { flex: 1, fontSize: 13, fontWeight: '600' },
  emptyCard: { padding: 16, gap: 12, marginBottom: 12 },
  group: { gap: 10, marginBottom: 14 },
  heading: { fontFamily: typography.editorial, fontSize: 19, lineHeight: 24 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  itemCard: { width: '48%', padding: 0, overflow: 'hidden' },
  fullWidth: { width: '100%' },
  itemInner: { padding: 8, gap: 8 },
  previewStage: {
    height: 88,
    borderRadius: 12,
    borderCurve: 'continuous',
    padding: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  preview: { width: '100%', height: '100%' },
  flex: { flex: 1 },
  itemCopy: { paddingHorizontal: 2, paddingBottom: 2, gap: 2 },
  itemHeading: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 6,
  },
  itemStatusIcon: { marginTop: 1 },
  itemName: { fontSize: 13.5, fontWeight: '600', lineHeight: 18 },
  itemHint: { fontSize: 11.5, fontWeight: '600', lineHeight: 15 },
  detailStack: { gap: 12, paddingTop: 6 },
  heroCard: { padding: 14, gap: 10 },
  heroStage: {
    height: 200,
    borderRadius: 14,
    borderCurve: 'continuous',
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hero: { width: '100%', height: '100%' },
  detailInfoCard: { padding: 16, gap: 6 },
  name: { fontSize: 15, fontWeight: '600', lineHeight: 21 },
  body: { fontSize: 13, lineHeight: 19 },
  supportStack: { gap: 12, paddingTop: 6 },
  supportCard: { padding: 14, gap: 4 },
  supportHeading: { fontFamily: typography.editorial, fontSize: 18, marginBottom: 4 },
  supportDivider: { height: StyleSheet.hairlineWidth },
  supportRow: { minHeight: 50, flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8 },
  supportRowCopy: { flex: 1, gap: 2 },
});
