import { useAppTheme } from '@/src/app-theme';
import { ChristmasGiftSheet } from '@/src/components/christmas-gift-sheet';
import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { DecorUnlock } from '@/src/components/celebrations/decor-unlock';
import { PendingMilestoneBanner } from '@/src/components/celebrations/milestone-reward-modal';
import { LibrarySheet } from '@/src/components/library-sheet';
import { PrimaryButton } from '@/src/components/primary-button';
import { showAlert } from '@/src/components/app-dialog';
import { useLibraryStore } from '@/src/store/library-store';
import { DECOR_MODELS, DECOR_UTILITIES, decorUtility, ownsDecor, type DecorModel, type DecorUtility } from '@/src/types/room-decor';
import { findSupportPlacement, roomSupportSurfaces } from '@/src/types/room-supports';
import type { RoomLayout, RoomPiece } from '@/src/types/room-layout';
import { GENRES, type Genre, getCreditBalance, getStickerRedemptionPlan, matchesReaderGenres } from '@/src/utils/sticker-rewards';
import { colors, controls, radii, typography } from '@/src/theme';
import { DECOR_PREVIEWS } from './room-decor-assets';

export function RoomDecorCatalog({ night, free = false, onPlace }: { night: boolean; free?: boolean; onPlace: (model: DecorModel) => void }) {
  const [showGift, setShowGift] = useState(false);
  const [filter, setFilter] = useState<'genre' | 'utility'>();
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
  const { darkTheme } = useAppTheme();
  const ink = night ? darkTheme.text : colors.ink, muted = night ? darkTheme.textMuted : colors.muted;
  const catalog = DECOR_MODELS.filter(model => free ? model.cost === 0 && !model.campaign : model.cost > 0 || Boolean(model.campaign));
  const genres = [...new Set(catalog.flatMap(model => model.genres))];
  const models = catalog.filter(model => (genre === 'all' || model.genres.includes(genre))
    && (utility === 'all' || decorUtility(model) === utility));
  const filterStyle = (selected: boolean) => [styles.filter, {
    backgroundColor: night ? (selected ? darkTheme.selection : darkTheme.surfaceElevated) : (selected ? colors.sageSoft : colors.softFill),
    borderColor: selected ? (night ? darkTheme.selectionText : colors.sageDark) : 'transparent',
  }];
  const filterOptions = filter === 'genre'
    ? [{ value: 'all', label: 'Todos os gêneros' }, ...genres.map(value => ({ value, label: GENRES[value] }))]
    : [{ value: 'all', label: 'Todas as utilidades' }, ...Object.entries(DECOR_UTILITIES).map(([value, label]) => ({ value, label }))];
  const groups = [...new Set(models.map(model => model.collection))];
  const owned = selected && ownsDecor(selected.id, redemptions);
  const plan = selected ? getStickerRedemptionPlan(selected, rewards, redemptions) : undefined;
  const balance = getCreditBalance(rewards, redemptions);
  return <>
    {!free ? <PendingMilestoneBanner night={night} /> : null}
    {!free ? <View style={styles.filterGroup}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Gênero: ${genre === 'all' ? 'Todos' : GENRES[genre]}`}
        accessibilityState={{ expanded: filter === 'genre' }} onPress={() => setFilter('genre')}
        style={[...filterStyle(genre !== 'all'), styles.selector]}>
        <View style={styles.selectorCopy}>
          <Text style={[styles.filterLabel, { color: muted }]}>Gênero</Text>
          <Text numberOfLines={1} style={[styles.body, { color: ink }]}>{genre === 'all' ? 'Todos' : GENRES[genre]}</Text>
        </View>
        <Ionicons name="chevron-down" size={16} color={muted} accessible={false} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel={`Utilidade: ${utility === 'all' ? 'Todas' : DECOR_UTILITIES[utility]}`}
        accessibilityState={{ expanded: filter === 'utility' }} onPress={() => setFilter('utility')}
        style={[...filterStyle(utility !== 'all'), styles.selector]}>
        <View style={styles.selectorCopy}>
          <Text style={[styles.filterLabel, { color: muted }]}>Utilidade</Text>
          <Text numberOfLines={1} style={[styles.body, { color: ink }]}>{utility === 'all' ? 'Todas' : DECOR_UTILITIES[utility]}</Text>
        </View>
        <Ionicons name="chevron-down" size={16} color={muted} accessible={false} />
      </Pressable>
    </View> : null}
    <LibrarySheet visible={Boolean(filter)} title={filter === 'genre' ? 'Gênero' : 'Utilidade'}
      onClose={() => setFilter(undefined)} height={Math.min(height * .72, 130 + filterOptions.length * 52 * fontScale)}
      backgroundColor={night ? darkTheme.surface : colors.paper} textColor={ink} mutedColor={muted}>
      {filterOptions.map(option => {
        const checked = option.value === (filter === 'genre' ? genre : utility);
        return <Pressable key={option.value} accessibilityRole="button" accessibilityLabel={option.label} accessibilityState={{ selected: checked }}
          onPress={() => {
            if (filter === 'genre') setGenre(option.value as Genre | 'all');
            else setUtility(option.value as DecorUtility | 'all');
            setFilter(undefined);
          }} style={({ pressed }) => [styles.filterOption, pressed && controls.buttonPressed]}>
          <Text style={[styles.name, styles.selectorCopy, { color: ink }]}>{option.label}</Text>
          {checked ? <Ionicons name="checkmark" size={20} color={night ? darkTheme.selectionText : colors.sageDark} accessible={false} /> : null}
        </Pressable>;
      })}
    </LibrarySheet>
    {!models.length ? <View style={styles.group}>
      <Text style={[styles.body, { color: muted }]}>Nenhum item combina com estes filtros.</Text>
      <Pressable accessibilityRole="button" onPress={() => { setGenre('all'); setUtility('all'); }} style={styles.supportRow}>
        <Text style={[styles.name, { color: ink }]}>Limpar filtros</Text>
      </Pressable>
    </View> : null}
    {groups.map(group => <View key={group} style={styles.group}>
      <Text style={[styles.heading, { color: ink }]}>{group}</Text>
      <View style={styles.grid}>
      {models.filter(m => m.collection === group).map(model => {
        const available = ownsDecor(model.id, redemptions);
        const payment = getStickerRedemptionPlan(model, rewards, redemptions);
        const recommended = !available && !model.campaign && matchesReaderGenres(model.genres, readerGenres);
        return <Pressable key={model.id} accessibilityRole="button" accessibilityLabel={`${model.name}, ${available ? 'disponível para colocar' : model.campaign ? 'presente gratuito de Natal' : '1 escolha'}`} onPress={() => { if (model.campaign && !available) setShowGift(true); else setSelected(model); }} style={({ pressed }) => [styles.item, fontScale > 1.4 && styles.fullWidth,
          { backgroundColor: night ? darkTheme.surfaceElevated : colors.softFill }, pressed && controls.buttonPressed]}>
          <Image source={DECOR_PREVIEWS[model.id]} style={styles.preview} contentFit="contain" />
          <Ionicons name={available ? 'checkmark-circle' : 'lock-closed-outline'} size={18}
            color={night ? darkTheme.selectionText : colors.sageDark} style={styles.statusIcon} accessible={false} />
          <Text style={[styles.itemName, { color: ink }]}>{model.name}</Text>
          <Text style={[styles.body, { color: muted }]}>
            {available ? 'Disponível' : model.campaign ? 'Presente gratuito' : payment.complete ? (recommended ? 'Combina com você · 1 escolha' : 'Resgatar · 1 escolha') : '1 escolha'}
          </Text>
        </Pressable>;
      })}
      </View>
    </View>)}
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
      height={Math.min(height * .8, 650)}
      backgroundColor={night ? darkTheme.surface : colors.paper}
      textColor={ink}
      mutedColor={muted}
      footer={selected ? <PrimaryButton isNight={night} label={owned ? 'Colocar na sala' : 'Usar 1 escolha e liberar'} disabled={!owned && !plan?.complete} onPress={() => {
        if (!owned) {
          if (!useLibraryStore.getState().redeemRoomDecor(selected.id)) { showAlert('Saldo atualizado', 'Confira suas escolhas disponíveis e tente novamente.'); return; }
          pendingCelebrationRef.current = selected;
          setSelected(undefined);
          return;
        }
        onPlace(selected); setSelected(undefined);
      }} /> : null}>
      {selected ? <View style={styles.group}>
        <Image source={DECOR_PREVIEWS[selected.id]} style={styles.hero} contentFit="contain" />
        <Text style={[styles.body, { color: muted }]}>{selected.placement === 'support' ? 'Para mesas e prateleiras com espaço disponível.' : selected.placement === 'wall' ? 'Para a parede do fundo ou a parede esquerda.' : 'Para o chão da sala.'}</Text>
        {!owned ? <>
          <Text style={[styles.name, { color: ink }]}>Custo: 1 escolha de leitura</Text>
          <Text style={[styles.body, { color: muted }]}>Escolhas disponíveis: {balance.total}</Text>
          {!plan?.complete ? <Text style={[styles.body, { color: muted }]}>Conclua um livro para ganhar 1 escolha livre para seu cantinho.</Text> : null}
          {plan?.credits.map(credit => <Text key={credit.workId} style={[styles.body, { color: ink }]}>Usar leitura · {credit.title || 'Livro concluído'}</Text>)}
          <Text style={[styles.body, { color: muted }]}>Saldo após resgate: {plan?.complete ? Math.max(0, balance.total - 1) : balance.total}</Text>
        </> : <Text style={[styles.body, { color: muted }]}>Modelo disponível para reutilizar na sala.</Text>}
      </View> : null}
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
  </>;
}

export function RoomSupportPicker({ piece, layout, night, onClose, onPlace }: { piece?: RoomPiece; layout: RoomLayout; night: boolean; onClose: () => void; onPlace: (piece: RoomPiece) => void }) {
  const { height } = useWindowDimensions();
  const { darkTheme } = useAppTheme();
  const ink = night ? darkTheme.text : colors.ink, muted = night ? darkTheme.textMuted : colors.muted;
  const supports = layout.pieces.filter(p => roomSupportSurfaces(p).length);
  return <LibrarySheet visible={Boolean(piece)} title="Colocar em…" onClose={onClose} height={Math.min(height * .8, 650)} backgroundColor={night ? darkTheme.surface : colors.paper} textColor={ink} mutedColor={muted}>
    {piece ? supports.map((support, index) => <View key={support.id} style={styles.group}>
      <Text style={[styles.heading, { color: ink }]}>{DECOR_MODELS.find(m => m.id === support.modelId)?.name ?? (support.category === 'desk' ? 'Mesa' : 'Estante')} {index + 1}</Text>
      {roomSupportSurfaces(support).map(area => {
        const candidate = findSupportPlacement(piece, layout.pieces, support.id, area.id);
        return <Pressable key={area.id} accessibilityRole="button" disabled={!candidate} accessibilityState={{ disabled: !candidate }} onPress={() => { if (candidate) { onPlace(candidate); onClose(); } }} style={styles.supportRow}>
          <Text style={[styles.name, { color: candidate ? ink : muted }]}>{area.name}</Text>
          <Text style={[styles.body, { color: muted }]}>{candidate ? 'Colocar aqui' : 'Sem espaço compatível'}</Text>
        </Pressable>;
      })}
    </View>) : null}
    {!supports.length ? <Text style={[styles.body, { color: muted }]}>Adicione uma mesa, estante ou coluna para apoiar esta peça.</Text> : null}
  </LibrarySheet>;
}

const styles = StyleSheet.create({
  filterGroup: { flexDirection: 'row', gap: 8, marginBottom: 4 },
  selector: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }, selectorCopy: { flex: 1, minWidth: 0 },
  filterLabel: { fontSize: 11, lineHeight: 15 }, filterOption: { minHeight: 52, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12 },
  filter: { minHeight: 44, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 12, borderWidth: 1, justifyContent: 'center' },
  group: { gap: 12, marginBottom: 16 }, heading: { fontFamily: typography.editorial, fontSize: 18 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  item: { width: '48%', padding: 10, borderRadius: radii.large, borderCurve: 'continuous', borderWidth: 1, borderColor: 'transparent', gap: 2 },
  fullWidth: { width: '100%' }, itemName: { fontSize: 14, fontWeight: '600', flexGrow: 1 },
  statusIcon: { position: 'absolute', top: 8, right: 8 },
  preview: { width: '100%', aspectRatio: 1.38 }, hero: { width: '100%', height: 220, borderRadius: 16 },
  name: { fontSize: 15, fontWeight: '600', lineHeight: 21 }, body: { fontSize: 13, lineHeight: 19 },
  supportRow: { minHeight: 52, justifyContent: 'center', gap: 4, paddingVertical: 8 },
});
