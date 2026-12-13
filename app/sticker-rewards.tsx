import { ChristmasGiftSheet } from '@/src/components/christmas-gift-sheet';
import Ionicons from '@expo/vector-icons/Ionicons';
import { MenuView, type MenuAction } from '@expo/ui/community/menu';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '@/src/components/book-cover';
import { StickerPackUnlock } from '@/src/components/celebrations/sticker-pack-unlock';
import { LibrarySheet } from '@/src/components/library-sheet';
import { PrimaryButton } from '@/src/components/primary-button';
import { ReadingEmptyState } from '@/src/components/reading-empty-state';
import { ScreenHeader } from '@/src/components/screen-header';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { STICKER_ASSETS } from '@/src/components/sticker-assets';
import { StickerRow } from '@/src/components/sticker-picker';
import { refreshStickerCatalog } from '@/src/services/sticker-catalog';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';
import {
  GENRES,
  getCreditTypeLabel,
  getPackCost,
  getStickerProgress,
  getStickerRedemptionPlan,
  STARTER_STICKER_PACK_ID,
  STICKER_PACKS,
  type Genre,
  type RewardRecord,
  type StickerPack,
} from '@/src/utils/sticker-rewards';

type ScreenTab = 'album' | 'books';
type PackFilter = 'all' | 'unlocked' | 'locked';

const TABS = [
  { id: 'album', label: 'Álbum' },
  { id: 'books', label: 'Meus livros' },
] as const;

const FILTER_LABELS: Record<PackFilter, string> = {
  all: 'Todos',
  unlocked: 'Liberados',
  locked: 'Bloqueados',
};

function formatGenreNames(genres: Genre[]): string {
  const names = genres.map((genre) => GENRES[genre]);
  if (names.length <= 1) return names[0] ?? 'Geral';
  return `${names.slice(0, -1).join(', ')} e ${names[names.length - 1]}`;
}

function formatAcceptedCredits(genres: Genre[]): string {
  const names = [...genres.map((genre) => GENRES[genre]), 'Universal'];
  if (names.length <= 1) return names[0] ?? 'Universal';
  return `${names.slice(0, -1).join(', ')} ou ${names[names.length - 1]}`;
}

function creditCountLabel(count: number): string {
  return count === 1 ? '1 crédito' : `${count} créditos`;
}

function missingCreditsLabel(missing: number, genres: Genre[]): string {
  const accepted = formatAcceptedCredits(genres);
  if (missing === 1) return `Falta 1 crédito de ${accepted}.`;
  return `Faltam ${missing} créditos de ${accepted}.`;
}

export default function StickerRewardsScreen() {
  const insets = useSafeAreaInsets();
  const { height } = useWindowDimensions();
  const books = useLibraryStore((state) => state.books);
  const rewards = useLibraryStore((state) => state.stickerRewards);
  const redemptions = useLibraryStore((state) => state.stickerRedemptions);
  const redeemStickerPack = useLibraryStore((state) => state.redeemStickerPack);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const night = resolveAmbience(ambienceMode) === 'night';

  const [showGift, setShowGift] = useState(false);
  const [tab, setTab] = useState<ScreenTab>('album');
  const [packFilter, setPackFilter] = useState<PackFilter>('all');
  const [genreFilter, setGenreFilter] = useState<Genre | null>(null);
  const [selectedPackId, setSelectedPackId] = useState<string>();
  const [celebratingPack, setCelebratingPack] = useState<StickerPack>();
  const pendingCelebrationRef = useRef<StickerPack | undefined>(undefined);
  const [redeemError, setRedeemError] = useState('');
  const [editingBookId, setEditingBookId] = useState<string>();
  const [genreDraft, setGenreDraft] = useState<Genre[]>([]);
  const [packs, setPacks] = useState(STICKER_PACKS);

  useEffect(() => {
    let active = true;
    void refreshStickerCatalog().then((catalog) => {
      if (active) setPacks(catalog);
    });
    return () => {
      active = false;
    };
  }, []);

  const bg = night ? darkTheme.bg : colors.cream;
  const ink = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const surface = night ? darkTheme.surface : colors.paper;
  const wash = night ? darkTheme.surfaceElevated : colors.softFill;
  const border = night ? darkTheme.border : colors.line;
  const subtleBorder = night ? darkTheme.border : colors.lineSubtle;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const pillActiveBg = night ? darkTheme.selection : colors.sageSoft;
  const dangerColor = night ? darkTheme.danger : colors.danger;

  const progress = useMemo(
    () => getStickerProgress(rewards, redemptions, packs),
    [rewards, redemptions, packs],
  );
  const { unlockedPackIds, creditBalance } = progress;

  const { totalStickers, unlockedStickers } = useMemo(() => {
    let total = 0;
    let unlocked = 0;
    for (const pack of packs) {
      total += pack.stickers.length;
      if (unlockedPackIds.has(pack.id)) unlocked += pack.stickers.length;
    }
    return { totalStickers: total, unlockedStickers: unlocked };
  }, [packs, unlockedPackIds]);

  const packPlans = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getStickerRedemptionPlan>>();
    for (const pack of packs) {
      if (pack.campaign || unlockedPackIds.has(pack.id) || pack.id === STARTER_STICKER_PACK_ID) continue;
      map.set(pack.id, getStickerRedemptionPlan(pack, rewards, redemptions));
    }
    return map;
  }, [packs, unlockedPackIds, rewards, redemptions]);

  const completedBooks = useMemo(
    () => books.filter((book) => book.status === 'completed' || Boolean(book.completions?.length)),
    [books],
  );
  const unclassifiedBooks = useMemo(
    () => completedBooks.filter((book) => !book.genresConfirmed),
    [completedBooks],
  );
  const classifiedBooks = useMemo(
    () => completedBooks.filter((book) => Boolean(book.genresConfirmed)),
    [completedBooks],
  );

  const bookCreditStatus = useMemo(() => {
    const packNameById = new Map(packs.map((pack) => [pack.id, pack.name]));
    const spentPackByWorkId = new Map<string, string>();
    for (const redemption of redemptions) {
      const name = packNameById.get(redemption.packId) ?? '';
      for (const creditId of redemption.creditIds) {
        spentPackByWorkId.set(creditId, name);
      }
    }
    const rewardByWorkId = new Map<string, RewardRecord>();
    const rewardByBookId = new Map<string, RewardRecord>();
    for (const reward of rewards) {
      rewardByWorkId.set(reward.workId, reward);
      rewardByBookId.set(reward.bookId, reward);
    }

    const map = new Map<string, { reward?: RewardRecord; isAvailable: boolean; isSpent: boolean; spentPackName?: string }>();
    for (const book of completedBooks) {
      const workKey = book.openLibraryWorkKey || book.id;
      const reward = rewardByWorkId.get(workKey) ?? rewardByBookId.get(book.id);
      if (!reward || !reward.earned) {
        map.set(book.id, { reward, isAvailable: false, isSpent: false });
        continue;
      }
      const isSpent = spentPackByWorkId.has(reward.workId);
      const spentPackName = spentPackByWorkId.get(reward.workId) || undefined;
      map.set(book.id, {
        reward,
        isAvailable: !isSpent,
        isSpent,
        spentPackName,
      });
    }
    return map;
  }, [completedBooks, rewards, redemptions, packs]);

  const availableGenres = useMemo(() => {
    const list: Genre[] = [];
    for (const pack of packs) {
      for (const genre of pack.genres) {
        if (!list.includes(genre)) list.push(genre);
      }
    }
    return list;
  }, [packs]);

  const filterMenuActions = useMemo<MenuAction[]>(() => [
    {
      id: 'status-group',
      title: 'Exibir',
      displayInline: true,
      subactions: (['all', 'unlocked', 'locked'] as const).map((status) => ({
        id: `status:${status}`,
        title: FILTER_LABELS[status],
        state: packFilter === status && !genreFilter ? 'on' : 'off',
      })),
    },
    {
      id: 'genre-group',
      title: 'Por gênero',
      displayInline: true,
      subactions: availableGenres.map((genre) => ({
        id: `genre:${genre}`,
        title: GENRES[genre],
        state: genreFilter === genre ? 'on' : 'off',
      })),
    },
  ], [availableGenres, genreFilter, packFilter]);

  const handleFilterMenuAction = (eventId: string) => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    if (eventId.startsWith('status:')) {
      const next = eventId.slice('status:'.length) as PackFilter;
      setPackFilter(next);
      setGenreFilter(null);
      return;
    }
    if (eventId.startsWith('genre:')) {
      const next = eventId.slice('genre:'.length) as Genre;
      setPackFilter('all');
      setGenreFilter((prev) => (prev === next ? null : next));
    }
  };

  const activeFilterLabel = genreFilter
    ? GENRES[genreFilter]
    : FILTER_LABELS[packFilter];
  const hasActiveFilter = Boolean(genreFilter || packFilter !== 'all');

  const filteredPacks = useMemo(
    () =>
      packs
        .filter((pack) => {
          const isUnlocked = unlockedPackIds.has(pack.id);
          if (packFilter === 'unlocked' && !isUnlocked) return false;
          if (packFilter === 'locked' && isUnlocked) return false;
          if (genreFilter && !pack.genres.includes(genreFilter)) return false;
          return true;
        })
        .sort((a, b) => {
          const aCampaign = Number(Boolean(a.campaign));
          const bCampaign = Number(Boolean(b.campaign));
          if (bCampaign !== aCampaign) return bCampaign - aCampaign;
          const aReady = Number(Boolean(packPlans.get(a.id)?.complete));
          const bReady = Number(Boolean(packPlans.get(b.id)?.complete));
          return bReady - aReady;
        }),
    [packs, unlockedPackIds, packFilter, genreFilter, packPlans],
  );

  const selectedPack = packs.find((pack) => pack.id === selectedPackId);
  const selectedIsStarter = selectedPack?.id === STARTER_STICKER_PACK_ID;
  const selectedUnlocked = Boolean(selectedPack && unlockedPackIds.has(selectedPack.id));
  const selectedCost = selectedPack ? getPackCost(selectedPack) : 0;
  const selectedPlan =
    selectedPack && !selectedUnlocked
      ? getStickerRedemptionPlan(selectedPack, rewards, redemptions)
      : undefined;
  const selectedSpecificGenres =
    selectedPlan?.credits
      .filter((credit) => credit.genres.length === 1)
      .map((credit) => credit.genres[0]) ?? [];
  const repeatedGenre = selectedSpecificGenres.find(
    (genre) => selectedSpecificGenres.filter((candidate) => candidate === genre).length > 1,
  );
  const editingBook = books.find((book) => book.id === editingBookId);
  const editingCreditInfo = editingBook ? bookCreditStatus.get(editingBook.id) : undefined;

  const openBookEditor = (bookId: string) => {
    const book = books.find((item) => item.id === bookId);
    if (!book) return;
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    setGenreDraft(book.genresConfirmed ? book.genres ?? [] : []);
    setEditingBookId(bookId);
  };

  const saveBookGenres = () => {
    if (!editingBook) return;
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    useLibraryStore.getState().setBookGenres(editingBook.id, genreDraft);
    setEditingBookId(undefined);
  };

  const closePackSheet = () => {
    setSelectedPackId(undefined);
    setRedeemError('');
  };

  const handleRedeem = () => {
    if (!selectedPack || selectedUnlocked || !selectedPlan?.complete) return;
    setRedeemError('');
    if (redeemStickerPack(selectedPack.id)) {
      pendingCelebrationRef.current = selectedPack;
      setSelectedPackId(undefined);
      return;
    }
    setRedeemError('Seu saldo mudou. Confira seus créditos e tente novamente.');
  };

  const openCredits = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    router.push('/sticker-credits');
  };

  const openLibrary = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    router.push('/(tabs)/books');
  };

  const renderBookRow = (
    book: (typeof completedBooks)[number],
    pending: boolean,
    index: number,
  ) => {
    const creditInfo = bookCreditStatus.get(book.id);
    const genreLabel = pending
      ? 'Gênero não definido'
      : book.genres?.length
        ? book.genres.map((genre) => GENRES[genre]).join(' · ')
        : 'Universal';

    const statusText = creditInfo?.isSpent
      ? creditInfo.spentPackName
        ? `Usado em ${creditInfo.spentPackName}`
        : 'Crédito utilizado'
      : creditInfo?.isAvailable
        ? pending
          ? 'Crédito Universal disponível'
          : 'Crédito disponível'
        : null;
    const isAvailable = Boolean(creditInfo?.isAvailable);

    return (
      <Pressable
        key={book.id}
        accessibilityRole="button"
        accessibilityLabel={`Revisar gêneros de ${book.title}`}
        onPress={() => openBookEditor(book.id)}
        style={({ pressed }) => [
          styles.bookRow,
          index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: subtleBorder },
          pressed && styles.pressed,
        ]}
      >
        <BookCover
          color={book.coverColor}
          coverUrl={book.coverUrl}
          artwork={book.artwork}
          style={styles.bookCover}
        />
        <View style={styles.bookCopy}>
          <Text numberOfLines={1} style={[styles.bookTitle, { color: ink }]}>
            {book.title}
          </Text>
          <Text numberOfLines={1} style={[styles.bookGenre, { color: muted }]}>
            {genreLabel}
          </Text>
          {statusText ? (
            <View style={styles.bookStatusRow}>
              <Ionicons
                name={isAvailable ? 'ticket-outline' : 'checkmark-done-outline'}
                size={13}
                color={isAvailable ? accent : muted}
                accessible={false}
              />
              <Text
                numberOfLines={1}
                style={[
                  styles.bookStatusText,
                  { color: isAvailable ? accent : muted },
                  isAvailable && styles.bookStatusAccent,
                ]}
              >
                {statusText}
              </Text>
            </View>
          ) : null}
        </View>
        {pending ? (
          <View style={[styles.definePill, { backgroundColor: pillActiveBg }]}>
            <Text style={[styles.definePillText, { color: accent }]}>Definir</Text>
          </View>
        ) : (
          <Ionicons name="chevron-forward" size={16} color={muted} accessible={false} />
        )}
      </Pressable>
    );
  };

  return (
    <View style={[styles.screen, { backgroundColor: bg }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <StatusBar style={night ? 'light' : 'dark'} />
      <ScreenHeader
        title="Stickers"
        isNight={night}
        onBack={() => (router.canGoBack() ? router.back() : router.replace('/(tabs)/profile'))}
        rightWidth={68}
        right={(
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${creditCountLabel(creditBalance.total)}. Ver extrato.`}
            onPress={openCredits}
            style={({ pressed }) => [
              styles.creditButton,
              { backgroundColor: surface, borderColor: border },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="ticket-outline" size={15} color={accent} accessible={false} />
            <Text style={[styles.creditCount, { color: ink }]}>
              {creditBalance.total > 99 ? '99+' : creditBalance.total}
            </Text>
          </Pressable>
        )}
      />

      <SegmentedTabs
        items={TABS}
        selected={tab}
        onSelect={(value) => setTab(value as ScreenTab)}
        isNight={night}
      />

      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[
          styles.content,
          { paddingBottom: Math.max(insets.bottom, 24) + 28 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          key={tab}
          entering={FadeIn.duration(110).reduceMotion(ReduceMotion.System)}
          style={styles.stage}
        >
          {tab === 'album' ? (
            <>
              {/* Single quiet album bar: count + native filter menu */}
              <View style={styles.albumToolbar}>
                <Text style={[styles.albumCount, { color: muted }]}>
                  {unlockedStickers} de {totalStickers} stickers
                </Text>

                <MenuView
                  title="Filtrar coleção"
                  colorScheme={night ? 'dark' : 'light'}
                  actions={filterMenuActions}
                  onPressAction={({ nativeEvent }) => handleFilterMenuAction(nativeEvent.event)}
                >
                  <View
                    accessible
                    accessibilityRole="button"
                    accessibilityLabel={`Filtrar stickers: ${activeFilterLabel}`}
                    style={styles.filterTrigger}
                  >
                    <Text
                      style={[
                        styles.filterTriggerText,
                        { color: hasActiveFilter ? accent : muted },
                      ]}
                    >
                      {activeFilterLabel}
                    </Text>
                    <Ionicons
                      name="chevron-down"
                      size={14}
                      color={hasActiveFilter ? accent : muted}
                      accessible={false}
                    />
                  </View>
                </MenuView>
              </View>

              {/* Open editorial sticker sets */}
              {filteredPacks.length === 0 ? (
                <ReadingEmptyState
                  isNight={night}
                  compact
                  emblemIcon="sparkles-outline"
                  title={
                    packFilter === 'locked'
                      ? 'Coleção completa'
                      : packFilter === 'unlocked'
                        ? 'Nenhum conjunto liberado'
                        : 'Nenhum conjunto encontrado'
                  }
                  description={
                    genreFilter
                      ? `Não há conjuntos nesta seleção para ${GENRES[genreFilter]}.`
                      : packFilter === 'locked'
                        ? 'Você já desbloqueou todos os conjuntos disponíveis.'
                        : 'Conclua leituras para ganhar créditos e desbloquear novos stickers.'
                  }
                  label={hasActiveFilter ? 'Ver todos' : undefined}
                  onPress={
                    hasActiveFilter
                      ? () => {
                          if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                          setPackFilter('all');
                          setGenreFilter(null);
                        }
                      : undefined
                  }
                />
              ) : (
                <View style={styles.packList}>
                  {filteredPacks.map((pack) => {
                    const isStarter = pack.id === STARTER_STICKER_PACK_ID;
                    const isUnlocked = unlockedPackIds.has(pack.id);
                    const cost = getPackCost(pack);
                    const plan = packPlans.get(pack.id);
                    const canRedeem = Boolean(plan?.complete);
                    const genreTag = pack.campaign ? 'Natal' : formatGenreNames(pack.genres);

                    return (
                      <Pressable
                        key={pack.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${pack.name}, ${pack.stickers.length} stickers`}
                        onPress={() => {
                          if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                          if (pack.campaign) {
                            setShowGift(true);
                            return;
                          }
                          setRedeemError('');
                          setSelectedPackId(pack.id);
                        }}
                        style={({ pressed }) => [styles.packSection, pressed && styles.pressed]}
                      >
                        <View style={styles.packHeading}>
                          <View style={styles.packTitleCol}>
                            <Text numberOfLines={1} style={[styles.packName, { color: ink }]}>
                              {pack.name}
                            </Text>
                            <Text numberOfLines={1} style={[styles.packMeta, { color: muted }]}>
                              {genreTag} · {pack.stickers.length} stickers
                            </Text>
                          </View>

                          {isUnlocked ? (
                            <Ionicons name="checkmark" size={17} color={accent} accessible={false} />
                          ) : pack.campaign ? (
                            <View style={styles.cueRow}>
                              <Text style={[styles.cueText, { color: accent }]}>Presente</Text>
                              <Ionicons name="chevron-forward" size={14} color={accent} accessible={false} />
                            </View>
                          ) : canRedeem ? (
                            <View style={styles.cueRow}>
                              <Text style={[styles.cueText, { color: accent }]}>Liberar</Text>
                              <Ionicons name="chevron-forward" size={14} color={accent} accessible={false} />
                            </View>
                          ) : (
                            <View style={styles.cueRow}>
                              <Ionicons name="lock-closed-outline" size={13} color={muted} accessible={false} />
                              {!isStarter ? (
                                <Text style={[styles.lockCost, { color: muted }]}>{cost}</Text>
                              ) : null}
                            </View>
                          )}
                        </View>

                        <View
                          style={[
                            styles.stickerSheet,
                            { backgroundColor: surface, borderColor: subtleBorder },
                            !pack.campaign && !isUnlocked && !canRedeem && styles.stickerSheetLocked,
                          ]}
                        >
                          <StickerRow
                            ids={pack.stickers.map((sticker) => sticker.id)}
                            size={50}
                            gap={12}
                            scrapbook
                          />
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </>
          ) : (
            <>
              {/* Anchored editorial credit summary card */}
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={`${creditCountLabel(creditBalance.total)} disponíveis. Ver extrato.`}
                onPress={openCredits}
                style={({ pressed }) => [
                  styles.creditsCard,
                  { backgroundColor: surface, borderColor: subtleBorder },
                  pressed && styles.pressed,
                ]}
              >
                <View style={styles.creditsCardTop}>
                  <View style={styles.creditsStatCol}>
                    <View style={styles.creditsNumberRow}>
                      <Text style={[styles.creditsBigNum, { color: ink }]}>
                        {creditBalance.total}
                      </Text>
                      <Text style={[styles.creditsUnitLabel, { color: muted }]}>
                        {creditBalance.total === 1 ? 'crédito disponível' : 'créditos disponíveis'}
                      </Text>
                    </View>
                    <Text style={[styles.creditsMeta, { color: muted }]}>
                      {completedBooks.length === 0
                        ? 'Cada livro concluído gera 1 crédito'
                        : `${completedBooks.length} ${completedBooks.length === 1 ? 'livro concluído' : 'livros concluídos'}`}
                    </Text>
                  </View>

                  <View style={styles.extractLink}>
                    <Text style={[styles.extractLinkText, { color: accent }]}>Extrato</Text>
                    <Ionicons name="chevron-forward" size={14} color={accent} accessible={false} />
                  </View>
                </View>

                <View style={[styles.creditsDivider, { backgroundColor: subtleBorder }]} />

                <Text style={[styles.creditsFootnote, { color: muted }]}>
                  Toque em um livro para definir ou ajustar o gênero do crédito.
                </Text>
              </Pressable>

              {completedBooks.length === 0 ? (
                <ReadingEmptyState
                  isNight={night}
                  compact
                  emblemIcon="book-outline"
                  title="Conclua sua primeira leitura"
                  description="Ao finalizar um livro, ele aparece aqui para confirmar o gênero e gerar créditos para sua coleção."
                  label="Ir para a biblioteca"
                  icon="library-outline"
                  onPress={openLibrary}
                />
              ) : (
                <>
                  {unclassifiedBooks.length > 0 ? (
                    <View style={styles.booksSection}>
                      <View style={styles.booksSectionHeader}>
                        <Text style={[styles.booksSectionTitle, { color: ink }]}>Aguardando gênero</Text>
                        <Text style={[styles.booksSectionCount, { color: accent }]}>
                          {unclassifiedBooks.length}
                        </Text>
                      </View>
                      <View style={[styles.booksCard, { backgroundColor: surface, borderColor: subtleBorder }]}>
                        {unclassifiedBooks.map((book, index) => renderBookRow(book, true, index))}
                      </View>
                    </View>
                  ) : null}

                  {classifiedBooks.length > 0 ? (
                    <View style={styles.booksSection}>
                      <View style={styles.booksSectionHeader}>
                        <Text style={[styles.booksSectionTitle, { color: ink }]}>Livros concluídos</Text>
                        <Text style={[styles.booksSectionCount, { color: muted }]}>
                          {classifiedBooks.length}
                        </Text>
                      </View>
                      <View style={[styles.booksCard, { backgroundColor: surface, borderColor: subtleBorder }]}>
                        {classifiedBooks.map((book, index) => renderBookRow(book, false, index))}
                      </View>
                    </View>
                  ) : null}
                </>
              )}
            </>
          )}
        </Animated.View>
      </ScrollView>

      <ChristmasGiftSheet visible={showGift} night={night} onClose={() => setShowGift(false)} />

      {/* Pack Details & Redemption Sheet */}
      <LibrarySheet
        visible={Boolean(selectedPack)}
        title={selectedPack?.name ?? 'Conjunto'}
        description={
          selectedPack
            ? `${formatGenreNames(selectedPack.genres)} · ${selectedPack.stickers.length} stickers · ${selectedIsStarter ? 'Inicial' : creditCountLabel(selectedCost)}`
            : undefined
        }
        onClose={closePackSheet}
        onDismiss={() => {
          const unlocked = pendingCelebrationRef.current;
          if (unlocked) {
            pendingCelebrationRef.current = undefined;
            setCelebratingPack(unlocked);
          }
        }}
        height={Math.min(Math.round(height * 0.82), 680)}
        backgroundColor={surface}
        textColor={ink}
        mutedColor={muted}
        footer={
          selectedPack ? (
            <View style={styles.sheetFooter}>
              {redeemError ? (
                <Text style={[styles.redeemError, { color: dangerColor }]}>{redeemError}</Text>
              ) : null}
              {selectedUnlocked ? (
                <View style={styles.unlockedFooterRow}>
                  <Ionicons name="checkmark-circle" size={18} color={accent} accessible={false} />
                  <Text style={[styles.unlockedText, { color: accent }]}>
                    Disponível em Memórias e Coleções
                  </Text>
                </View>
              ) : selectedPlan?.complete ? (
                <PrimaryButton
                  label={`Liberar por ${creditCountLabel(selectedPlan.cost)}`}
                  isNight={night}
                  onPress={handleRedeem}
                />
              ) : (
                <>
                  <PrimaryButton
                    label="Ir para a biblioteca"
                    isNight={night}
                    onPress={() => {
                      closePackSheet();
                      openLibrary();
                    }}
                  />
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      closePackSheet();
                      openCredits();
                    }}
                    style={({ pressed }) => [styles.secondarySheetLink, pressed && styles.pressed]}
                  >
                    <Text style={[styles.secondarySheetLinkText, { color: accent }]}>
                      Ver meus créditos
                    </Text>
                  </Pressable>
                </>
              )}
            </View>
          ) : null
        }
      >
        {selectedPack ? (
          <View style={styles.sheetContent}>
            {!selectedUnlocked && selectedPlan ? (
              <View style={styles.redemptionBlock}>
                <View style={[styles.sheetInsetBox, { backgroundColor: wash, borderColor: border }]}>
                  <View style={styles.sheetKvRow}>
                    <Text style={[styles.sheetKvKey, { color: muted }]}>Necessário</Text>
                    <Text style={[styles.sheetKvVal, { color: ink }]}>
                      {creditCountLabel(selectedPlan.cost)}
                    </Text>
                  </View>
                  <View style={[styles.sheetKvRow, styles.sheetKvDivider, { borderTopColor: border }]}>
                    <Text style={[styles.sheetKvKey, { color: muted }]}>Compatíveis no saldo</Text>
                    <Text style={[styles.sheetKvVal, { color: selectedPlan.compatibleCount > 0 ? accent : ink }]}>
                      {creditCountLabel(selectedPlan.compatibleCount)}
                    </Text>
                  </View>
                  {selectedPlan.complete ? (
                    <View style={[styles.sheetKvRow, styles.sheetKvDivider, { borderTopColor: border }]}>
                      <Text style={[styles.sheetKvKey, { color: muted }]}>Saldo restante</Text>
                      <Text style={[styles.sheetKvVal, { color: ink }]}>
                        {creditCountLabel(Math.max(0, creditBalance.total - selectedPlan.credits.length))}
                      </Text>
                    </View>
                  ) : null}
                </View>

                {selectedPlan.credits.length > 0 ? (
                  <View style={styles.creditsSelectionBlock}>
                    <Text style={[styles.sheetSectionLabel, { color: muted }]}>
                      Créditos selecionados
                    </Text>
                    <View style={[styles.sheetInsetBox, { backgroundColor: wash, borderColor: border }]}>
                      {selectedPlan.credits.map((credit, index) => (
                        <View
                          key={credit.workId}
                          style={[
                            styles.creditSourceRow,
                            index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
                          ]}
                        >
                          <Text numberOfLines={1} style={[styles.creditSourceBook, { color: ink }]}>
                            {credit.title || 'Leitura concluída'}
                          </Text>
                          <Text style={[styles.creditSourceType, { color: accent }]}>
                            {getCreditTypeLabel(credit)}
                          </Text>
                        </View>
                      ))}
                    </View>
                    {selectedPlan.hasSubstitution ? (
                      <Text style={[styles.substitutionNote, { color: accent }]}>
                        {repeatedGenre
                          ? `Você pode usar ${selectedPlan.cost} créditos de ${GENRES[repeatedGenre]} para liberar este conjunto.`
                          : 'Créditos Universais completam automaticamente o que faltar.'}
                      </Text>
                    ) : null}
                  </View>
                ) : null}

                {!selectedPlan.complete ? (
                  <Text style={[styles.missingNote, { color: muted }]}>
                    {missingCreditsLabel(selectedPlan.missingCredits, selectedPack.genres)} Conclua uma leitura compatível ou confirme o gênero de um livro já lido.
                  </Text>
                ) : null}
              </View>
            ) : null}

            <View style={styles.stickerGrid}>
              {selectedPack.stickers.map((sticker) => (
                <View
                  key={sticker.id}
                  style={[styles.stickerTile, { backgroundColor: wash, borderColor: border }]}
                >
                  <Image
                    source={STICKER_ASSETS[sticker.id]}
                    style={styles.stickerTileImage}
                    contentFit="contain"
                  />
                  <Text numberOfLines={2} style={[styles.stickerTileLabel, { color: ink }]}>
                    {sticker.label}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        ) : null}
      </LibrarySheet>

      {/* Edit Book Genres Sheet */}
      <LibrarySheet
        visible={Boolean(editingBook)}
        title="Revisar gêneros"
        onClose={() => setEditingBookId(undefined)}
        height={Math.min(Math.round(height * 0.74), 580)}
        backgroundColor={surface}
        textColor={ink}
        mutedColor={muted}
        footer={(
          <View style={styles.sheetFooter}>
            <Text style={[styles.sheetHint, { color: muted }]}>
              {editingCreditInfo?.isSpent
                ? editingCreditInfo.spentPackName
                  ? `O crédito desta obra já foi usado em ${editingCreditInfo.spentPackName}.`
                  : 'O crédito desta obra já foi utilizado.'
                : 'Sem gêneros selecionados, o livro gera um crédito Universal.'}
            </Text>
            <PrimaryButton label="Salvar gêneros" isNight={night} onPress={saveBookGenres} />
          </View>
        )}
      >
        {editingBook ? (
          <View style={styles.genreSheetBody}>
            <View style={[styles.sheetBookPreview, { backgroundColor: wash, borderColor: border }]}>
              <BookCover
                color={editingBook.coverColor}
                coverUrl={editingBook.coverUrl}
                artwork={editingBook.artwork}
                style={styles.sheetBookCover}
              />
              <View style={styles.bookCopy}>
                <Text numberOfLines={2} style={[styles.bookTitle, { color: ink }]}>
                  {editingBook.title}
                </Text>
                {editingBook.author ? (
                  <Text numberOfLines={1} style={[styles.bookSub, { color: muted }]}>
                    {editingBook.author}
                  </Text>
                ) : null}
                {!editingCreditInfo?.isSpent ? (
                  <Text style={[styles.sheetBookCreditPreview, { color: accent }]}>
                    {genreDraft.length === 0
                      ? 'Gerará 1 crédito Universal'
                      : `Gerará 1 crédito de ${genreDraft.map((genre) => GENRES[genre]).join(' ou ')}`}
                  </Text>
                ) : null}
              </View>
            </View>

            <View style={styles.genreOptions}>
              {Object.entries(GENRES).map(([id, label]) => {
                const genre = id as Genre;
                const selected = genreDraft.includes(genre);
                return (
                  <Pressable
                    key={genre}
                    accessibilityRole="button"
                    accessibilityState={{ selected }}
                    onPress={() => {
                      if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                      setGenreDraft((current) =>
                        selected
                          ? current.filter((item) => item !== genre)
                          : [...current, genre],
                      );
                    }}
                    style={({ pressed }) => [
                      styles.genreOption,
                      {
                        backgroundColor: selected ? pillActiveBg : wash,
                        borderColor: selected ? 'transparent' : border,
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    {selected ? (
                      <Ionicons name="checkmark" size={15} color={accent} accessible={false} />
                    ) : null}
                    <Text
                      style={[
                        styles.genreOptionText,
                        { color: selected ? accent : ink },
                        selected && styles.genreOptionTextSelected,
                      ]}
                    >
                      {label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}
      </LibrarySheet>

      <StickerPackUnlock
        pack={celebratingPack}
        isNight={night}
        onClose={() => setCelebratingPack(undefined)}
        onUseInDiary={() => {
          setCelebratingPack(undefined);
          router.push('/(tabs)/diary');
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 640,
    alignSelf: 'center',
    paddingHorizontal: 20,
    paddingTop: 10,
  },
  stage: { gap: 18 },
  pressed: controls.buttonPressed,

  creditButton: {
    minHeight: 36,
    paddingHorizontal: 12,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  creditCount: {
    fontFamily: typography.ui,
    fontSize: 13.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },

  albumToolbar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 32,
  },
  albumCount: {
    fontFamily: typography.ui,
    fontSize: 13,
    fontVariant: ['tabular-nums'],
  },
  filterTrigger: {
    minHeight: 34,
    paddingLeft: 10,
    paddingRight: 2,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  filterTriggerText: {
    fontFamily: typography.ui,
    fontSize: 13.5,
    fontWeight: '600',
  },

  packList: {
    gap: 26,
  },
  packSection: {
    gap: 10,
  },
  packHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingHorizontal: 2,
  },
  packTitleCol: {
    flex: 1,
    gap: 2,
  },
  packName: {
    fontFamily: typography.editorial,
    fontSize: 20,
    lineHeight: 26,
  },
  packMeta: {
    fontFamily: typography.ui,
    fontSize: 12.5,
    lineHeight: 17,
  },
  cueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  cueText: {
    fontFamily: typography.ui,
    fontSize: 13,
    fontWeight: '600',
  },
  lockCost: {
    fontFamily: typography.ui,
    fontSize: 12.5,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  stickerSheet: {
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 14,
    paddingVertical: 18,
  },
  stickerSheetLocked: {
    opacity: 0.45,
  },

  creditsCard: {
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 15,
    gap: 12,
    marginTop: 4,
  },
  creditsCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  creditsStatCol: {
    flex: 1,
    gap: 2,
  },
  creditsNumberRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 7,
  },
  creditsBigNum: {
    fontFamily: typography.editorial,
    fontSize: 28,
    lineHeight: 34,
    fontVariant: ['tabular-nums'],
  },
  creditsUnitLabel: {
    fontFamily: typography.ui,
    fontSize: 14,
    fontWeight: '500',
  },
  creditsMeta: {
    fontFamily: typography.ui,
    fontSize: 12.5,
  },
  extractLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingVertical: 4,
  },
  extractLinkText: {
    fontFamily: typography.ui,
    fontSize: 13.5,
    fontWeight: '600',
  },
  creditsDivider: {
    height: StyleSheet.hairlineWidth,
  },
  creditsFootnote: {
    fontFamily: typography.ui,
    fontSize: 12.5,
    lineHeight: 18,
  },

  booksSection: {
    gap: 9,
  },
  booksSectionHeader: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
  },
  booksSectionTitle: {
    fontFamily: typography.editorial,
    fontSize: 20,
    lineHeight: 26,
  },
  booksSectionCount: {
    fontFamily: typography.ui,
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  booksCard: {
    borderRadius: radii.large,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  bookRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  bookCover: {
    width: 42,
    height: 62,
    borderRadius: 5,
  },
  bookCopy: {
    flex: 1,
    gap: 3,
  },
  bookTitle: {
    fontFamily: typography.editorial,
    fontSize: 16.5,
    lineHeight: 22,
  },
  bookGenre: {
    fontFamily: typography.ui,
    fontSize: 12.5,
    lineHeight: 17,
  },
  bookStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  bookStatusText: {
    fontFamily: typography.ui,
    fontSize: 12.5,
    lineHeight: 16,
    flexShrink: 1,
  },
  bookStatusAccent: {
    fontWeight: '600',
  },
  bookSub: {
    fontFamily: typography.ui,
    fontSize: 13,
    lineHeight: 17,
  },
  definePill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  definePillText: {
    fontFamily: typography.ui,
    fontSize: 12.5,
    fontWeight: '600',
  },

  sheetFooter: {
    gap: 10,
  },
  redeemError: {
    fontFamily: typography.ui,
    fontSize: 13,
    textAlign: 'center',
  },
  unlockedFooterRow: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  unlockedText: {
    fontFamily: typography.ui,
    fontSize: 14,
    fontWeight: '600',
  },
  secondarySheetLink: {
    minHeight: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondarySheetLinkText: {
    fontFamily: typography.ui,
    fontSize: 14,
    fontWeight: '600',
  },
  sheetContent: {
    gap: 16,
    paddingBottom: 12,
  },
  redemptionBlock: {
    gap: 12,
  },
  sheetInsetBox: {
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  sheetKvRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  sheetKvDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sheetKvKey: {
    fontFamily: typography.ui,
    fontSize: 13,
  },
  sheetKvVal: {
    fontFamily: typography.ui,
    fontSize: 13,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  creditsSelectionBlock: {
    gap: 6,
  },
  sheetSectionLabel: {
    fontFamily: typography.ui,
    fontSize: 12,
    fontWeight: '600',
    paddingHorizontal: 2,
  },
  creditSourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  creditSourceBook: {
    flex: 1,
    fontFamily: typography.ui,
    fontSize: 13,
    fontWeight: '500',
  },
  creditSourceType: {
    fontFamily: typography.ui,
    fontSize: 12,
    fontWeight: '600',
  },
  substitutionNote: {
    fontFamily: typography.ui,
    fontSize: 12,
    lineHeight: 17,
    paddingHorizontal: 2,
  },
  missingNote: {
    fontFamily: typography.ui,
    fontSize: 13,
    lineHeight: 19,
  },
  stickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  stickerTile: {
    width: '31%',
    flexGrow: 1,
    minWidth: 94,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    alignItems: 'center',
    gap: 8,
  },
  stickerTileImage: {
    width: 56,
    height: 56,
  },
  stickerTileLabel: {
    fontFamily: typography.ui,
    fontSize: 12,
    lineHeight: 15,
    textAlign: 'center',
  },

  sheetHint: {
    fontFamily: typography.ui,
    fontSize: 12.5,
    lineHeight: 17,
    textAlign: 'center',
  },
  genreSheetBody: {
    gap: 14,
    paddingBottom: 12,
  },
  sheetBookPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  sheetBookCover: {
    width: 42,
    height: 62,
    borderRadius: 5,
  },
  sheetBookCreditPreview: {
    fontFamily: typography.ui,
    fontSize: 12.5,
    fontWeight: '600',
    marginTop: 2,
  },
  genreOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  genreOption: {
    minHeight: 38,
    paddingHorizontal: 13,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  genreOptionText: {
    fontFamily: typography.ui,
    fontSize: 13.5,
    fontWeight: '500',
  },
  genreOptionTextSelected: {
    fontWeight: '600',
  },
});
