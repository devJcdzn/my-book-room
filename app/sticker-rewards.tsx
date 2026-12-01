import Ionicons from '@expo/vector-icons/Ionicons';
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
import { ScreenHeader } from '@/src/components/screen-header';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { STICKER_ASSETS } from '@/src/components/sticker-assets';
import { StickerRow } from '@/src/components/sticker-picker';
import { refreshStickerCatalog } from '@/src/services/sticker-catalog';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, darkTheme, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';
import {
  GENRES,
  getAvailableCredits,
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

type ScreenTab = 'stickers' | 'books' | 'progress';
type PackFilter = 'all' | 'unlocked' | 'locked';

const TABS = [
  { id: 'stickers', label: 'Stickers', icon: 'sparkles-outline' },
  { id: 'books', label: 'Seus livros', icon: 'book-outline' },
  { id: 'progress', label: 'Conquistas', icon: 'ribbon-outline' },
] as const;

const PACK_FILTERS: readonly { id: PackFilter; label: string }[] = [
  { id: 'all', label: 'Todos' },
  { id: 'unlocked', label: 'Meus' },
  { id: 'locked', label: 'Bloqueados' },
];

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
  if (missing === 1) {
    return `Falta 1 crédito de ${accepted}.`;
  }
  return `Faltam ${missing} créditos de ${accepted}.`;
}

export default function StickerRewardsScreen() {
  const insets = useSafeAreaInsets();
  const { height, fontScale } = useWindowDimensions();
  const books = useLibraryStore((state) => state.books);
  const rewards = useLibraryStore((state) => state.stickerRewards);
  const redemptions = useLibraryStore((state) => state.stickerRedemptions);
  const redeemStickerPack = useLibraryStore((state) => state.redeemStickerPack);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const night = resolveAmbience(ambienceMode) === 'night';

  const [tab, setTab] = useState<ScreenTab>('stickers');
  const [packFilter, setPackFilter] = useState<PackFilter>('all');
  const [genreFilter, setGenreFilter] = useState<Genre | null>(null);
  const [genresExpanded, setGenresExpanded] = useState(false);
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

  const availableCredits = useMemo(
    () => getAvailableCredits(rewards, redemptions),
    [rewards, redemptions],
  );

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
      if (unlockedPackIds.has(pack.id) || pack.id === STARTER_STICKER_PACK_ID) continue;
      map.set(pack.id, getStickerRedemptionPlan(pack, rewards, redemptions));
    }
    return map;
  }, [packs, unlockedPackIds, rewards, redemptions]);

  const redeemableCount = useMemo(() => {
    let count = 0;
    for (const plan of packPlans.values()) {
      if (plan.complete) count += 1;
    }
    return count;
  }, [packPlans]);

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
      const name = packNameById.get(redemption.packId) ?? 'um conjunto';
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

    const map = new Map<string, { reward?: RewardRecord; isAvailable: boolean; spentPackName?: string }>();
    for (const book of completedBooks) {
      const workKey = book.openLibraryWorkKey || book.id;
      const reward = rewardByWorkId.get(workKey) ?? rewardByBookId.get(book.id);
      if (!reward || !reward.earned) {
        map.set(book.id, { reward, isAvailable: false });
        continue;
      }
      const spentPackName = spentPackByWorkId.get(reward.workId);
      map.set(book.id, {
        reward,
        isAvailable: !spentPackName,
        spentPackName,
      });
    }
    return map;
  }, [completedBooks, rewards, redemptions, packs]);

  const completedByGenre = useMemo(() => {
    const counts = new Map<Genre, number>();
    for (const reward of rewards) {
      if (!reward.earned) continue;
      for (const genre of reward.genres) counts.set(genre, (counts.get(genre) ?? 0) + 1);
    }
    return counts;
  }, [rewards]);

  const genreStats = useMemo(() => {
    const visibleGenres: Genre[] = [];
    for (const pack of packs) {
      for (const genre of pack.genres) {
        if (!visibleGenres.includes(genre)) visibleGenres.push(genre);
      }
    }
    return visibleGenres.map((genre) => {
      const matchingPacks = packs.filter((pack) => pack.genres.includes(genre));
      const unlockedPacks = matchingPacks.filter((pack) => unlockedPackIds.has(pack.id));
      const featuredPack = unlockedPacks[0] ?? matchingPacks[0];
      const previewStickerIds = matchingPacks
        .flatMap((pack) => pack.stickers.slice(0, 1).map((sticker) => sticker.id))
        .slice(0, 2);
      const compatibleCredits = availableCredits.filter((credit) =>
        credit.genres.includes(genre),
      ).length;
      const readyPackCount = matchingPacks.filter(
        (pack) => packPlans.get(pack.id)?.complete,
      ).length;

      return {
        genre,
        booksRead: completedByGenre.get(genre) ?? 0,
        unlocked: unlockedPacks.length,
        total: matchingPacks.length,
        featuredStickerId: featuredPack?.stickers[0]?.id,
        previewStickerIds:
          previewStickerIds.length > 0
            ? previewStickerIds
            : featuredPack?.stickers.slice(0, 2).map((sticker) => sticker.id) ?? [],
        compatibleCredits,
        readyPackCount,
      };
    });
  }, [packs, completedByGenre, unlockedPackIds, availableCredits, packPlans]);

  const sortedGenreStats = useMemo(
    () =>
      [...genreStats].sort(
        (a, b) =>
          b.readyPackCount - a.readyPackCount ||
          b.unlocked / Math.max(1, b.total) - a.unlocked / Math.max(1, a.total) ||
          b.booksRead - a.booksRead,
      ),
    [genreStats],
  );

  const topGenre = useMemo(() => {
    const withReads = genreStats.filter((item) => item.booksRead > 0);
    if (!withReads.length) return undefined;
    return [...withReads].sort(
      (a, b) => b.booksRead - a.booksRead || b.unlocked - a.unlocked,
    )[0];
  }, [genreStats]);

  const filteredPacks = useMemo(
    () =>
      packs.filter((pack) => {
        const isUnlocked = unlockedPackIds.has(pack.id);
        if (packFilter === 'unlocked' && !isUnlocked) return false;
        if (packFilter === 'locked' && isUnlocked) return false;
        if (genreFilter && !pack.genres.includes(genreFilter)) return false;
        return true;
      }),
    [packs, unlockedPackIds, packFilter, genreFilter],
  );

  const selectedPack = packs.find((pack) => pack.id === selectedPackId);
  const selectedIsStarter = selectedPack?.id === STARTER_STICKER_PACK_ID;
  const selectedUnlocked = Boolean(selectedPack && unlockedPackIds.has(selectedPack.id));
  const selectedCost = selectedPack ? getPackCost(selectedPack) : 0;
  const selectedPlan = selectedPack && !selectedUnlocked
    ? getStickerRedemptionPlan(selectedPack, rewards, redemptions)
    : undefined;
  const selectedSpecificGenres = selectedPlan?.credits
    .filter((credit) => credit.genres.length === 1)
    .map((credit) => credit.genres[0]) ?? [];
  const repeatedGenre = selectedSpecificGenres.find(
    (genre) => selectedSpecificGenres.filter((candidate) => candidate === genre).length > 1,
  );
  const editingBook = books.find((book) => book.id === editingBookId);
  const editingCreditInfo = editingBook ? bookCreditStatus.get(editingBook.id) : undefined;

  const collectionPercent = Math.round((progress.unlockedCount / Math.max(1, progress.totalPacks)) * 100);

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

  const openGenreInStickers = (genre: Genre) => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    setPackFilter('all');
    setGenreFilter(genre);
    setTab('stickers');
  };

  const summaryCaption = progress.unlockedCount >= progress.totalPacks
    ? 'Todos os conjuntos da coleção foram liberados.'
    : redeemableCount > 0
      ? `${redeemableCount === 1 ? '1 conjunto pronto' : `${redeemableCount} conjuntos prontos`} para liberar com seu saldo.`
      : creditBalance.total > 0
        ? `Você tem ${creditCountLabel(creditBalance.total)} ${creditBalance.total === 1 ? 'disponível' : 'disponíveis'} para liberar conjuntos compatíveis.`
        : 'Conclua livros na biblioteca para ganhar créditos e liberar novos conjuntos.';

  const renderBookCard = (book: (typeof completedBooks)[number], pending: boolean) => {
    const creditInfo = bookCreditStatus.get(book.id);
    const genreLabel = book.genres?.length ? formatGenreNames(book.genres) : 'Universal';
    const creditLine = pending
      ? creditInfo?.spentPackName
        ? `Crédito usado em ${creditInfo.spentPackName}`
        : 'Crédito Universal disponível'
      : creditInfo?.spentPackName
        ? `${genreLabel} · Usado em ${creditInfo.spentPackName}`
        : creditInfo?.isAvailable
          ? `${genreLabel} · Crédito disponível`
          : genreLabel;
    const highlightLine = Boolean(creditInfo?.isAvailable);

    return (
      <Pressable
        key={book.id}
        accessibilityRole="button"
        accessibilityLabel={`Revisar gêneros de ${book.title}`}
        onPress={() => openBookEditor(book.id)}
        style={({ pressed }) => [
          styles.bookCard,
          { backgroundColor: surface, borderColor: subtleBorder },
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
          {book.author ? (
            <Text numberOfLines={1} style={[styles.bookAuthor, { color: muted }]}>
              {book.author}
            </Text>
          ) : null}
          <Text
            numberOfLines={1}
            style={[
              styles.bookCreditLine,
              { color: highlightLine ? accent : muted },
              highlightLine && styles.bookCreditLineAccent,
            ]}
          >
            {creditLine}
          </Text>
        </View>

        {pending ? (
          <View style={[styles.definePill, { backgroundColor: pillActiveBg }]}>
            <Text style={[styles.definePillText, { color: accent }]}>Definir</Text>
          </View>
        ) : (
          <View style={[styles.editCircle, { backgroundColor: wash }]}>
            <Ionicons name="create-outline" size={16} color={muted} accessible={false} />
          </View>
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
        rightWidth={112}
        right={(
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${creditCountLabel(creditBalance.total)} de leitura. Ver detalhes.`}
            onPress={openCredits}
            style={({ pressed }) => [
              styles.creditPill,
              { backgroundColor: surface, borderColor: border },
              pressed && styles.pressed,
            ]}
          >
            <Ionicons name="ticket-outline" size={15} color={accent} accessible={false} />
            <Text style={[styles.creditCount, { color: ink }]}>
              {creditBalance.total > 99 ? '99+' : creditBalance.total}
            </Text>
            <Text style={[styles.creditUnit, { color: muted }]}>
              {creditBalance.total === 1 ? 'crédito' : 'créditos'}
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
          { paddingBottom: Math.max(insets.bottom, 20) + 32 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Animated.View
          key={tab}
          entering={FadeIn.duration(90).reduceMotion(ReduceMotion.System)}
          style={styles.tabStage}
        >
          {tab === 'stickers' ? (
            <>
              {/* Editorial Collection & Credits Summary Card */}
              <View style={[styles.summaryCard, { backgroundColor: surface, borderColor: subtleBorder }]}>
                <View style={styles.summaryTop}>
                  <View style={styles.summaryHeaderRow}>
                    <Text style={[styles.summaryHeadline, { color: ink }]}>
                      {progress.unlockedCount} de {progress.totalPacks} conjuntos
                    </Text>
                    <Text style={[styles.summarySubcount, { color: muted }]}>
                      {unlockedStickers} de {totalStickers} stickers
                    </Text>
                  </View>
                  <View style={[styles.progressTrack, { backgroundColor: wash }]}>
                    <View
                      style={[
                        styles.progressFill,
                        { backgroundColor: accent, width: `${collectionPercent}%` as `${number}%` },
                      ]}
                    />
                  </View>
                  {creditBalance.total > 0 && progress.unlockedCount < progress.totalPacks ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={openCredits}
                      style={({ pressed }) => [styles.summaryCreditLink, pressed && styles.pressed]}
                    >
                      <Text style={[styles.summaryCaption, styles.flexOne, { color: muted }]}>
                        {summaryCaption}
                      </Text>
                      <View style={styles.inlineLink}>
                        <Text style={[styles.inlineLinkText, { color: accent }]}>Ver saldo</Text>
                        <Ionicons name="chevron-forward" size={14} color={accent} accessible={false} />
                      </View>
                    </Pressable>
                  ) : (
                    <Text style={[styles.summaryCaption, { color: muted }]}>{summaryCaption}</Text>
                  )}
                </View>

                <View style={[styles.hairline, { backgroundColor: border }]} />

                {/* Expandable Genre Breakdown & Quick Filter */}
                <Pressable
                  accessibilityRole="button"
                  accessibilityState={{ expanded: genresExpanded }}
                  onPress={() => {
                    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                    setGenresExpanded((prev) => !prev);
                  }}
                  style={({ pressed }) => [styles.disclosureRow, pressed && styles.pressed]}
                >
                  <Text style={[styles.disclosureLabel, { color: ink }]}>Por gênero</Text>
                  <View style={styles.disclosureRight}>
                    {genreFilter ? (
                      <Text style={[styles.disclosureActive, { color: accent }]}>
                        {GENRES[genreFilter]}
                      </Text>
                    ) : null}
                    <Ionicons
                      name={genresExpanded ? 'chevron-up' : 'chevron-down'}
                      size={16}
                      color={muted}
                      accessible={false}
                    />
                  </View>
                </Pressable>

                {genresExpanded ? (
                  <View style={[styles.disclosureList, { borderTopColor: border }]}>
                    {genreStats.map((item, index) => {
                      const active = genreFilter === item.genre;
                      const pct = Math.round((item.unlocked / Math.max(1, item.total)) * 100);
                      return (
                        <Pressable
                          key={item.genre}
                          accessibilityRole="button"
                          accessibilityState={{ selected: active }}
                          onPress={() => {
                            if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                            setGenreFilter((prev) => (prev === item.genre ? null : item.genre));
                          }}
                          style={({ pressed }) => [
                            styles.miniGenreRow,
                            index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: border },
                            active && { backgroundColor: wash },
                            pressed && styles.pressed,
                          ]}
                        >
                          <View style={styles.miniGenreCopy}>
                            <Text style={[styles.miniGenreTitle, { color: active ? accent : ink }]}>
                              {GENRES[item.genre]}
                            </Text>
                            {item.booksRead > 0 ? (
                              <Text style={[styles.miniGenreReads, { color: muted }]}>
                                {item.booksRead} {item.booksRead === 1 ? 'leitura' : 'leituras'}
                              </Text>
                            ) : null}
                          </View>
                          <View style={styles.miniGenreRight}>
                            <Text style={[styles.miniGenreCount, { color: active ? accent : muted }]}>
                              {item.unlocked} de {item.total}
                            </Text>
                            <View style={[styles.miniTrack, { backgroundColor: active ? surface : wash }]}>
                              <View
                                style={[
                                  styles.progressFill,
                                  { backgroundColor: accent, width: `${pct}%` as `${number}%` },
                                ]}
                              />
                            </View>
                          </View>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}
              </View>

              {/* Soft Tonal Quick Filters */}
              <View style={styles.filterBar}>
                <View style={styles.filterGroup}>
                  {PACK_FILTERS.map((option) => {
                    const selected = packFilter === option.id;
                    return (
                      <Pressable
                        key={option.id}
                        accessibilityRole="radio"
                        accessibilityState={{ selected }}
                        onPress={() => {
                          if (selected) return;
                          if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                          setPackFilter(option.id);
                        }}
                        style={({ pressed }) => [
                          styles.filterPill,
                          {
                            backgroundColor: selected ? pillActiveBg : surface,
                            borderColor: selected ? 'transparent' : border,
                          },
                          pressed && styles.pressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.filterPillText,
                            { color: selected ? accent : muted },
                            selected && styles.filterPillTextActive,
                          ]}
                        >
                          {option.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                {genreFilter ? (
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={`Limpar filtro de ${GENRES[genreFilter]}`}
                    onPress={() => {
                      if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                      setGenreFilter(null);
                    }}
                    style={({ pressed }) => [styles.clearFilterBtn, pressed && styles.pressed]}
                  >
                    <Text style={[styles.clearFilterText, { color: accent }]}>
                      {GENRES[genreFilter]}
                    </Text>
                    <Ionicons name="close-circle" size={15} color={accent} accessible={false} />
                  </Pressable>
                ) : null}
              </View>

              {/* Quiet Library Shortcut when viewing locked packs with zero credits */}
              {packFilter === 'locked' && creditBalance.total === 0 && filteredPacks.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={openLibrary}
                  style={({ pressed }) => [
                    styles.actionRowCard,
                    { backgroundColor: surface, borderColor: subtleBorder },
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={[styles.actionIconCircle, { backgroundColor: pillActiveBg }]}>
                    <Ionicons name="library-outline" size={18} color={accent} accessible={false} />
                  </View>
                  <View style={styles.actionRowCopy}>
                    <Text style={[styles.actionRowTitle, { color: ink }]}>Ir para a biblioteca</Text>
                    <Text style={[styles.actionRowSub, { color: muted }]}>
                      Conclua uma leitura para ganhar um novo crédito
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={muted} accessible={false} />
                </Pressable>
              ) : null}

              {/* Pack List */}
              {filteredPacks.length === 0 ? (
                <View style={[styles.emptyCard, { backgroundColor: surface, borderColor: subtleBorder }]}>
                  <Text style={[styles.emptyTitle, { color: ink }]}>
                    {packFilter === 'locked'
                      ? 'Nenhum conjunto bloqueado'
                      : packFilter === 'unlocked'
                        ? 'Nenhum conjunto liberado aqui'
                        : 'Nenhum conjunto encontrado'}
                  </Text>
                  <Text style={[styles.emptyBody, { color: muted }]}>
                    {genreFilter
                      ? `Não há conjuntos nessa seleção para ${GENRES[genreFilter]}.`
                      : packFilter === 'locked'
                        ? 'Você já conquistou todos os conjuntos disponíveis.'
                        : 'Conclua leituras para ganhar créditos e liberar novos conjuntos.'}
                  </Text>
                  {genreFilter || packFilter !== 'all' ? (
                    <Pressable
                      accessibilityRole="button"
                      onPress={() => {
                        if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                        setPackFilter('all');
                        setGenreFilter(null);
                      }}
                      style={({ pressed }) => [styles.emptyAction, pressed && styles.pressed]}
                    >
                      <Text style={[styles.emptyActionText, { color: accent }]}>Ver todos os conjuntos</Text>
                    </Pressable>
                  ) : null}
                </View>
              ) : (
                <View style={styles.packList}>
                  {filteredPacks.map((pack) => {
                    const isStarter = pack.id === STARTER_STICKER_PACK_ID;
                    const isUnlocked = unlockedPackIds.has(pack.id);
                    const cost = getPackCost(pack);
                    const plan = packPlans.get(pack.id);
                    const canRedeem = Boolean(plan?.complete);
                    const missing = plan?.missingCredits ?? cost;
                    const a11yStatus = isUnlocked
                      ? (isStarter ? 'Conjunto inicial, pronto para usar.' : 'Liberado, pronto para usar.')
                      : canRedeem
                        ? `Pronto para liberar por ${creditCountLabel(cost)}.`
                        : missingCreditsLabel(missing, pack.genres);

                    return (
                      <Pressable
                        key={pack.id}
                        accessibilityRole="button"
                        accessibilityLabel={`${pack.name}, ${pack.stickers.length} stickers. ${a11yStatus}`}
                        onPress={() => {
                          if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                          setRedeemError('');
                          setSelectedPackId(pack.id);
                        }}
                        style={({ pressed }) => [
                          styles.packCard,
                          { backgroundColor: surface, borderColor: subtleBorder },
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.packHeader}>
                          <View style={styles.packTitleCol}>
                            <Text style={[styles.packName, { color: ink }]}>{pack.name}</Text>
                            <Text style={[styles.packMeta, { color: muted }]}>
                              {formatGenreNames(pack.genres)} · {pack.stickers.length} stickers · {isStarter ? 'Inicial' : creditCountLabel(cost)}
                            </Text>
                          </View>

                          {isUnlocked ? (
                            <Ionicons name="checkmark-circle" size={20} color={accent} accessible={false} />
                          ) : canRedeem ? (
                            <View style={styles.redeemCue}>
                              <Text style={[styles.redeemCueText, { color: accent }]}>Liberar</Text>
                              <Ionicons name="chevron-forward" size={15} color={accent} accessible={false} />
                            </View>
                          ) : (
                            <Ionicons name="lock-closed-outline" size={18} color={muted} accessible={false} />
                          )}
                        </View>

                        <View
                          style={[
                            styles.packArt,
                            { backgroundColor: wash },
                            !isUnlocked && !canRedeem && styles.packArtLocked,
                          ]}
                        >
                          <StickerRow
                            ids={pack.stickers.map((sticker) => sticker.id)}
                            size={46}
                            gap={8}
                            scrapbook
                          />
                        </View>

                        {!isUnlocked ? (
                          <Text
                            style={[
                              styles.packFootnote,
                              { color: canRedeem ? accent : muted },
                              canRedeem && styles.packFootnoteReady,
                            ]}
                          >
                            {canRedeem
                              ? `Disponível para liberar com ${creditCountLabel(cost)} do seu saldo.`
                              : missingCreditsLabel(missing, pack.genres)}
                          </Text>
                        ) : null}
                      </Pressable>
                    );
                  })}
                </View>
              )}
            </>
          ) : null}

          {tab === 'books' ? (
            <>
              {/* Nookly Journey-style Hero Card for Completed Books */}
              <View style={[styles.nooklyCard, { backgroundColor: surface, borderColor: subtleBorder }]}>
                <View style={styles.nooklyCardHeader}>
                  <Text style={[styles.nooklySectionTitle, { color: ink }]}>Suas leituras</Text>
                  <Text style={[styles.nooklySectionDesc, { color: muted }]}>
                    Cada livro concluído gera 1 crédito. Confirmar o gênero direciona o crédito; sem gênero, ele vale como Universal.
                  </Text>
                </View>

                {completedBooks.length > 0 ? (
                  <>
                    <View
                      style={[
                        styles.heroTintBanner,
                        { backgroundColor: unclassifiedBooks.length > 0 ? pillActiveBg : wash },
                      ]}
                    >
                      <View style={[styles.heroIconCircle, { backgroundColor: surface }]}>
                        <Ionicons
                          name={unclassifiedBooks.length > 0 ? 'book-outline' : 'checkmark-done-outline'}
                          size={21}
                          color={accent}
                          accessible={false}
                        />
                      </View>
                      <View style={styles.heroTintCopy}>
                        <Text style={[styles.heroTintLabel, { color: muted }]}>
                          {unclassifiedBooks.length > 0 ? 'Aguardando gênero' : 'Tudo classificado'}
                        </Text>
                        <Text style={[styles.heroTintValue, { color: ink }]}>
                          {unclassifiedBooks.length > 0
                            ? `${unclassifiedBooks.length} ${unclassifiedBooks.length === 1 ? 'livro' : 'livros'}`
                            : `${completedBooks.length} ${completedBooks.length === 1 ? 'leitura' : 'leituras'}`}
                        </Text>
                      </View>
                    </View>

                    <View style={[styles.metricsRow, fontScale > 1.3 && styles.metricsStack]}>
                      <View style={[styles.metricTile, { backgroundColor: wash }]}>
                        <View style={styles.metricHeading}>
                          <Ionicons name="checkmark-circle-outline" size={17} color={accent} accessible={false} />
                          <Text style={[styles.metricValue, { color: ink }]}>
                            {classifiedBooks.length}
                          </Text>
                        </View>
                        <Text style={[styles.metricLabel, { color: muted }]}>
                          {classifiedBooks.length === 1 ? 'classificado' : 'classificados'}
                        </Text>
                      </View>

                      <Pressable
                        accessibilityRole="button"
                        onPress={openCredits}
                        style={({ pressed }) => [
                          styles.metricTile,
                          { backgroundColor: wash },
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.metricHeadingBetween}>
                          <View style={styles.metricHeading}>
                            <Ionicons name="ticket-outline" size={17} color={accent} accessible={false} />
                            <Text style={[styles.metricValue, { color: ink }]}>
                              {creditBalance.total}
                            </Text>
                          </View>
                          <Ionicons name="chevron-forward" size={14} color={muted} accessible={false} />
                        </View>
                        <Text style={[styles.metricLabel, { color: muted }]}>
                          {creditBalance.total === 1 ? 'crédito no saldo' : 'créditos no saldo'}
                        </Text>
                      </Pressable>
                    </View>
                  </>
                ) : (
                  <View style={styles.emptyBooksInline}>
                    <Text style={[styles.emptyBody, { color: muted }]}>
                      Ao finalizar um livro na biblioteca, ele aparece aqui com sua capa para você confirmar os gêneros.
                    </Text>
                    <PrimaryButton label="Ir para a biblioteca" isNight={night} onPress={openLibrary} />
                  </View>
                )}
              </View>

              {unclassifiedBooks.length > 0 ? (
                <View style={styles.sectionBlock}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={[styles.sectionHeading, { color: ink }]}>Aguardando gênero</Text>
                    <View style={[styles.countPill, { backgroundColor: pillActiveBg }]}>
                      <Text style={[styles.countPillText, { color: accent }]}>
                        {unclassifiedBooks.length}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.bookList}>
                    {unclassifiedBooks.map((book) => renderBookCard(book, true))}
                  </View>
                </View>
              ) : null}

              {classifiedBooks.length > 0 ? (
                <View style={styles.sectionBlock}>
                  <View style={styles.sectionHeaderRow}>
                    <Text style={[styles.sectionHeading, { color: ink }]}>Leituras classificadas</Text>
                    <View style={[styles.countPill, { backgroundColor: wash }]}>
                      <Text style={[styles.countPillText, { color: muted }]}>
                        {classifiedBooks.length}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.bookList}>
                    {classifiedBooks.map((book) => renderBookCard(book, false))}
                  </View>
                </View>
              ) : null}
            </>
          ) : null}

          {tab === 'progress' ? (
            <>
              {/* Nookly Journey-style Collection Hero Card */}
              <View style={[styles.nooklyCard, { backgroundColor: surface, borderColor: subtleBorder }]}>
                <View style={styles.nooklyCardHeader}>
                  <Text style={[styles.nooklySectionTitle, { color: ink }]}>Sua coleção</Text>
                  <Text style={[styles.nooklySectionDesc, { color: muted }]}>
                    Acompanhe seus conjuntos liberados e o ritmo de cada gênero.
                  </Text>
                </View>

                <View style={[styles.collectionHeroBanner, { backgroundColor: pillActiveBg }]}>
                  <View style={styles.collectionHeroTop}>
                    <View style={[styles.heroIconCircle, { backgroundColor: surface }]}>
                      <Ionicons name="sparkles" size={20} color={accent} accessible={false} />
                    </View>
                    <View style={styles.heroTintCopy}>
                      <Text style={[styles.heroTintLabel, { color: muted }]}>Conjuntos liberados</Text>
                      <Text style={[styles.heroTintValue, { color: ink }]}>
                        {progress.unlockedCount} de {progress.totalPacks}
                      </Text>
                    </View>
                    <Text style={[styles.collectionHeroPercent, { color: accent }]}>
                      {collectionPercent}%
                    </Text>
                  </View>
                  <View style={[styles.heroProgressTrack, { backgroundColor: surface }]}>
                    <View
                      style={[
                        styles.progressFill,
                        { backgroundColor: accent, width: `${collectionPercent}%` as `${number}%` },
                      ]}
                    />
                  </View>
                </View>

                <View style={[styles.metricsRow, fontScale > 1.3 && styles.metricsStack]}>
                  <View style={[styles.metricTile, { backgroundColor: wash }]}>
                    <View style={styles.metricHeading}>
                      <Ionicons name="sparkles-outline" size={16} color={accent} accessible={false} />
                      <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.metricValue, { color: ink }]}>
                        {unlockedStickers}
                      </Text>
                    </View>
                    <Text style={[styles.metricLabel, { color: muted }]}>
                      de {totalStickers} stickers
                    </Text>
                  </View>

                  <View style={[styles.metricTile, { backgroundColor: wash }]}>
                    <View style={styles.metricHeading}>
                      <Ionicons name="checkmark-done-outline" size={16} color={accent} accessible={false} />
                      <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.metricValue, { color: ink }]}>
                        {completedBooks.length}
                      </Text>
                    </View>
                    <Text style={[styles.metricLabel, { color: muted }]}>
                      {completedBooks.length === 1 ? 'livro lido' : 'livros lidos'}
                    </Text>
                  </View>

                  <Pressable
                    accessibilityRole="button"
                    onPress={openCredits}
                    style={({ pressed }) => [
                      styles.metricTile,
                      { backgroundColor: wash },
                      pressed && styles.pressed,
                    ]}
                  >
                    <View style={styles.metricHeadingBetween}>
                      <View style={styles.metricHeading}>
                        <Ionicons name="ticket-outline" size={16} color={accent} accessible={false} />
                        <Text adjustsFontSizeToFit numberOfLines={1} style={[styles.metricValue, { color: ink }]}>
                          {creditBalance.total}
                        </Text>
                      </View>
                      <Ionicons name="chevron-forward" size={13} color={muted} accessible={false} />
                    </View>
                    <Text style={[styles.metricLabel, { color: muted }]}>
                      {creditBalance.total === 1 ? 'crédito' : 'créditos'}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {/* Contextual Highlight: Pending Books OR Favorite Genre */}
              {unclassifiedBooks.length > 0 ? (
                <Pressable
                  accessibilityRole="button"
                  onPress={() => {
                    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                    setTab('books');
                  }}
                  style={({ pressed }) => [
                    styles.actionRowCard,
                    { backgroundColor: surface, borderColor: subtleBorder },
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={[styles.actionIconCircle, { backgroundColor: pillActiveBg }]}>
                    <Ionicons name="book-outline" size={18} color={accent} accessible={false} />
                  </View>
                  <View style={styles.actionRowCopy}>
                    <Text style={[styles.actionRowTitle, { color: ink }]}>
                      {unclassifiedBooks.length}{' '}
                      {unclassifiedBooks.length === 1
                        ? 'livro aguardando gênero'
                        : 'livros aguardando gênero'}
                    </Text>
                    <Text style={[styles.actionRowSub, { color: muted }]}>
                      Classifique para direcionar seus créditos por gênero
                    </Text>
                  </View>
                  <Ionicons name="chevron-forward" size={16} color={muted} accessible={false} />
                </Pressable>
              ) : topGenre ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={`Gênero em destaque: ${GENRES[topGenre.genre]}. Ver conjuntos.`}
                  onPress={() => openGenreInStickers(topGenre.genre)}
                  style={({ pressed }) => [
                    styles.featuredGenreCard,
                    { backgroundColor: surface, borderColor: subtleBorder },
                    pressed && styles.pressed,
                  ]}
                >
                  <View style={styles.featuredGenreCopy}>
                    <Text style={[styles.featuredEyebrow, { color: accent }]}>
                      Gênero em destaque
                    </Text>
                    <Text style={[styles.featuredGenreName, { color: ink }]}>
                      {GENRES[topGenre.genre]}
                    </Text>
                    <Text style={[styles.featuredGenreMeta, { color: muted }]}>
                      {topGenre.booksRead} {topGenre.booksRead === 1 ? 'leitura' : 'leituras'} · {topGenre.unlocked} de {topGenre.total}{' '}
                      {topGenre.total === 1 ? 'conjunto' : 'conjuntos'}
                    </Text>
                  </View>
                  {topGenre.previewStickerIds.length > 0 ? (
                    <View style={[styles.featuredStickerWell, { backgroundColor: pillActiveBg }]}>
                      <StickerRow
                        ids={topGenre.previewStickerIds}
                        size={38}
                        gap={4}
                        scrapbook
                      />
                    </View>
                  ) : null}
                </Pressable>
              ) : null}

              {/* Interactive Visual Genre Cards */}
              <View style={styles.sectionBlock}>
                <View style={styles.genreSectionHeading}>
                  <Text style={[styles.sectionHeading, { color: ink }]}>Por gênero</Text>
                  <Text style={[styles.genreSectionSubtitle, { color: muted }]}>
                    Toque em um gênero para ver os conjuntos disponíveis.
                  </Text>
                </View>

                <View style={styles.genreCardList}>
                  {sortedGenreStats.map((item) => {
                    const percentage = Math.round((item.unlocked / Math.max(1, item.total)) * 100);
                    const completedAll = item.unlocked >= item.total && item.total > 0;
                    const highlightNote = item.readyPackCount > 0
                      ? item.readyPackCount === 1
                        ? '1 conjunto pronto para liberar'
                        : `${item.readyPackCount} conjuntos prontos para liberar`
                      : item.compatibleCredits > 0 && !completedAll
                        ? `${creditCountLabel(item.compatibleCredits)} deste gênero no saldo`
                        : null;

                    return (
                      <Pressable
                        key={item.genre}
                        accessibilityRole="button"
                        accessibilityLabel={`${GENRES[item.genre]}, ${item.unlocked} de ${item.total} conjuntos. Ver conjuntos.`}
                        onPress={() => openGenreInStickers(item.genre)}
                        style={({ pressed }) => [
                          styles.genreCard,
                          { backgroundColor: surface, borderColor: subtleBorder },
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.genreCardTop}>
                          <View
                            style={[
                              styles.genreStickerWell,
                              { backgroundColor: item.unlocked > 0 || item.readyPackCount > 0 ? pillActiveBg : wash },
                            ]}
                          >
                            {item.featuredStickerId && STICKER_ASSETS[item.featuredStickerId] ? (
                              <Image
                                source={STICKER_ASSETS[item.featuredStickerId]}
                                style={[
                                  styles.genreStickerImg,
                                  item.unlocked === 0 && item.readyPackCount === 0 && styles.genreStickerMuted,
                                ]}
                                contentFit="contain"
                              />
                            ) : (
                              <Ionicons name="sparkles-outline" size={20} color={muted} accessible={false} />
                            )}
                          </View>

                          <View style={styles.genreCardCopy}>
                            <View style={styles.genreNameRow}>
                              <Text style={[styles.genreCardTitle, { color: ink }]}>
                                {GENRES[item.genre]}
                              </Text>
                              {completedAll ? (
                                <Ionicons name="checkmark-circle" size={16} color={accent} accessible={false} />
                              ) : null}
                            </View>
                            <Text style={[styles.bookMeta, { color: muted }]}>
                              {item.booksRead} {item.booksRead === 1 ? 'leitura' : 'leituras'} · {item.unlocked} de {item.total}{' '}
                              {item.total === 1 ? 'conjunto' : 'conjuntos'}
                            </Text>
                            {highlightNote ? (
                              <Text style={[styles.genreHighlightNote, { color: accent }]}>
                                {highlightNote}
                              </Text>
                            ) : null}
                          </View>

                          <Ionicons name="chevron-forward" size={16} color={muted} accessible={false} />
                        </View>

                        <View style={[styles.progressTrack, { backgroundColor: wash }]}>
                          <View
                            style={[
                              styles.progressFill,
                              { backgroundColor: accent, width: `${percentage}%` as `${number}%` },
                            ]}
                          />
                        </View>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </>
          ) : null}
        </Animated.View>
      </ScrollView>

      {/* Pack Details & Redemption Sheet */}
      <LibrarySheet
        visible={Boolean(selectedPack)}
        title={selectedPack?.name ?? 'Conjunto'}
        description={selectedPack
          ? `${formatGenreNames(selectedPack.genres)} · ${selectedPack.stickers.length} stickers · ${selectedIsStarter ? 'Inicial' : creditCountLabel(selectedCost)}`
          : undefined}
        onClose={closePackSheet}
        onDismiss={() => {
          const unlocked = pendingCelebrationRef.current;
          if (unlocked) {
            pendingCelebrationRef.current = undefined;
            setCelebratingPack(unlocked);
          }
        }}
        height={Math.min(Math.round(height * 0.84), 700)}
        backgroundColor={surface}
        textColor={ink}
        mutedColor={muted}
        footer={selectedPack ? (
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
        ) : null}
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
              {editingCreditInfo?.spentPackName
                ? `O crédito desta obra já foi usado em ${editingCreditInfo.spentPackName}.`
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
                  <Text numberOfLines={1} style={[styles.bookAuthor, { color: muted }]}>
                    {editingBook.author}
                  </Text>
                ) : null}
                {!editingCreditInfo?.spentPackName ? (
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
  flexOne: { flex: 1 },
  content: {
    width: '100%',
    maxWidth: 680,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 16,
  },
  tabStage: { gap: 16 },
  creditPill: {
    height: 36,
    paddingHorizontal: 11,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  creditCount: {
    fontSize: 13.5,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  creditUnit: {
    fontSize: 12,
    fontWeight: '500',
  },
  summaryCard: {
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: 1,
    overflow: 'hidden',
  },
  summaryTop: {
    padding: 16,
    gap: 10,
  },
  summaryHeaderRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    gap: 10,
  },
  summaryHeadline: {
    fontFamily: typography.editorial,
    fontSize: 21,
    lineHeight: 27,
  },
  summarySubcount: {
    fontSize: 13,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  summaryCaption: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  summaryCreditLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  inlineLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
  },
  inlineLinkText: {
    fontSize: 13,
    fontWeight: '600',
  },
  hairline: {
    height: StyleSheet.hairlineWidth,
  },
  disclosureRow: {
    minHeight: 46,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  disclosureLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  disclosureRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  disclosureActive: {
    fontSize: 13,
    fontWeight: '600',
  },
  disclosureList: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  miniGenreRow: {
    minHeight: 44,
    paddingHorizontal: 16,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  miniGenreCopy: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  miniGenreTitle: {
    fontSize: 14,
    fontWeight: '500',
  },
  miniGenreReads: {
    fontSize: 12,
  },
  miniGenreRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  miniGenreCount: {
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
  },
  miniTrack: {
    width: 44,
    height: 4,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  filterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    flexWrap: 'wrap',
  },
  filterGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  filterPill: {
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterPillText: {
    fontSize: 13.5,
    fontWeight: '500',
  },
  filterPillTextActive: {
    fontWeight: '600',
  },
  clearFilterBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 6,
    paddingHorizontal: 4,
  },
  clearFilterText: {
    fontSize: 13,
    fontWeight: '600',
  },
  actionRowCard: {
    minHeight: 68,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  actionIconCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionRowCopy: {
    flex: 1,
    gap: 2,
  },
  actionRowTitle: {
    fontSize: 14.5,
    fontWeight: '600',
  },
  actionRowSub: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  emptyCard: {
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 20,
    gap: 8,
  },
  emptyTitle: {
    fontFamily: typography.editorial,
    fontSize: 19,
    lineHeight: 25,
  },
  emptyBody: {
    fontSize: 14,
    lineHeight: 20,
  },
  emptyAction: {
    alignSelf: 'flex-start',
    paddingTop: 4,
  },
  emptyActionText: {
    fontSize: 14,
    fontWeight: '600',
  },
  packList: { gap: 14 },
  packCard: {
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 16,
    gap: 12,
  },
  packHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  packTitleCol: {
    flex: 1,
    gap: 3,
  },
  packName: {
    fontFamily: typography.editorial,
    fontSize: 21,
    lineHeight: 27,
  },
  packMeta: {
    fontSize: 13,
    lineHeight: 18,
  },
  redeemCue: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingTop: 4,
  },
  redeemCueText: {
    fontSize: 13.5,
    fontWeight: '600',
  },
  packArt: {
    minHeight: 82,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    paddingVertical: 14,
    paddingHorizontal: 10,
    justifyContent: 'center',
    alignItems: 'center',
  },
  packArtLocked: {
    opacity: 0.78,
  },
  packFootnote: {
    fontSize: 13,
    lineHeight: 18,
  },
  packFootnoteReady: {
    fontWeight: '600',
  },
  /* Nookly Profile-aligned Journey Cards (Seus livros & Conquistas) */
  nooklyCard: {
    borderRadius: 26,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 18,
    gap: 14,
  },
  nooklyCardHeader: {
    gap: 3,
  },
  nooklySectionTitle: {
    fontFamily: typography.editorial,
    fontSize: 22,
    lineHeight: 30,
  },
  nooklySectionDesc: {
    fontSize: 14,
    lineHeight: 20,
  },
  heroTintBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
  },
  heroIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTintCopy: {
    flex: 1,
    gap: 1,
  },
  heroTintLabel: {
    fontSize: 13,
    fontWeight: '600',
  },
  heroTintValue: {
    fontFamily: typography.editorial,
    fontSize: 28,
    lineHeight: 34,
    fontVariant: ['tabular-nums'],
  },
  collectionHeroBanner: {
    padding: 15,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    gap: 12,
  },
  collectionHeroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  collectionHeroPercent: {
    fontFamily: typography.editorial,
    fontSize: 22,
    lineHeight: 28,
    fontVariant: ['tabular-nums'],
  },
  heroProgressTrack: {
    height: 5,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  metricsStack: {
    flexDirection: 'column',
  },
  metricTile: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 0,
    padding: 12,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    gap: 6,
  },
  metricHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  metricHeadingBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 4,
  },
  metricValue: {
    fontFamily: typography.editorial,
    fontSize: 24,
    lineHeight: 30,
    fontVariant: ['tabular-nums'],
  },
  metricLabel: {
    fontSize: 12,
    lineHeight: 16,
  },
  emptyBooksInline: {
    gap: 14,
  },
  sectionBlock: {
    gap: 10,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  sectionHeading: {
    fontFamily: typography.editorial,
    fontSize: 21,
    lineHeight: 27,
  },
  countPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  countPillText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  bookList: {
    gap: 10,
  },
  bookCard: {
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  bookCover: {
    width: 44,
    height: 66,
    borderRadius: 6,
    borderCurve: 'continuous',
  },
  bookCopy: {
    flex: 1,
    gap: 2,
  },
  bookTitle: {
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
  },
  bookAuthor: {
    fontSize: 13,
    lineHeight: 17,
  },
  bookCreditLine: {
    fontSize: 12.5,
    lineHeight: 17,
    marginTop: 2,
  },
  bookCreditLineAccent: {
    fontWeight: '600',
  },
  definePill: {
    minHeight: 34,
    paddingHorizontal: 13,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  definePillText: {
    fontSize: 13,
    fontWeight: '600',
  },
  editCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bookMeta: {
    fontSize: 13,
    lineHeight: 18,
  },
  /* Featured Genre & Interactive Genre Cards */
  featuredGenreCard: {
    borderRadius: 24,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  featuredGenreCopy: {
    flex: 1,
    gap: 3,
  },
  featuredEyebrow: {
    fontSize: 12,
    fontWeight: '600',
  },
  featuredGenreName: {
    fontFamily: typography.editorial,
    fontSize: 22,
    lineHeight: 28,
  },
  featuredGenreMeta: {
    fontSize: 13,
    lineHeight: 18,
  },
  featuredStickerWell: {
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  genreSectionHeading: {
    gap: 2,
    paddingHorizontal: 4,
  },
  genreSectionSubtitle: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  genreCardList: {
    gap: 10,
  },
  genreCard: {
    borderRadius: 22,
    borderCurve: 'continuous',
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  genreCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  genreStickerWell: {
    width: 52,
    height: 52,
    borderRadius: 15,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  genreStickerImg: {
    width: 38,
    height: 38,
  },
  genreStickerMuted: {
    opacity: 0.65,
  },
  genreCardCopy: {
    flex: 1,
    gap: 2,
  },
  genreNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  genreCardTitle: {
    fontFamily: typography.editorial,
    fontSize: 19,
    lineHeight: 24,
  },
  genreHighlightNote: {
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17,
    marginTop: 1,
  },
  progressTrack: {
    height: 4,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: radii.full,
  },
  /* Sheets */
  sheetContent: { gap: 18, paddingBottom: 12 },
  redemptionBlock: { gap: 12 },
  sheetInsetBox: {
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  sheetKvRow: {
    minHeight: 42,
    paddingHorizontal: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  sheetKvDivider: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  sheetKvKey: { fontSize: 13.5 },
  sheetKvVal: {
    fontSize: 13.5,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  creditsSelectionBlock: { gap: 8 },
  sheetSectionLabel: {
    fontSize: 12.5,
    fontWeight: '600',
    paddingHorizontal: 2,
  },
  creditSourceRow: {
    minHeight: 42,
    paddingHorizontal: 14,
    paddingVertical: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  creditSourceBook: {
    flex: 1,
    fontSize: 13.5,
    fontWeight: '500',
  },
  creditSourceType: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  substitutionNote: {
    fontSize: 12.5,
    lineHeight: 18,
    paddingHorizontal: 2,
  },
  missingNote: {
    fontSize: 13.5,
    lineHeight: 19,
    paddingHorizontal: 2,
  },
  stickerGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  stickerTile: {
    width: '48%',
    flexGrow: 1,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 14,
    paddingHorizontal: 10,
    alignItems: 'center',
    gap: 8,
  },
  stickerTileImage: {
    width: 74,
    height: 74,
  },
  stickerTileLabel: {
    fontSize: 13,
    lineHeight: 17,
    textAlign: 'center',
    fontWeight: '500',
  },
  sheetFooter: {
    gap: 8,
    paddingTop: 10,
  },
  redeemError: {
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'center',
  },
  unlockedFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    paddingVertical: 6,
  },
  unlockedText: {
    fontSize: 14.5,
    fontWeight: '600',
    lineHeight: 20,
  },
  secondarySheetLink: {
    alignSelf: 'center',
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  secondarySheetLinkText: {
    fontSize: 14,
    fontWeight: '600',
  },
  sheetHint: {
    fontSize: 12.5,
    lineHeight: 18,
    textAlign: 'center',
  },
  genreSheetBody: {
    gap: 14,
    paddingTop: 6,
    paddingBottom: 8,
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
    width: 40,
    height: 58,
    borderRadius: 5,
    borderCurve: 'continuous',
  },
  sheetBookCreditPreview: {
    fontSize: 12.5,
    fontWeight: '600',
    lineHeight: 17,
    marginTop: 2,
  },
  genreOptions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  genreOption: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  genreOptionText: { fontSize: 14 },
  genreOptionTextSelected: { fontWeight: '600' },
  pressed: { opacity: 0.72 },
});
