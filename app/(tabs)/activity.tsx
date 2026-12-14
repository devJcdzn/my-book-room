import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import { CommunityFeed, CommunityTools, type FeedCache } from '@/src/components/community';
import { useCommunity, withdrawSession } from '@/src/services/community';
import { RatingStars } from '@/src/components/book-rating';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { showAlert } from '@/src/components/app-dialog';
import { ProfileAvatar } from '@/src/components/profile-avatar';
import { useAuth } from '@/src/providers/auth-provider';
import { MenuView, type MenuAction } from '@expo/ui/community/menu';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { ReadingEmptyState } from '@/src/components/reading-empty-state';
import { BookCover } from '@/src/components/book-cover';
import { TactileTopSheen, tactileReliefStyle } from '@/src/components/tactile-card';
import { useLibraryStore, type Profile } from '@/src/store/library-store';
import { typography } from '@/src/theme';
import type { Book, BookCompletion, ReadingSession } from '@/src/types/book';
import { readingTimeLabel, readingSessionDate, formatReadingDuration } from '@/src/utils/reading-session';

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

function formatCompactDate(dateKey: string, currentYear: number) {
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
                    const compactDate = formatCompactDate(item.date, currentYear);
                    if (item.kind === 'completion') {
                      return (
                        <CompletionPost
                          key={`${item.book.id}:${item.completion.id}`}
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

function PostIdentityHeader({
  name,
  username,
  dateLabel,
  isNight,
}: {
  name: string;
  username?: string | null;
  dateLabel: string;
  isNight: boolean;
}) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  const text = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const displayName = name.trim() || 'Leitor(a)';

  return (
    <View style={styles.postHeaderRow}>
      <Text numberOfLines={1} style={[styles.authorName, { color: text }]}>
        {displayName}
      </Text>
      {username ? (
        <Text numberOfLines={1} style={[styles.authorHandle, { color: muted }]}>
          @{username}
        </Text>
      ) : null}
      <Text style={[styles.headerDot, { color: muted }]} accessible={false}>·</Text>
      <Text numberOfLines={1} style={[styles.postDate, { color: muted }]}>
        {dateLabel}
      </Text>
    </View>
  );
}

function CompletionPost({
  profile,
  username,
  book,
  completion,
  dateLabel,
  isNight,
  isLast,
}: {
  profile: Profile;
  username?: string | null;
  book: Book;
  completion: BookCompletion;
  dateLabel: string;
  isNight: boolean;
  isLast: boolean;
}) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  const surface = isNight ? darkTheme.surface : colors.paper;
  const border = isNight ? darkTheme.borderSubtle : colors.line;
  const text = isNight ? darkTheme.text : colors.ink;
  const softInk = isNight ? darkTheme.textMuted : colors.inkSoft;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const tint = isNight ? darkTheme.selection : colors.sageSoft;
  const note = completion.notes?.trim();

  const open = (action?: 'edit' | 'share') => router.push({
    pathname: '/book-completion-activity',
    params: { bookId: book.id, completionId: completion.id, ...(action ? { [action]: '1' } : {}) },
  });

  return (
    <View style={[styles.postRow, !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${book.title}, concluído em ${dateLabel}${note ? `, ${note}` : ''}`}
        accessibilityHint="Abre os detalhes da conclusão"
        onPress={() => open()}
        style={({ pressed }) => [styles.postPressable, pressed && styles.pressed]}
      >
        <ProfileAvatar
          avatar={profile.avatar}
          name={profile.name}
          size={38}
          fallbackColor={tint}
          fallbackTextColor={accent}
        />
        <View style={styles.postBody}>
          <PostIdentityHeader
            name={profile.name}
            username={username}
            dateLabel={dateLabel}
            isNight={isNight}
          />
          {note ? (
            <Text numberOfLines={4} style={[styles.postCopy, { color: text }]}>
              {note}
            </Text>
          ) : (
            <Text numberOfLines={1} style={[styles.postFallbackCopy, { color: softInk }]}>
              Concluiu a leitura
            </Text>
          )}
          <View style={[styles.bookEmbed, { backgroundColor: surface }, tactileReliefStyle(isNight, { borderColor: border, compact: true })]}>
            <TactileTopSheen isNight={isNight} subtle />
            <View style={styles.coverShadow}>
              <BookCover color={book.coverColor} coverUrl={book.coverUrl} artwork={book.artwork} style={styles.cover}>
                {!book.coverUrl && <Ionicons name="book-outline" size={16} color={colors.paper} accessible={false} />}
              </BookCover>
            </View>
            <View style={styles.embedBody}>
              <Text numberOfLines={2} style={[styles.embedTitle, { color: text }]}>{book.title}</Text>
              {book.author ? (
                <Text numberOfLines={1} style={[styles.embedSubline, { color: muted }]}>{book.author}</Text>
              ) : null}
              <View style={styles.embedMetaRow}>
                {completion.rating ? (
                  <View style={styles.statInline}>
                    <RatingStars rating={completion.rating} size={13} color={isNight ? '#E9C478' : '#BE8328'} />
                    {book.isFavorite ? (
                      <Ionicons name="heart" size={12} color={isNight ? '#E87363' : '#B65A3D'} accessible={false} />
                    ) : null}
                  </View>
                ) : (
                  <View style={styles.statInline}>
                    <Ionicons name="checkmark-circle" size={13} color={accent} accessible={false} />
                    <Text style={[styles.metaAccent, { color: accent }]}>Concluído</Text>
                    {book.isFavorite ? (
                      <Ionicons name="heart" size={12} color={isNight ? '#E87363' : '#B65A3D'} accessible={false} />
                    ) : null}
                  </View>
                )}
              </View>
            </View>
          </View>
        </View>
      </Pressable>

      {/* Sibling outside Pressable so taps always trigger native MenuView cleanly */}
      <View style={styles.menuAnchor}>
        <ActivityMenu
          title={book.title}
          isNight={isNight}
          color={muted}
          onShare={() => open('share')}
          onEdit={() => open('edit')}
        />
      </View>
    </View>
  );
}

function SessionPost({
  profile,
  username,
  book,
  session,
  dateLabel,
  isNight,
  isLast,
  onOpen,
  onShare,
  onEdit,
  onDelete,
}: {
  profile: Profile;
  username?: string | null;
  book?: Book;
  session: ReadingSession;
  dateLabel: string;
  isNight: boolean;
  isLast: boolean;
  onOpen: () => void;
  onShare: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  const surface = isNight ? darkTheme.surface : colors.paper;
  const border = isNight ? darkTheme.borderSubtle : colors.line;
  const text = isNight ? darkTheme.text : colors.ink;
  const softInk = isNight ? darkTheme.textMuted : colors.inkSoft;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const tint = isNight ? darkTheme.selection : colors.sageSoft;

  const rawTitle = session.name.trim();
  const isCustomSessionName = Boolean(rawTitle && rawTitle.toLocaleLowerCase('pt-BR') !== 'sessão de leitura');
  const title = rawTitle || 'Sessão de leitura';
  const note = session.description?.trim();
  const date = new Date(readingSessionDate(session)).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short', year: 'numeric' });
  const pages = `${session.pagesRead} ${session.pagesRead === 1 ? 'página' : 'páginas'}`;
  const duration = session.durationSeconds === undefined ? undefined : formatReadingDuration(session.durationSeconds);
  const timeLabel = readingTimeLabel(session);
  const coverUrl = book?.coverUrl ?? session.coverUrl;
  const embedSubtitle = book?.author || (note && isCustomSessionName ? rawTitle : undefined);

  return (
    <View style={[styles.postRow, !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: border }]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${title}, ${session.bookTitle}, ${date}, ${pages}, ${timeLabel}${duration ? `, ${duration}` : ''}`}
        accessibilityHint="Abre o resumo da sessão"
        onPress={onOpen}
        style={({ pressed }) => [styles.postPressable, pressed && styles.pressed]}
      >
        <ProfileAvatar
          avatar={profile.avatar}
          name={profile.name}
          size={38}
          fallbackColor={tint}
          fallbackTextColor={accent}
        />
        <View style={styles.postBody}>
          <PostIdentityHeader
            name={profile.name}
            username={username}
            dateLabel={dateLabel}
            isNight={isNight}
          />
          {note ? (
            <Text numberOfLines={4} ellipsizeMode="tail" style={[styles.postCopy, { color: text }]}>
              {note}
            </Text>
          ) : (
            <Text numberOfLines={1} style={[styles.postFallbackCopy, { color: softInk }]}>
              {isCustomSessionName ? `Sessão de leitura · ${rawTitle}` : 'Registrou uma sessão de leitura'}
            </Text>
          )}
          <View style={[styles.bookEmbed, { backgroundColor: surface }, tactileReliefStyle(isNight, { borderColor: border, compact: true })]}>
            <TactileTopSheen isNight={isNight} subtle />
            <View style={styles.coverShadow}>
              <BookCover
                bookId={session.bookId}
                color={book?.coverColor ?? session.coverColor}
                coverUrl={coverUrl}
                artwork={book?.artwork}
                style={styles.cover}
              >
                {!coverUrl && <Ionicons name="book-outline" size={16} color={colors.paper} accessible={false} />}
              </BookCover>
            </View>
            <View style={styles.embedBody}>
              <Text numberOfLines={2} style={[styles.embedTitle, { color: text }]}>{session.bookTitle}</Text>
              {embedSubtitle ? (
                <Text numberOfLines={1} style={[styles.embedSubline, { color: muted }]}>
                  {embedSubtitle}
                </Text>
              ) : null}
              <View style={styles.embedMetaRow}>
                <Text style={[styles.metaAccent, { color: accent }]}>{pages}</Text>
                {duration ? (
                  <>
                    <Text style={[styles.metaDot, { color: muted }]} accessible={false}>·</Text>
                    <Text style={[styles.metaText, { color: muted }]}>{duration}</Text>
                  </>
                ) : null}
              </View>
            </View>
          </View>
        </View>
      </Pressable>

      {/* Sibling outside Pressable so taps always trigger native MenuView cleanly */}
      <View style={styles.menuAnchor}>
        <ActivityMenu
          title={title}
          isNight={isNight}
          color={muted}
          onShare={onShare}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      </View>
    </View>
  );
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
        <Ionicons color={color} name="ellipsis-horizontal" size={18} accessible={false} />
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
  content: { width: '100%', maxWidth: 680, alignSelf: 'center', gap: 14, paddingHorizontal: 20, paddingTop: 14, paddingBottom: 24 },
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
  timeline: {},
  postRow: {
    position: 'relative',
  },
  postPressable: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 11,
    paddingVertical: 14,
  },
  postBody: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  postHeaderRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 5,
    paddingRight: 32,
  },
  authorName: {
    fontSize: 14.5,
    fontWeight: '700',
    flexShrink: 1,
  },
  authorHandle: {
    fontSize: 13,
    flexShrink: 2,
  },
  headerDot: {
    fontSize: 12.5,
    flexShrink: 0,
  },
  postDate: {
    fontSize: 12.5,
    fontVariant: ['tabular-nums'],
    flexShrink: 0,
  },
  postCopy: {
    fontSize: 14.5,
    lineHeight: 20.5,
  },
  postFallbackCopy: {
    fontSize: 13.5,
    lineHeight: 19,
  },
  bookEmbed: {
    marginTop: 4,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 10,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
  },
  coverShadow: {
    borderRadius: 5,
    boxShadow: '0px 3px 8px rgba(28, 20, 14, 0.14)',
  },
  cover: {
    width: 42,
    height: 62,
    borderRadius: 5,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  embedBody: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  embedTitle: {
    fontFamily: typography.editorial,
    fontSize: 15.5,
    lineHeight: 19.5,
  },
  embedSubline: {
    fontSize: 12.5,
    lineHeight: 17,
  },
  embedMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  menuAnchor: {
    position: 'absolute',
    top: 6,
    right: -9,
    zIndex: 2,
  },
  menuButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  metaAccent: {
    fontSize: 12,
    lineHeight: 16,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  metaText: {
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  metaDot: {
    fontSize: 12,
  },
}));
