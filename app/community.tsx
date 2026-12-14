import { profileIsDark, profilePalette, visibleTheme, type ProfileTheme } from '@/src/profile-theme';
import { MenuView } from '@expo/ui/community/menu';
import { libraryStyles as lib } from './(tabs)/books';
import { router, Stack, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { CommunityRoom, type CommunitySnapshot } from '@/src/components/room/community-room';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import {
  BookRow,
  Identity,
  Like,
  ReaderOptions,
  openCommunity,
  failure,
  useCommunityPalette,
  useCommunityImage,
} from '@/src/components/community';
import {
  OwnHandleShareCard,
  ReaderDirectoryCard,
  ReaderSearchBar,
  RecentReadersStrip,
  clearRecentReaders,
  loadRecentReaders,
  rememberRecentReader,
} from '@/src/components/community-readers';
import Ionicons from '@expo/vector-icons/Ionicons';
import { BookCover } from '@/src/components/book-cover';
import { CommunityAccess, chooseProfile } from '@/src/components/community-access';
import { PrimaryButton } from '@/src/components/primary-button';
import { ReadingEmptyState } from '@/src/components/reading-empty-state';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { MonthlyWrappedBanner } from '@/src/components/wrapped/monthly-wrapped-banner';
import { useMonthlyWrappedAvailability } from '@/src/hooks/use-monthly-wrapped-banner';
import {
  computeMonthlyWrapped,
  groupWrappedMonthsByYear,
  type MonthlyWrappedData,
} from '@/src/services/monthly-wrapped';
import { useLibraryStore } from '@/src/store/library-store';
import { formatReadingDuration } from '@/src/utils/reading-session';
import { Image } from 'expo-image';
import { ProfilePage } from './(tabs)/profile';
import { VisitorShelves } from '@/src/components/room/visitor-shelves';
import { LibraryWallpaper } from '@/src/components/library-wallpaper';
import { resolveActiveLibraryPalette } from '@/src/library-palette';
import { resolveAmbience, type AmbienceMode } from '@/src/types/ambience';
import { ScreenHeader, ScreenBackButton } from '@/src/components/screen-header';
import { TactileCard, TactileTopSheen, tactileReliefStyle } from '@/src/components/tactile-card';
import { useAuth } from '@/src/providers/auth-provider';
import { type Person, social, useCommunity, syncCommunity } from '@/src/services/community';
import { catalogCover, type CommunityLibrary, type PublicSharedLibraryAppearance } from '@/src/services/shared-room-hub';
import { HUB_3D_LINK_SHARE_ENABLED } from '@/src/config/features';

import { visitorArtwork, type PublicBook } from '@/src/utils/community';
import { normalizeCommunityHandle } from '@/src/utils/deep-links';
import { radii, typography } from '@/src/theme';

type Reader = Person & {
  banner?: string;
  profileTheme?: ProfileTheme;
  attribution?: string;
  featured: PublicBook[];
  pages: number | null;
  completed: number | null;
  appearance: PublicSharedLibraryAppearance;
  ambience: AmbienceMode;
  libraryVisible: boolean;
  progress: boolean;
  following: boolean;
  followers: number;
  count: number;
  liked: boolean;
  likes: number;
};
type Notice = { person: Person; kind: 'follow' | 'room' | 'like'; created: string; post?: string };
const titles: Record<string, string> = {
  profile: 'Perfil',
  room: 'Cantinho',
  library: 'Biblioteca',
  search: 'Leitores',
  notifications: 'Notificações',
  settings: 'Comunidade',
  visitors: 'Seguidores',
  blocked: 'Bloqueios',
};
export default function CommunityScreen() {
  const {
    view = 'search',
    target,
    handle,
    bookTitle,
    tab: initialTab,
  } = useLocalSearchParams<{ view: string; target?: string; handle?: string; bookTitle?: string; tab?: string }>();
  const p = useCommunityPalette(),
    insets = useSafeAreaInsets();
  const { profile, account } = useCommunity();
  const { username } = useAuth();
  const [noticeTab, setNoticeTab] = useState<'notifications' | 'wrappeds'>(
    initialTab === 'wrappeds' ? 'wrappeds' : 'notifications',
  );
  const [resolvedTarget, setResolvedTarget] = useState<string | undefined>(target);
  const [notFound, setNotFound] = useState(false);
  const effectiveTarget = target ?? resolvedTarget;
  const goBack = useCallback(() => {
    if (router.canGoBack()) router.back();
    else router.replace('/(tabs)');
  }, []);
  const [room, setRoom] = useState<CommunitySnapshot>();
  const [reader, setReader] = useState<Reader>();
  const [people, setPeople] = useState<Person[]>([]);
  const [recentCache, setRecentCache] = useState<{ account: string; items: Person[] }>({ account: '', items: [] });
  const recentReaders = view === 'search' && account && recentCache.account === account ? recentCache.items : [];
  const [notices, setNotices] = useState<Notice[]>([]);
  const [initialBook, setInitialBook] = useState<PublicBook>();
  const [books, setBooks] = useState<PublicBook[]>([]);
  const [query, setQuery] = useState('');
  const [busy, setBusy] = useState(true),
    [slow, setSlow] = useState(false),
    [error, setError] = useState(false),
    [more, setMore] = useState(false);
  const request = useRef(0);
  useEffect(() => {
    if (view !== 'search' || !account) return;
    let active = true;
    void loadRecentReaders(account).then((items) => {
      if (active) setRecentCache({ account, items });
    });
    return () => {
      active = false;
    };
  }, [view, account]);
  useEffect(() => {
    if (view !== 'search' || !busy) return;
    const timer = setTimeout(() => setSlow(true), 2000);
    return () => clearTimeout(timer);
  }, [view, busy]);
  const load = useCallback(
    async (offset = 0) => {
      const n = ++request.current;
      setBusy(true);
      setSlow(false);
      setError(false);
      setNotFound(false);
      try {
        if (view === 'settings') return;
        if (!account) {
          if (['search', 'profile', 'room', 'library', 'notifications'].includes(view)) return;
          throw Error('account');
        }
        if (!['profile', 'room', 'library', 'search', 'notifications', 'visitors', 'blocked'].includes(view))
          throw Error();

        let resolvedId = target;
        if (['profile', 'room', 'library'].includes(view)) {
          if (!resolvedId && handle) {
            const cleanHandle = normalizeCommunityHandle(handle);
            if (!cleanHandle) {
              if (n === request.current) {
                setReader(undefined);
                setRoom(undefined);
                setBooks([]);
                setNotFound(true);
              }
              return;
            }
            if (username && cleanHandle === normalizeCommunityHandle(username)) {
              resolvedId = account;
            } else {
              const matches = await social<Person[]>('search', { query: cleanHandle, offset: 0 }, account);
              if (n !== request.current) return;
              const match = matches.find((item) => item.handle?.toLowerCase() === cleanHandle);
              if (!match) {
                setReader(undefined);
                setRoom(undefined);
                setBooks([]);
                setNotFound(true);
                return;
              }
              resolvedId = match.id;
            }
          }
          if (!resolvedId) {
            if (n === request.current) {
              setReader(undefined);
              setRoom(undefined);
              setBooks([]);
              setNotFound(true);
            }
            return;
          }
          if (n === request.current) setResolvedTarget(resolvedId);
        }

        const args = { target: resolvedId, query: query.trim().replace(/^@/, ''), offset };
        if (view === 'room') {
          const snapshot = await social<CommunitySnapshot>('room', { target: resolvedId }, account);
          if (n === request.current) setRoom(snapshot);
          return;
        }
        if (view === 'profile' || view === 'library') {
          const person = await social<Reader>('profile', { target: resolvedId });
          if (n !== request.current) return;
          const withArtwork = (book: PublicBook) => ({
            ...book,
            coverUrl: catalogCover(book),
            currentPage: book.reading?.currentPage ?? book.currentPage,
            status: book.reading?.status ?? book.status,
            artwork: visitorArtwork(person.id, book.scan),
          });
          setReader({ ...person, featured: person.featured?.map(withArtwork) ?? [] });
          if (view === 'profile') return;
          if (!person.libraryVisible) throw Error('unavailable');
          const rows = await social<PublicBook[]>('books', args);
          if (n !== request.current) return;
          const page = rows.map(withArtwork);
          if (!offset && bookTitle) {
            const selected =
              page.find((b) => b.title === bookTitle) ??
              (await social<PublicBook[]>('books', { target: resolvedId, query: bookTitle })).find(
                (b) => b.title === bookTitle,
              );
            if (n !== request.current) return;
            setInitialBook(selected && withArtwork(selected));
          }
          setBooks((old) => (offset ? [...old, ...page] : page));
          setMore(offset + page.length < person.count && page.length > 0);
        } else if (view === 'notifications') {
          const rows = await social<Notice[]>(view, args);
          if (n !== request.current) return;
          setNotices((old) => (offset ? [...old, ...rows] : rows));
          setMore(rows.length === 30);
        } else {
          const rows = await social<Person[]>(view, args);
          if (n !== request.current) return;
          setPeople((old) => (offset ? [...old, ...rows] : rows));
          setMore(view !== 'blocked' && rows.length === 30);
        }
      } catch {
        if (n === request.current) {
          setError(true);
          setReader(undefined);
          setRoom(undefined);
          setBooks([]);
          setPeople([]);
          setNotices([]);
        }
      } finally {
        if (n === request.current) setBusy(false);
      }
    },
    [query, view, target, handle, username, account, bookTitle],
  );
  useFocusEffect(
    useCallback(() => {
      const timer = setTimeout(() => void load(), query ? 300 : 0);
      return () => {
        clearTimeout(timer);
        request.current++;
      };
    }, [load, query]),
  );
  const refresh = () => void load();
  const act = (action: string, enabled: boolean, id = effectiveTarget) =>
    void social(action, { enabled, target: id }).then(refresh).catch(failure);
  const edition = visibleTheme(reader?.profileTheme, reader?.isPlus === true);
  const profileNight = profileIsDark(edition, p.night);
  const profileColors = profilePalette(edition);
  const profileAccent = profileColors?.accent ?? p.accent;
  const profileBackground = profileColors?.bg ?? p.background;
  const banner = useCommunityImage(reader?.id ?? '', reader?.banner);
  const appearance = view === 'library' ? reader?.appearance : undefined;
  const theme =
    appearance && reader
      ? resolveActiveLibraryPalette(
          appearance.backgroundId,
          resolveAmbience(reader.ambience ?? 'auto'),
          appearance,
        )
      : undefined;
  if (view === 'profile' && reader && !reader.visible)
    return (
      <ScrollView style={{ backgroundColor: p.background }} contentContainerStyle={{ padding: 20, paddingTop: insets.top + 12, gap: 24 }}>
        <Stack.Screen options={{ headerShown: false }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <ScreenBackButton isNight={p.night} onPress={goBack} />
          <Text style={{ color: p.muted }}>Perfil privado</Text>
          {effectiveTarget !== account && <ReaderOptions night={p.night} id={reader.id} tint={p.accent} />}
        </View>
        <Identity person={reader} heading />
      </ScrollView>
    );
  if (view === 'profile' && reader)
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <ProfilePage edition={edition}
          visiting
          isNight={profileNight}
          pages={reader.pages}
          completed={reader.completed}
          count={reader.libraryVisible ? reader.count : undefined}
          secondaryCount={reader.followers}
          favorites={reader.libraryVisible ? reader.featured : []}
          hero={
            <>
              {banner.source && (
                <Image
                  source={banner.source}
                  priority="high"
                  cachePolicy="memory-disk"
                  recyclingKey={banner.key}
                  onError={banner.retry}
                  style={{ position: 'absolute', inset: 0 }}
                  contentFit="cover"
                />
              )}
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
                <ScreenBackButton isNight={profileNight} palette={profileColors} onPress={goBack} />
                {effectiveTarget !== account && (
                  <View style={{ backgroundColor: profileColors?.surface ?? p.surface, borderRadius: 24 }}>
                    <ReaderOptions night={profileNight} id={reader.id} tint={profileAccent} />
                  </View>
                )}
              </View>
            </>
          }
          identity={<Identity person={reader} heading edition={edition} attribution={reader.attribution} />}
          interactions={
            <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Pressable
                accessibilityRole="button"
                onPress={() =>
                  effectiveTarget === account ? openCommunity('visitors', effectiveTarget) : act('follow', !reader.following)
                }
                style={({ pressed }) => ({
                  flex: 1,
                  minHeight: 48,
                  borderRadius: radii.full,
                  marginRight: 20,
                  borderWidth: 1,
                  borderColor: profileAccent,
                  backgroundColor: effectiveTarget === account || reader.following ? 'transparent' : profileAccent,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  opacity: pressed ? 0.75 : 1,
                })}
              >
                <Ionicons
                  name={
                    effectiveTarget === account ? 'people-outline' : reader.following ? 'checkmark' : 'person-add-outline'
                  }
                  size={19}
                  color={effectiveTarget === account || reader.following ? profileAccent : profileBackground}
                />
                <Text
                  style={{
                    fontWeight: '600',
                    fontSize: 16,
                    color: effectiveTarget === account || reader.following ? profileAccent : profileBackground,
                  }}
                >
                  {effectiveTarget === account ? 'Ver seguidores' : reader.following ? 'Seguindo' : 'Seguir'}
                </Text>
              </Pressable>
              <Like
                tint={profileColors?.accent}
                liked={reader.liked}
                count={reader.likes}
                save={async (enabled) => {
                  await social('room_like', { target: effectiveTarget, enabled });
                  setReader((old) =>
                    old && old.id === effectiveTarget && old.liked !== enabled
                      ? { ...old, liked: enabled, likes: old.likes + (enabled ? 1 : -1) }
                      : old,
                  );
                }}
              />
            </View>
          }
          onBook={(book) =>
            router.push({
              pathname: '/community',
              params: { view: 'library', target: reader.id, bookTitle: book?.title },
            })
          }
          onAction={() => openCommunity('room', reader.id)}
        />
      </>
    );
  if (room && effectiveTarget)
    return (
      <>
        <Stack.Screen options={{ headerShown: false }} />
        <CommunityRoom room={room} target={effectiveTarget} />
      </>
    );
  const count = books.length + people.length + notices.length;
  const trimmedQuery = query.trim();
  const handleOpenReader = (person: Person) => {
    if (view === 'search' && account) {
      void rememberRecentReader(account, person).then((items) => setRecentCache({ account, items }));
    }
    openCommunity('profile', person.id);
  };
  const handleClearRecent = () => {
    if (!account) return;
    setRecentCache({ account, items: [] });
    void clearRecentReaders(account);
  };
  return (
    <View style={{ flex: 1, backgroundColor: theme?.tokens.background ?? p.background }}>
      {appearance && theme && (
        <LibraryWallpaper
          effectId={appearance.wallpaperId}
          ambience={theme.sceneAmbience}
          isDarkSurface={theme.isDarkSurface}
          lightsOn={appearance.lightsOn}
          fairyLights={appearance.fairyLights}
        />
      )}
      <Stack.Screen options={{ headerShown: false }} />
      {theme && appearance && reader ? (
        <View style={[lib.header, { marginTop: insets.top + 14, marginBottom: 14 }]}>
          <ScreenBackButton isNight={theme.isDarkSurface} onPress={goBack} />
          <Text numberOfLines={1} style={[lib.headerTitle, { flex: 1, color: theme.tokens.text }]}>
            {appearance.libraryName || 'Biblioteca'}
          </Text>
        </View>
      ) : (
        <ScreenHeader
          title={titles[view] || 'Comunidade'}
          isNight={theme?.isDarkSurface ?? p.night}
          onBack={goBack}
          right={
            view === 'notifications' ? (
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Configurar notificações"
                onPress={() => {
                  if (Platform.OS === 'ios') void Haptics.selectionAsync();
                  router.push({ pathname: '/notifications', params: { from: 'settings' } });
                }}
                style={({ pressed }) => [
                  {
                    width: 44,
                    height: 44,
                    borderRadius: 14,
                    borderCurve: 'continuous',
                    backgroundColor: p.surface,
                    borderWidth: StyleSheet.hairlineWidth,
                    borderColor: p.border,
                    alignItems: 'center',
                    justifyContent: 'center',
                    boxShadow: [
                      {
                        offsetX: 0,
                        offsetY: 1,
                        blurRadius: 0,
                        color: p.night ? 'rgba(255, 255, 255, 0.12)' : 'rgba(255, 255, 255, 0.55)',
                        inset: true,
                      },
                      {
                        offsetX: 0,
                        offsetY: pressed ? -0.5 : -2,
                        blurRadius: 0,
                        color: p.night ? 'rgba(0, 0, 0, 0.36)' : 'rgba(50, 37, 31, 0.14)',
                        inset: true,
                      },
                    ],
                  },
                  pressed && { opacity: 0.78, transform: [{ translateY: 1 }] },
                ]}
              >
                <Ionicons name="settings-outline" size={20} color={p.text} accessible={false} />
              </Pressable>
            ) : undefined
          }
        />
      )}
      {view === 'notifications' && (
        <SegmentedTabs
          items={[
            { id: 'notifications', label: 'Notificações' },
            { id: 'wrappeds', label: 'Wrappeds' },
          ]}
          selected={noticeTab}
          onSelect={(value) => setNoticeTab(value as 'notifications' | 'wrappeds')}
          isNight={p.night}
          style={{ marginHorizontal: 20, marginBottom: 8 }}
        />
      )}
      {view === 'search' && Boolean(account) && (
        <View style={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 10, gap: 6 }}>
          <ReaderSearchBar
            value={query}
            onChangeText={setQuery}
            onSubmit={() => void load()}
            loading={busy && (Boolean(trimmedQuery) || people.length > 0)}
          />
          {busy && slow && (
            <Text style={{ color: p.muted, fontSize: 12, paddingLeft: 4 }}>
              Buscando leitores...
            </Text>
          )}
        </View>
      )}
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          ...(theme ? lib.content : { paddingHorizontal: 20 }),
          paddingTop: view === 'notifications' ? 14 : view === 'search' ? 4 : 0,
          paddingBottom: insets.bottom + 40,
          gap: 14,
        }}
      >
        {view === 'settings' ? (
          <>
            <CommunityAccess night={p.night} />
            {profile?.chosen && <CommunitySettings />}
          </>
        ) : view === 'notifications' && noticeTab === 'wrappeds' ? (
          <CommunityWrappedsSection />
        ) : view === 'notifications' && !account ? (
          <ReadingEmptyState
            isNight={p.night}
            emblemIcon="notifications-outline"
            title="Entre para ver suas notificações"
            description="Conecte sua conta para acompanhar seguidores, curtidas e novidades da comunidade."
            label="Entrar na conta"
            icon="person-outline"
            onPress={() => router.push('/account')}
          />
        ) : view === 'search' && !account ? (
          <ReadingEmptyState
            isNight={p.night}
            emblemIcon="people-outline"
            title="Entre para encontrar leitores"
            description="Conecte sua conta para buscar amigos pelo nome ou @ e explorar bibliotecas públicas."
            label="Entrar na conta"
            icon="person-outline"
            onPress={() => router.push('/account')}
          />
        ) : ['profile', 'room', 'library'].includes(view) && !account ? (
          <ReadingEmptyState
            isNight={p.night}
            emblemIcon={view === 'room' ? 'home-outline' : view === 'library' ? 'library-outline' : 'person-outline'}
            title={
              view === 'room'
                ? 'Entre para visitar este cantinho'
                : view === 'library'
                  ? 'Entre para ver esta biblioteca'
                  : 'Entre para ver este perfil'
            }
            description="Conecte sua conta para abrir links compartilhados da comunidade."
            label="Entrar na conta"
            icon="person-outline"
            onPress={() => router.push('/account')}
          />
        ) : notFound ? (
          <ReadingEmptyState
            isNight={p.night}
            emblemIcon="person-outline"
            title="Leitor não encontrado"
            description="Confira o link ou procure pelo @ do leitor na comunidade."
            label="Explorar leitores"
            icon="search-outline"
            onPress={() => router.replace({ pathname: '/community', params: { view: 'search' } })}
          />
        ) : (
          <>
            {view === 'search' && !trimmedQuery && recentReaders.length > 0 && (
              <RecentReadersStrip
                readers={recentReaders}
                onSelect={handleOpenReader}
                onClear={handleClearRecent}
              />
            )}
            {appearance && theme && books.length > 0 ? (
              <VisitorShelves
                palette={theme.tokens}
                isNight={theme.isDarkSurface}
                appearance={appearance}
                ambience={theme.sceneAmbience}
                books={books}
                initialBook={initialBook}
              />
            ) : (
              books.map((book) => <BookRow key={book.id} book={book} />)
            )}
            {view === 'search' && people.length > 0 && (
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Text style={{ color: p.muted, fontSize: 13, fontWeight: '600' }}>
                  {trimmedQuery ? 'Resultados' : 'Leitores na comunidade'}
                </Text>
                <Text style={{ color: p.muted, fontSize: 12, fontVariant: ['tabular-nums'] }}>
                  {people.length} {people.length === 1 ? 'leitor' : 'leitores'}
                </Text>
              </View>
            )}
            {people.map((person) =>
              view === 'blocked' ? (
                <ReaderDirectoryCard
                  key={person.id}
                  person={person}
                  actionLabel="Desbloquear"
                  onAction={() => act('block', false, person.id)}
                />
              ) : (
                <ReaderDirectoryCard
                  key={person.id}
                  person={person}
                  onPress={() => handleOpenReader(person)}
                />
              ),
            )}
            {notices.map((n, index) => (
              <View key={n.kind + n.person.id + (n.post ?? '')}>
                {index > 0 ? (
                  <View
                    style={{
                      height: StyleSheet.hairlineWidth,
                      backgroundColor: p.night ? 'rgba(255, 246, 232, 0.08)' : 'rgba(50, 37, 31, 0.08)',
                      marginBottom: 14,
                    }}
                  />
                ) : null}
                <Identity
                  person={n.person}
                  detail={
                    { follow: 'começou a seguir você', room: 'curtiu seu cantinho', like: 'curtiu sua publicação' }[
                      n.kind
                    ]
                  }
                />
              </View>
            ))}
            {busy && count === 0 ? (
              <ActivityIndicator color={p.accent} style={{ marginVertical: 20 }} />
            ) : error ? (
              <TactileCard isNight={p.night} compact style={{ padding: 18, gap: 12, alignItems: 'center' }}>
                <Ionicons name="alert-circle-outline" size={24} color={p.accent} accessible={false} />
                <Text style={{ color: p.text, fontSize: 15, fontWeight: '600', textAlign: 'center' }}>
                  {view === 'search' ? 'Não foi possível buscar leitores.' : 'Indisponível no momento.'}
                </Text>
                <PrimaryButton
                  label="Tentar novamente"
                  tone="secondary"
                  isNight={p.night}
                  onPress={refresh}
                />
              </TactileCard>
            ) : !count ? (
              <ReadingEmptyState
                isNight={p.night}
                {...emptyState(view, trimmedQuery)}
                {...(trimmedQuery
                  ? {
                      label: 'Limpar busca',
                      icon: 'close-outline' as const,
                      onPress: () => {
                        setQuery('');
                      },
                    }
                  : {})}
              />
            ) : more ? (
              <PrimaryButton
                label="Ver mais"
                tone="secondary"
                isNight={p.night}
                loading={busy && count > 0}
                onPress={() => void load(count)}
              />
            ) : null}
            {view === 'search' && !trimmedQuery && !error && !(busy && count === 0) && (
              <OwnHandleShareCard />
            )}
          </>
        )}
      </ScrollView>
    </View>
  );
}

function emptyState(view: string, query: string) {
  const books = require('@/assets/onboarding/book-stack.webp');
  const niko = require('@/assets/onboarding/niko-reading.webp');
  if (view === 'blocked')
    return {
      artwork: require('@/assets/onboarding/niko-room-cozy.webp'),
      title: 'Nenhum leitor bloqueado',
      description: 'Quando você bloquear alguém, poderá desbloquear essa pessoa aqui.',
    };
  if (view === 'notifications')
    return {
      artwork: require('@/assets/onboarding/reading-lamp.webp'),
      title: 'Nenhuma notificação',
      description: 'Você verá aqui quem começou a seguir você ou curtiu seu cantinho e suas publicações.',
    };
  if (view === 'visitors')
    return {
      artwork: niko,
      title: 'Sem seguidores por enquanto',
      description: 'Quando alguém seguir este perfil, o nome aparecerá aqui.',
    };
  if (view === 'search')
    return {
      artwork: niko,
      title: query ? 'Leitor não encontrado' : 'Nenhum leitor por aqui',
      description: query
        ? 'Confira o nome ou procure pelo @ do leitor.'
        : 'Os perfis públicos vão aparecer aqui assim que outros leitores entrarem.',
    };
  return {
    artwork: books,
    title: 'Biblioteca vazia',
    description: 'Este leitor ainda não adicionou livros à biblioteca.',
  };
}

function CommunitySettings() {
  const p = useCommunityPalette();
  const { profile, account } = useCommunity();
  const [saving, setSaving] = useState(false);
  const mainName = useLibraryStore(state => state.libraryName);
  const [rowWidth, setRowWidth] = useState<number>();
  if (!profile) return null;
  const selection = profile.library_selection ?? 'main';
  const update = async (change: { library_visible: boolean; library_selection?: CommunityLibrary }) => {
    if (saving) return;
    setSaving(true);
    try {
      await syncCommunity(change);
    } catch {
      failure();
    } finally {
      setSaving(false);
    }
  };
  const libraryVisible = profile.library_visible ?? true;
  const libraryMenu = (trigger: React.ReactElement) => (
    <MenuView
      title="Qual biblioteca exibir?"
      colorScheme={p.night ? 'dark' : 'light'}
      actions={[
        {
          id: 'main',
          title: mainName ? `Padrão · ${mainName}` : 'Padrão',
          state: libraryVisible && selection === 'main' ? 'on' : 'off',
          image: process.env.EXPO_OS === 'android' ? require('@/assets/menu/books.xml') : 'books.vertical',
          attributes: { disabled: saving },
        },
        {
          id: 'favorites',
          title: 'Favoritos',
          state: libraryVisible && selection === 'favorites' ? 'on' : 'off',
          image: process.env.EXPO_OS === 'android' ? require('@/assets/menu/heart.xml') : 'heart',
          attributes: { disabled: saving },
        },
      ]}
      onPressAction={({ nativeEvent: { event } }) => {
        if (event !== 'main' && event !== 'favorites') return;
        if (!libraryVisible || event !== selection) {
          void update({ library_visible: true, library_selection: event });
        }
      }}
    >
      {trigger}
    </MenuView>
  );
  const visibilityItems = profile.visible
    ? [
        {
          icon: 'book-outline' as const,
          title: 'Atividades de leitura',
          detail: 'Inícios, sessões, conclusões e resenhas aparecem automaticamente no feed da comunidade.',
        },
        {
          icon: 'home-outline' as const,
          title: 'Cantinho e perfil',
          detail: HUB_3D_LINK_SHARE_ENABLED
            ? 'Seu cantinho aparece no Hub com o total de páginas lidas e fotos dos quadros.'
            : 'Seu cantinho e perfil ficam visíveis na comunidade com o total de páginas lidas e fotos dos quadros.',
        },
      ]
    : [
        {
          icon: 'lock-closed-outline' as const,
          title: 'Atividades de leitura',
          detail: 'Inícios, sessões, conclusões e resenhas ficam salvos apenas no seu histórico.',
        },
        {
          icon: 'eye-off-outline' as const,
          title: 'Cantinho e perfil',
          detail: 'Na busca, só aparecem foto, nome, @ e bio. Cantinho, biblioteca e métricas ficam ocultos.',
        },
      ];
  const card = {
    backgroundColor: p.surface,
    borderRadius: radii.large,
    ...tactileReliefStyle(p.night, { borderColor: p.border }),
  };
  const row = {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    minHeight: 64,
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 12,
  };
  const iconBox = {
    width: 36,
    height: 36,
    borderRadius: radii.small,
    borderCurve: 'continuous' as const,
    backgroundColor: p.selection,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  };
  const divider = { height: StyleSheet.hairlineWidth, backgroundColor: p.border, marginLeft: 64, marginRight: 14 };
  const sectionTitle = { fontFamily: typography.editorial, fontSize: 21, lineHeight: 28, color: p.text };
  const rowLabel = { color: p.text, fontFamily: typography.ui, fontSize: 15, fontWeight: '600' as const };
  const rowSub = { color: p.muted, fontSize: 13, lineHeight: 18 };
  const linkRow = (
    icon: keyof typeof Ionicons.glyphMap,
    title: string,
    onPress: () => void,
    subtitle?: string,
  ) => (
    <Pressable
      accessibilityRole="button"
      style={({ pressed }) => [row, pressed && { opacity: 0.72 }]}
      onPress={onPress}
    >
      <View style={iconBox}>
        <Ionicons name={icon} size={19} color={p.accent} accessible={false} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={rowLabel}>{title}</Text>
        {subtitle ? <Text style={rowSub}>{subtitle}</Text> : null}
      </View>
      <Ionicons name="chevron-forward" size={18} color={p.muted} accessible={false} />
    </Pressable>
  );

  return (
    <View style={{ gap: 24, paddingTop: 6 }}>
      <View style={{ gap: 10 }}>
        <Text accessibilityRole="header" style={sectionTitle}>Visibilidade na comunidade</Text>
        <View style={card}>
          <TactileTopSheen isNight={p.night} />
          <View style={row}>
            <View style={iconBox}>
              <Ionicons
                name={profile.visible ? 'globe-outline' : 'lock-closed-outline'}
                size={19}
                color={p.accent}
                accessible={false}
              />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={rowLabel}>Perfil público</Text>
              <Text style={rowSub}>
                {profile.visible
                  ? 'Suas leituras são publicadas automaticamente'
                  : 'Suas leituras ficam visíveis apenas para você'}
              </Text>
            </View>
            <Switch
              accessibilityLabel="Perfil público"
              value={profile.visible}
              disabled={saving}
              trackColor={{ true: p.accent }}
              onValueChange={(value) => chooseProfile(value)}
            />
          </View>
          <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: p.border, marginHorizontal: 14 }} />
          <View style={{ paddingHorizontal: 14, paddingVertical: 14, gap: 12 }}>
            {visibilityItems.map((item) => (
              <View key={item.title} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12 }}>
                <Ionicons
                  name={item.icon}
                  size={17}
                  color={profile.visible ? p.accent : p.muted}
                  style={{ marginTop: 2 }}
                  accessible={false}
                />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={{ color: p.text, fontSize: 14, fontWeight: '600' }}>{item.title}</Text>
                  <Text style={rowSub}>{item.detail}</Text>
                </View>
              </View>
            ))}
          </View>
        </View>
      </View>

      {profile.visible && (
        <View style={card}>
          <TactileTopSheen isNight={p.night} />
          <View style={row} onLayout={event => setRowWidth(event.nativeEvent.layout.width)}>
            <View style={iconBox}>
              <Ionicons name="library-outline" size={19} color={p.accent} accessible={false} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={rowLabel}>Mostrar biblioteca</Text>
              <Text style={rowSub}>Inclui sua estante, capas escaneadas e progresso por livro</Text>
            </View>
            {libraryVisible ? (
              <Switch
                accessibilityLabel="Mostrar biblioteca"
                disabled={saving}
                value
                trackColor={{ true: p.accent }}
                onValueChange={() => void update({ library_visible: false })}
              />
            ) : libraryMenu(
              <View accessible accessibilityRole="button" accessibilityLabel="Mostrar biblioteca"
                accessibilityHint="Escolha qual biblioteca exibir" pointerEvents="none"
                style={{ minHeight: 44, justifyContent: 'center' }}>
                <Switch value={false} accessible={false} />
              </View>
            )}
          </View>
          {libraryVisible && (
            <>
              <View style={divider} />
              {libraryMenu(
                <View
                  accessible
                  accessibilityRole="button"
                  accessibilityLabel="Biblioteca exibida"
                  accessibilityValue={{ text: selection === 'favorites' ? 'Favoritos' : 'Padrão' }}
                  accessibilityState={{ disabled: saving }}
                  style={[row, { width: rowWidth }]}
                >
                  <View style={iconBox}>
                    <Ionicons name={selection === 'favorites' ? 'heart-outline' : 'book-outline'} size={19} color={p.accent} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={rowLabel}>{selection === 'favorites' ? 'Favoritos' : 'Padrão'}</Text>
                    <Text style={rowSub}>{selection === 'favorites' ? 'Só os livros marcados como favoritos' : mainName || 'Todo o acervo'}</Text>
                  </View>
                  {saving ? <ActivityIndicator color={p.accent} /> : <Ionicons name="chevron-expand" size={18} color={p.muted} />}
                </View>
              )}
            </>
          )}
        </View>
      )}

      <View style={{ gap: 10 }}>
        <Text accessibilityRole="header" style={sectionTitle}>Seu perfil</Text>
        <View style={card}>
          <TactileTopSheen isNight={p.night} />
          {linkRow('person-outline', 'Ver meu perfil', () => router.navigate('/(tabs)/profile'))}
          {profile.visible && (
            <>
              <View style={divider} />
              {linkRow('eye-outline', 'Ver como visitante', () => openCommunity('profile', account))}
              <View style={divider} />
              {linkRow('people-outline', 'Seguidores', () => openCommunity('visitors', account))}
            </>
          )}
        </View>
      </View>

      <View style={card}>
        <TactileTopSheen isNight={p.night} />
        {linkRow('ban-outline', 'Leitores bloqueados', () => openCommunity('blocked'))}
      </View>
    </View>
  );
}

function summarizeWrappedMetrics(wrapped: MonthlyWrappedData): string {
  const parts: string[] = [];
  if (wrapped.totalPages > 0) parts.push(`${wrapped.totalPages.toLocaleString('pt-BR')} págs`);
  if (wrapped.totalSeconds > 0) parts.push(formatReadingDuration(wrapped.totalSeconds));
  if (wrapped.completedBooks.length > 0) {
    parts.push(
      wrapped.completedBooks.length === 1
        ? '1 concluído'
        : `${wrapped.completedBooks.length} concluídos`,
    );
  }
  if (parts.length === 0 && wrapped.memoriesCount > 0) {
    parts.push(wrapped.memoriesCount === 1 ? '1 memória' : `${wrapped.memoriesCount} memórias`);
  }
  if (parts.length === 0 && wrapped.activeDaysCount > 0) {
    parts.push(
      wrapped.activeDaysCount === 1
        ? '1 dia ativo'
        : `${wrapped.activeDaysCount} dias ativos`,
    );
  }
  return parts.join(' · ') || 'Atividade registrada';
}

function CommunityWrappedsSection() {
  const p = useCommunityPalette();
  const books = useLibraryStore((state) => state.books);
  const sessions = useLibraryStore((state) => state.readingSessions);
  const profile = useLibraryStore((state) => state.profile);
  const readingDays = useLibraryStore((state) => state.readingDays);
  const legacyReadingDays = useLibraryStore((state) => state.legacyReadingDays);
  const readingHistoryVersion = useLibraryStore((state) => state.readingHistoryVersion);
  const availability = useMonthlyWrappedAvailability();

  const wrappedByMonth = useMemo(() => {
    const map = new Map<string, MonthlyWrappedData>();
    const input = {
      books,
      sessions,
      profile,
      readingDays,
      legacyReadingDays,
      readingHistoryVersion,
    };
    for (const monthKey of availability.availableMonths) {
      map.set(monthKey, computeMonthlyWrapped(input, monthKey));
    }
    return map;
  }, [
    availability.availableMonths,
    books,
    sessions,
    profile,
    readingDays,
    legacyReadingDays,
    readingHistoryVersion,
  ]);

  const yearGroups = useMemo(
    () => groupWrappedMonthsByYear(availability.availableMonths),
    [availability.availableMonths],
  );

  const openMonth = (monthKey: string) => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    router.push({ pathname: '/monthly-wrapped', params: { month: monthKey } });
  };

  if (yearGroups.length === 0) {
    return (
      <ReadingEmptyState
        isNight={p.night}
        emblemIcon="sparkles-outline"
        title="Seu primeiro Wrapped"
        description="Registre sessões, conclua livros ou salve memórias durante o mês. Todo dia 1º sua retrospectiva aparece aqui pronta para compartilhar."
        label="Ir para meus livros"
        icon="library-outline"
        onPress={() => router.navigate('/(tabs)/books')}
      />
    );
  }

  return (
    <View style={{ gap: 18 }}>
      {availability.showBanner ? (
        <MonthlyWrappedBanner
          monthKey={availability.previousMonthKey}
          isNight={p.night}
          isNew
          onDismiss={availability.dismissBanner}
        />
      ) : null}

      {yearGroups.map((group) => (
        <View key={group.year} style={{ gap: 8 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', paddingHorizontal: 2 }}>
            <Text accessibilityRole="header" style={{ fontFamily: typography.editorial, fontSize: 22, lineHeight: 28, color: p.text }}>
              {group.year}
            </Text>
            <Text style={{ fontSize: 12.5, color: p.muted, fontVariant: ['tabular-nums'] }}>
              {group.months.length === 1 ? '1 retrospectiva' : `${group.months.length} retrospectivas`}
            </Text>
          </View>

          <View
            style={[
              {
                backgroundColor: p.surface,
                borderRadius: radii.large,
              },
              tactileReliefStyle(p.night, { borderColor: p.border }),
            ]}
          >
            <TactileTopSheen isNight={p.night} />
            {group.months.map((monthKey, index) => {
              const wrapped = wrappedByMonth.get(monthKey);
              if (!wrapped) return null;
              const isNew =
                monthKey === availability.previousMonthKey &&
                availability.seenMonth !== monthKey;
              const featured = wrapped.featuredBook?.book;

              return (
                <Pressable
                  key={monthKey}
                  accessibilityRole="button"
                  accessibilityLabel={`Abrir Wrapped de ${wrapped.fullLabel}`}
                  onPress={() => openMonth(monthKey)}
                  style={({ pressed }) => [
                    {
                      flexDirection: 'row',
                      alignItems: 'center',
                      gap: 12,
                      paddingHorizontal: 14,
                      paddingVertical: 13,
                      borderTopWidth: index > 0 ? StyleSheet.hairlineWidth : 0,
                      borderTopColor: p.border,
                    },
                    pressed && { opacity: 0.72 },
                  ]}
                >
                  {featured ? (
                    <BookCover
                      bookId={featured.id}
                      color={featured.coverColor}
                      coverUrl={featured.coverUrl}
                      artwork={featured.artwork}
                      style={{
                        width: 38,
                        height: 54,
                        borderRadius: 5,
                      }}
                    />
                  ) : (
                    <View
                      style={{
                        width: 40,
                        height: 40,
                        borderRadius: radii.small,
                        backgroundColor: p.selection,
                        alignItems: 'center',
                        justifyContent: 'center',
                      }}
                    >
                      <Ionicons name="sparkles-outline" size={18} color={p.accent} accessible={false} />
                    </View>
                  )}

                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                      <Text style={{ fontFamily: typography.editorial, fontSize: 18, lineHeight: 23, color: p.text }}>
                        {wrapped.monthName}
                      </Text>
                      {isNew ? (
                        <View
                          style={{
                            paddingHorizontal: 7,
                            paddingVertical: 2,
                            borderRadius: radii.full,
                            backgroundColor: p.selection,
                          }}
                        >
                          <Text style={{ color: p.accent, fontSize: 10.5, fontWeight: '700' }}>Novo</Text>
                        </View>
                      ) : null}
                    </View>
                    <Text numberOfLines={1} style={{ fontSize: 12.5, fontWeight: '600', color: p.accent }}>
                      {wrapped.readingStatus.title}
                    </Text>
                    <Text numberOfLines={1} style={{ fontSize: 12.5, color: p.muted }}>
                      {summarizeWrappedMetrics(wrapped)}
                    </Text>
                  </View>

                  <Ionicons name="chevron-forward" size={17} color={p.muted} accessible={false} />
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}
