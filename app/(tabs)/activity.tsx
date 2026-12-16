import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import { ActivityBookCard, CommunityFeed, CommunityTools, sessionSummary, type FeedCache } from '@/src/components/community';
import { social, type Post, useCommunity, withdrawSession } from '@/src/services/community';
import { cardStyle, type CardStyle, feedTimestamp, type PublicBook } from '@/src/utils/community';
import { useBetaUnlockAll } from '@/src/config/features';
import { useCollectionPurchases } from '@/src/services/collection-access';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { showAlert } from '@/src/components/app-dialog';
import { ProfileAvatar, profileBadges } from '@/src/components/profile-avatar';
import { useAuth } from '@/src/providers/auth-provider';
import { MenuView, type MenuAction } from '@expo/ui/community/menu';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ReadingEmptyState } from '@/src/components/reading-empty-state';
import { useLibraryStore, type Profile } from '@/src/store/library-store';
import { typography } from '@/src/theme';
import type { Book, BookCompletion, ReadingSession } from '@/src/types/book';

type HistoryFilter = 'all' | 'session' | 'completion';

const shortDateSameYear = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short' });
const shortDateWithYear = new Intl.DateTimeFormat('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
const tabTransition = FadeIn.duration(90).reduceMotion(ReduceMotion.System);

const MENU_ICONS = {
  'square.and.arrow.up': 'share-outline',
  pencil: 'create-outline',
  trash: 'trash-outline',
  'square.stack': 'layers-outline',
  clock: 'time-outline',
  'checkmark.circle': 'checkmark-circle-outline',
} as const;
type MenuSymbol = keyof typeof MENU_ICONS;
let androidMenuIcons: Promise<Partial<Record<MenuSymbol, MenuAction['image']>>> | undefined;
function loadAndroidMenuIcons() {
  return (androidMenuIcons ??= Promise.all(
    Object.entries(MENU_ICONS).map(async ([symbol, iconName]) => [
      symbol,
      await Ionicons.getImageSource(iconName, 24, 'black'),
    ]),
  ).then(Object.fromEntries));
}

function useAndroidMenuIcons() {
  const [icons, setIcons] = useState<Partial<Record<MenuSymbol, MenuAction['image']>>>({});
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    void loadAndroidMenuIcons()
      .then(setIcons)
      .catch(() => {
        androidMenuIcons = undefined;
      });
  }, []);
  return (symbol: MenuSymbol): MenuAction['image'] =>
    Platform.OS === 'android' ? icons[symbol] : symbol;
}

function formatCompactDate(dateKey: string, currentYear: number, timestamp: string) {
  const recorded = new Date(timestamp);
  if (timestamp.includes('T') && recorded.toDateString() === new Date(dateKey + 'T12:00:00').toDateString()) {
    const label = feedTimestamp(timestamp);
    if (label) return label;
  }
  const date = new Date(`${dateKey}T12:00:00`);
  const raw = date.getFullYear() === currentYear
    ? shortDateSameYear.format(date)
    : shortDateWithYear.format(date);
  return raw.replace(/\s+de\s+/g, ' ').replace(/\./g, '');
}

const FILTER_OPTIONS: {
  id: HistoryFilter;
  label: string;
  symbol: MenuSymbol;
  ionicon: keyof typeof Ionicons.glyphMap;
}[] = [
  { id: 'all', label: 'Tudo', symbol: 'square.stack', ionicon: 'layers-outline' },
  { id: 'session', label: 'Sessões', symbol: 'clock', ionicon: 'time-outline' },
  { id: 'completion', label: 'Conclusões', symbol: 'checkmark.circle', ionicon: 'checkmark-circle-outline' },
];

export default function ActivityScreen() {
  const account = useCommunity(state => state.account);
  return <ActivityContent key={account} />;
}

function ActivityContent() {
  const { colors, darkTheme, isNight } = useAppTheme();
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const [section, setSection] = useState<'general' | 'following' | 'mine'>('mine');
  const chosen = useCommunity(state => state.profile?.chosen);
  const { username } = useAuth();
  const beta = useBetaUnlockAll();
  const subscribed = useCollectionPurchases(state => state.plus);
  const scope = useCommunity(state => state.account + ':' + state.profile?.period);
  const [general, setGeneral] = useState<FeedCache>();
  const [following, setFollowing] = useState<FeedCache>();
  const cache = section === 'following' ? following : general;
  const scroll = useRef<ScrollView>(null);
  const news = cache?.scope === scope && cache.news;
  const feed = useRef<() => Promise<void>>(null);
  const [refreshing, setRefreshing] = useState(false);
  const refresh = async () => {
    setRefreshing(true);
    try { await feed.current?.(); } finally { setRefreshing(false); }
  };
  const [filter, setFilter] = useState<HistoryFilter>('all');
  const profile = useLibraryStore(state => state.profile);
  const sessions = useLibraryStore(state => state.readingSessions);
  const removeReadingSession = useLibraryStore(state => state.removeReadingSession);
  const books = useLibraryStore(state => state.books);

  const account = useCommunity(state => state.account);
  useEffect(() => {
    if (!account || !chosen) return;
    let active = true;
    // Older sessions kept their palette only in the published post.
    const restoreStyles = async () => {
      const missing = new Map(useLibraryStore.getState().readingSessions
        .filter(session => !session.cardStyle).map(session => [session.id, session.bookId]));
      let last: Post | undefined;
      while (active && missing.size) {
        const rows: Post[] = await social<Post[]>('feed', {
          target: account, before: last?.created, cursor: last?.id,
        }, account);
        if (!active || !rows?.length) return;
        for (const { body } of rows) {
          if (!body.sessionId || !body.book || missing.get(body.sessionId) !== body.book.id) continue;
          missing.delete(body.sessionId);
          const style = cardStyle(body);
          const store = useLibraryStore.getState();
          const session = store.readingSessions.find(item => item.id === body.sessionId);
          if (style && session && !session.cardStyle) store.setCardStyle('session', session.bookId, session.id, style);
        }
        if (rows.length < 20 || last?.id === rows.at(-1)?.id) return;
        last = rows.at(-1);
      }
    };
    void restoreStyles().catch(() => {});
    return () => { active = false; };
  }, [account, chosen]);
  const currentYear = new Date().getFullYear();
  const booksById = useMemo(() => new Map(books.map(book => [book.id, book])), [books]);
  const activities = useMemo(() => [
    ...sessions.map(session => ({ kind: 'session' as const, date: session.readingDate, timestamp: session.createdAt, session })),
    ...books.flatMap(book => (book.completions ?? []).map(completion => ({
      kind: 'completion' as const, date: completion.date, timestamp: completion.createdAt ?? '', book, completion,
    }))),
  ].sort((a, b) => b.date.localeCompare(a.date) || b.timestamp.localeCompare(a.timestamp)), [sessions, books]);

  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const visible = filter === 'all' ? activities : activities.filter(item => item.kind === filter);

  const handleDeleteSession = (session: ReadingSession) => {
    showAlert('Excluir sessão?', `“${session.name}” será removida da sua atividade.`, [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Excluir', style: 'destructive', onPress: () => { removeReadingSession(session.id); void withdrawSession(session.id); } },
    ]);
  };

  return (
    <View style={[styles.screen, isNight && styles.darkScreen]}>
      <ScrollView
        ref={scroll}
        refreshControl={chosen && section !== 'mine' ? (
          <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={accent} colors={[accent]} />
        ) : undefined}
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 12) + 96 }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.header}>
          <Text accessibilityRole="header" style={[styles.title, isNight && styles.darkTitle]}>Atividade</Text>
          <View style={styles.headerRight}>
            {section === 'mine' && activities.length > 0 ? (
              <HistoryFilterMenu
                value={filter}
                isNight={isNight}
                onChange={setFilter}
              />
            ) : null}
            <CommunityTools onRefresh={refresh} />
          </View>
        </View>
        <SegmentedTabs
          items={chosen ? [
            { id: 'general', label: 'Geral' },
            { id: 'following', label: 'Seguindo' },
            { id: 'mine', label: 'Meu histórico' },
          ] : [
            { id: 'general', label: 'Comunidade' },
            { id: 'mine', label: 'Meu histórico' },
          ]}
          isNight={isNight}
          selected={!chosen && section === 'following' ? 'general' : section}
          onSelect={setSection}
        />
        <Animated.View key={section} entering={tabTransition}>
          {section !== 'mine' ? (
            <CommunityFeed key={scope} ref={feed} following={section === 'following'}
              scope={scope} cache={cache?.scope === scope ? cache : undefined}
              onChange={section === 'following' ? setFollowing : setGeneral} />
          ) : activities.length === 0 ? (
            <ReadingEmptyState
              isNight={isNight}
              artwork={require('@/assets/onboarding/reading-timer.webp')}
              title="Cada leitura conta"
              description="Comece uma sessão ou registre uma leitura pela mesa. Seu histórico aparece aqui."
              label="Ir para minha sala"
              icon="home-outline"
              onPress={() => router.navigate('/')}
            />
          ) : (
            <View style={styles.historyRoot}>
              {filter !== 'all' ? (
                <View style={styles.activeFilterBar}>
                  <Text style={[styles.activeFilterText, { color: muted }]}>
                    Mostrando {filter === 'session' ? 'sessões' : 'conclusões'}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      if (Platform.OS === 'ios') void Haptics.selectionAsync();
                      setFilter('all');
                    }}
                    style={({ pressed }) => [styles.activeFilterClear, pressed && styles.pressed]}
                  >
                    <Text style={[styles.activeFilterClearText, { color: accent }]}>Limpar</Text>
                  </Pressable>
                </View>
              ) : null}

              {!visible.length ? (
                <View style={styles.noResults}>
                  <Text style={[styles.noResultsCopy, { color: muted }]}>
                    {filter === 'session' ? 'Nenhuma sessão registrada ainda.' : 'Nenhum livro concluído ainda.'}
                  </Text>
                  <Pressable
                    accessibilityRole="button"
                    onPress={() => {
                      if (Platform.OS === 'ios') void Haptics.selectionAsync();
                      setFilter('all');
                    }}
                    style={({ pressed }) => [styles.clearFilterButton, pressed && styles.pressed]}
                  >
                    <Text style={[styles.clearFilterLabel, { color: accent }]}>Mostrar tudo</Text>
                  </Pressable>
                </View>
              ) : (
                <View style={styles.timeline}>
                  {visible.map((item, index) => {
                    const isLast = index === visible.length - 1;
                    const compactDate = formatCompactDate(item.date, currentYear, item.timestamp);
                    if (item.kind === 'completion') {
                      return (
                        <CompletionPost
                          key={`${item.book.id}:${item.completion.id}`}
                          plus={beta || subscribed}
                          profile={profile}
                          username={username}
                          book={item.book}
                          completion={item.completion}
                          dateLabel={compactDate}
                          isNight={isNight}
                          isLast={isLast}
                        />
                      );
                    }
                    return (
                      <SessionPost
                        key={item.session.id}
                        plus={beta || subscribed}
                        profile={profile}
                        username={username}
                        book={booksById.get(item.session.bookId)}
                        session={item.session}
                        dateLabel={compactDate}
                        isNight={isNight}
                        isLast={isLast}
                        onOpen={() => router.push({ pathname: '/reading-session', params: { sessionId: item.session.id, returnTo: 'activity' } })}
                        onShare={() => router.push({ pathname: '/reading-session', params: { sessionId: item.session.id, returnTo: 'activity', openShare: '1' } })}
                        onEdit={() => router.push({ pathname: '/reading-log', params: { sessionId: item.session.id } })}
                        onDelete={() => handleDeleteSession(item.session)}
                      />
                    );
                  })}
                </View>
              )}
            </View>
          )}
        </Animated.View>
      </ScrollView>
      {chosen && news && section !== 'mine' && !refreshing && (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Ver novas publicações e voltar ao topo"
          onPress={() => {
            scroll.current?.scrollTo({ y: 0, animated: true });
            void refresh();
          }}
          style={({ pressed }) => [styles.news, { backgroundColor: accent, opacity: pressed ? 0.8 : 1 }]}
        >
          <Ionicons name="arrow-up" size={17} color={isNight ? darkTheme.bg : colors.paper} />
          <Text style={{ fontWeight: '600', color: isNight ? darkTheme.bg : colors.paper }}>Novas publicações</Text>
        </Pressable>
      )}
    </View>
  );
}

function HistoryFilterMenu({
  value,
  isNight,
  onChange,
}: {
  value: HistoryFilter;
  isNight: boolean;
  onChange: (next: HistoryFilter) => void;
}) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  const iconFor = useAndroidMenuIcons();
  const activeOption = FILTER_OPTIONS.find(option => option.id === value) ?? FILTER_OPTIONS[0];
  const isFiltered = value !== 'all';

  const ink = isNight ? darkTheme.text : colors.ink;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const dotColor = isNight ? darkTheme.accent : colors.terracotta;

  const actions: MenuAction[] = FILTER_OPTIONS.map(option => ({
    id: option.id,
    title: option.label,
    image: iconFor(option.symbol),
    imageColor: value === option.id ? accent : undefined,
    state: value === option.id ? 'on' : 'off',
  }));

  return (
    <MenuView
      colorScheme={isNight ? 'dark' : 'light'}
      actions={actions}
      onPressAction={({ nativeEvent }) => {
        const next = nativeEvent.event as HistoryFilter;
        if (next === value) return;
        if (Platform.OS === 'ios') void Haptics.selectionAsync();
        onChange(next);
      }}
    >
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={`Filtrar histórico: ${activeOption.label}`}
        accessibilityHint="Abre as opções de filtro"
        style={styles.headerFilterIcon}
      >
        <Ionicons
          name="options-outline"
          size={21}
          color={isFiltered ? accent : ink}
          accessible={false}
        />
        {isFiltered ? (
          <View style={[styles.filterDot, { backgroundColor: dotColor }]} />
        ) : null}
      </View>
    </MenuView>
  );
}

type HistoryProps = {
  plus: boolean;
  profile: Profile;
  username?: string | null;
  dateLabel: string;
  isNight: boolean;
  isLast: boolean;
};

function HistoryPost({ plus, profile, username, dateLabel, isNight, isLast, book, activity, completion,
  style, sessionName, description, onOpen, onShare, onEdit, onDelete }: HistoryProps & {
  book: PublicBook & Pick<Book, 'isFavorite'>;
  activity: ReactNode;
  style?: CardStyle;
  sessionName?: string;
  completion?: BookCompletion;
  description?: string;
  onOpen: () => void;
  onShare: () => void;
  onEdit: () => void;
  onDelete?: () => void;
}) {
  const styles = useStyles();
  const { reading: p } = useAppTheme();
  const name = profile.name.trim() || 'Leitor(a)';
  const { avatar, badge } = profileBadges(
    <ProfileAvatar avatar={profile.avatar} name={name} size={36} fallbackColor={p.selection} fallbackTextColor={p.accent} />,
    plus, isNight, false,
  );
  return (
    <View style={[styles.postRow, !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: p.border }]}>
      <View style={styles.postHeaderRow}>
        <Pressable accessibilityRole="button" accessibilityLabel={badge ? `${name}, Nookly+, ${dateLabel}` : `${name}, ${dateLabel}`}
          onPress={() => router.navigate('/(tabs)/profile')}
          style={({ pressed }) => [styles.identity, pressed && styles.pressed]}>
          {avatar}
          <View style={{ flex: 1, gap: 3 }}>
            <Text numberOfLines={2} style={[styles.authorName, { color: p.text }]}>{name}{badge}</Text>
            <Text style={[styles.postDate, { color: p.muted }]}>{username ? `@${username} · ` : ''}{dateLabel}</Text>
          </View>
        </Pressable>
        <ActivityMenu title={completion ? book.title : sessionName || "Sessão de leitura"} isNight={isNight} color={p.accent}
          onShare={onShare} onEdit={onEdit} onDelete={onDelete} />
      </View>
      <Pressable accessibilityRole="button" onPress={onOpen}
        accessibilityHint={completion ? 'Abre os detalhes da conclusão' : 'Abre o resumo da sessão'}
        style={({ pressed }) => pressed && styles.pressed}>
        <ActivityBookCard local {...(style ?? completion?.cardStyle)} communitySession={!completion} sessionName={sessionName === 'Leitura' ? undefined : sessionName} activity={activity} book={book} rating={completion?.rating}
          review={completion?.notes ?? description} favorite={!!completion && book.isFavorite} />
      </Pressable>
    </View>
  );
}

function CompletionPost({ book, completion, ...props }: HistoryProps & { book: Book; completion: BookCompletion }) {
  const open = (action?: 'edit' | 'share') => router.push({
    pathname: '/book-completion-activity',
    params: { bookId: book.id, completionId: completion.id, ...(action ? { [action]: '1' } : {}) },
  });
  return <HistoryPost {...props} book={book} completion={completion} activity="Terminou de ler"
    onOpen={() => open()} onShare={() => open('share')} onEdit={() => open('edit')} />;
}

function SessionPost({ session, book, ...props }: HistoryProps & {
  book?: Book;
  session: ReadingSession;
  onOpen: () => void;
  onShare: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const snapshot = book ?? {
    id: session.bookId, title: session.bookTitle, author: session.bookAuthor, totalPages: session.totalPages,
    coverColor: session.coverColor, coverUrl: session.coverUrl,
  };
  return <HistoryPost {...props} book={snapshot} style={session.cardStyle} sessionName={session.name.trim()} description={session.description?.trim()}
    activity={sessionSummary(session.pagesRead, session.durationSeconds, session.endingPercent)} />;
}

function ActivityMenu({
  title,
  isNight,
  color,
  onShare,
  onEdit,
  onDelete,
}: {
  title: string;
  isNight: boolean;
  color: string;
  onShare: () => void;
  onEdit: () => void;
  onDelete?: () => void;
}) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  const iconFor = useAndroidMenuIcons();
  const dangerColor = isNight ? darkTheme.danger : colors.danger;

  const actions: MenuAction[] = [
    {
      id: 'share',
      title: 'Compartilhar',
      image: iconFor('square.and.arrow.up'),
    },
    {
      id: 'edit',
      title: 'Editar',
      image: iconFor('pencil'),
    },
    ...(onDelete
      ? [{
        id: 'delete',
        title: 'Excluir sessão',
        image: iconFor('trash'),
        imageColor: dangerColor,
        attributes: { destructive: true },
      }]
      : []),
  ];

  return (
    <MenuView
      style={styles.menuButton}
      colorScheme={isNight ? 'dark' : 'light'}
      actions={actions}
      onPressAction={({ nativeEvent }) => {
        if (Platform.OS === 'ios') void Haptics.selectionAsync();
        if (nativeEvent.event === 'share') onShare();
        else if (nativeEvent.event === 'edit') onEdit();
        else if (nativeEvent.event === 'delete') onDelete?.();
      }}
    >
      <View
        accessible
        accessibilityRole="button"
        accessibilityLabel={`Opções de ${title}`}
        style={styles.menuButton}
      >
        <Ionicons color={color} name="ellipsis-horizontal" size={21} accessible={false} />
      </View>
    </MenuView>
  );
}

const useStyles = makeThemeStyles(({ colors, darkTheme }) => StyleSheet.create({
  header: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  headerRight: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  headerFilterIcon: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  filterDot: { position: 'absolute', top: 9, right: 8, width: 6, height: 6, borderRadius: 3 },
  title: { fontFamily: typography.editorial, fontSize: 30, lineHeight: 40, color: colors.ink },
  news: {
    position: 'absolute', top: 12, alignSelf: 'center', minHeight: 44, paddingHorizontal: 18,
    flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 24, elevation: 4,
    boxShadow: '0 3px 10px rgba(0,0,0,0.14)',
  },
  screen: { flex: 1, backgroundColor: colors.cream },
  darkScreen: { backgroundColor: darkTheme.bg },
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', gap: 10, paddingHorizontal: 20, paddingTop: 10, paddingBottom: 24 },
  darkTitle: { color: darkTheme.text },
  pressed: { opacity: 0.78 },
  historyRoot: { width: '100%' },
  activeFilterBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 2,
    paddingBottom: 6,
  },
  activeFilterText: {
    fontSize: 13,
    fontWeight: '500',
  },
  activeFilterClear: {
    paddingVertical: 4,
    paddingLeft: 10,
  },
  activeFilterClearText: {
    fontSize: 13,
    fontWeight: '600',
  },
  noResults: {
    alignItems: 'center',
    gap: 10,
    paddingVertical: 36,
  },
  noResultsCopy: {
    fontSize: 14,
    textAlign: 'center',
  },
  clearFilterButton: {
    minHeight: 36,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  clearFilterLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  timeline: { paddingTop: 14, gap: 16 },
  postRow: { gap: 16, paddingBottom: 16 },
  postHeaderRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  identity: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  authorName: { fontFamily: typography.ui, fontWeight: '700', fontSize: 15 },
  postDate: { fontFamily: typography.ui, fontSize: 13 },
  menuButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
}));
