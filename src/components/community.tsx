import { useAppTheme } from '@/src/app-theme';
import { profileIsDark, profilePalette, visibleTheme, type ProfileTheme } from '@/src/profile-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { type Ref, useImperativeHandle, useCallback, useEffect, useRef, useState } from 'react';
import { MenuView, type MenuAction } from '@expo/ui/community/menu';
import { Image } from 'expo-image';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withSequence,
  withTiming,
  ReduceMotion,
} from 'react-native-reanimated';
import { hasPlusAccess } from '@/src/config/features';
import { ProfileCard, profileBadges } from './profile-avatar';
import { ActivityIndicator, AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLibraryStore } from '@/src/store/library-store';
import { type Person, type Post, social, useCommunity, postRoom } from '@/src/services/community';
import { catalogCover } from '@/src/services/shared-room-hub';
import { supabase } from '@/src/services/supabase';
import { radii, typography } from '@/src/theme';
import { formatReadingDuration } from '@/src/utils/reading-session';
import { feedTimestamp, hasCommonBook, reconcileFeed, type PublicBook } from '@/src/utils/community';
import { ReadingEmptyState } from './reading-empty-state';
import { CommunityAccess } from './community-access';
import { showAlert, showMenu } from './app-dialog';
import { BookCover } from './book-cover';
import { RatingStars } from './book-rating';
import { TactileCard, tactileReliefStyle } from './tactile-card';

export function useCommunityPalette() {
  const { isNight: night, reading } = useAppTheme();
  return { ...reading, night };
}
export function openCommunity(view: string, target?: string) {
  router.push({ pathname: '/community', params: { view, ...(target ? { target } : {}) } });
}
export function Action({
  label,
  icon,
  onPress,
  selected = false,
}: {
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  selected?: boolean;
}) {
  const p = useCommunityPalette();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={onPress}
      style={[styles.action, selected && { backgroundColor: p.selection }]}
    >
      {icon && <Ionicons name={icon} color={p.accent} size={19} />}
      <Text style={{ color: p.accent, fontWeight: '600', flexShrink: 1 }}>{label}</Text>
    </Pressable>
  );
}
// Let the native image cache serve hits. Only Storage receives session headers.
export function useCommunityImage(id: string, path?: string) {
  const account = useCommunity(state => state.account);
  const key = account + ':' + path;
  const [image, setImage] = useState<{ cacheKey: string; uri: string; headers?: Record<string, string> }>();
  const [retryKey, setRetryKey] = useState<string>();
  const retrying = retryKey === key;
  useEffect(() => {
    if (!account || !supabase || !path || !path.startsWith(id + '/') ||
        !/^[a-f0-9-]{36}\/[a-zA-Z0-9_-]+\.jpg$/.test(path)) return;
    let live = true;
    const client = supabase;
    const load = async () => {
      const base = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim();
      const apikey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim();
      if (!retrying && base && apikey) {
        const { data: { session } } = await client.auth.getSession();
        if (!live || session?.user.id !== account) return;
        setImage({
          cacheKey: key,
          uri: `${base}/storage/v1/object/authenticated/profile-avatars/${path}`,
          headers: { apikey, Authorization: 'Bearer ' + session.access_token },
        });
        return;
      }
      const { data } = await client.storage.from('profile-avatars').createSignedUrl(path, 300);
      if (live && data) setImage({ cacheKey: key, uri: data.signedUrl });
    };
    void load().catch(() => { if (live && !retrying) setRetryKey(key); });
    return () => { live = false; };
  }, [account, id, key, path, retrying]);
  const source = path?.startsWith('https://') ? { uri: path, cacheKey: key }
    : image?.cacheKey === key ? image : undefined;
  return { source, key, retry: () => setRetryKey(key) };
}

export function Identity({
  person,
  detail,
  heading = false,
  compact = false,
  edition = 'default',
  attribution,
}: {
  person: Person;
  detail?: string;
  heading?: boolean;
  compact?: boolean;
  edition?: ProfileTheme;
  attribution?: string;
}) {
  const p = useCommunityPalette();
  const showPlus = person.visible !== false && hasPlusAccess(person.isPlus === true);
  const { source, key, retry } = useCommunityImage(person.id, person.avatar);
  const palette = heading && edition ? profilePalette(edition) : undefined;
  const portraitView = (
    <View
      style={[
        styles.avatar,
        compact && { width: 36, height: 36, borderRadius: 18 },
        heading && { width: 72, height: 72, borderRadius: 36 },
        { backgroundColor: palette?.surface ?? p.selection, overflow: 'hidden' },
      ]}
    >
      <Text style={{ color: palette?.accent ?? p.accent, fontSize: heading ? 28 : 18 }}>{person.name.slice(0, 1)}</Text>
      {source && (
        <Image
          source={source}
          onError={retry}
          cachePolicy="memory-disk"
          recyclingKey={key}
          style={StyleSheet.absoluteFill}
        />
      )}
    </View>
  );
  const night = profileIsDark(edition ?? 'default', p.night);
  const { avatar, badge } = profileBadges(portraitView, showPlus, night, heading);
  if (heading)
    return (
      <ProfileCard
        isNight={night}
        name={person.name}
        username={person.handle}
        bio={person.bio}
        bioAttribution={attribution}
        avatar={avatar}
        plus={showPlus}
        edition={edition}
      />
    );
  return (
    <Pressable
      style={[styles.identity, compact && styles.feedIdentity]}
      onPress={() => openCommunity('profile', person.id)}
    >
      {avatar}
      <View style={{ flex: 1, gap: 3 }}>
        <Text
          accessibilityLabel={badge ? `${person.name}, Nookly+` : person.name}
          numberOfLines={2}
          style={{ fontWeight: '700', color: p.text, fontSize: 15 }}
        >
          {person.name}{badge}
        </Text>
        <Text style={{ color: p.muted, fontSize: 13 }}>
          {[person.handle ? '@' + person.handle : 'Perfil privado', person.handle && !person.visible && 'Privado', detail].filter(Boolean).join(' · ')}
        </Text>
      </View>
    </Pressable>
  );
}
export function savePublicBook(book: PublicBook, status: 'reading' | 'want-to-read') {
  const store = useLibraryStore.getState();
  if (hasCommonBook(store.books, book)) return;
  store.addCustomBook(
    {
      title: book.title,
      author: book.author,
      coverUrl: book.coverUrl,
      coverColor: book.coverColor,
      totalPages: book.totalPages,
      isbn: book.isbn,
      openLibraryWorkKey: book.openLibraryWorkKey,
    },
    undefined,
    status,
  );
  if (useLibraryStore.getState().books.length === store.books.length)
    showAlert('Livro não adicionado', 'Confira se essa edição já está na biblioteca.');
}

function SaveBookAction({ book }: { book: PublicBook }) {
  const p = useCommunityPalette();
  const found = useLibraryStore(state => hasCommonBook(state.books, book));
  return found ? (
    <Text style={{ color: p.muted, fontSize: 13 }}>Na sua biblioteca</Text>
  ) : (
    <Action label="Quero ler" icon="bookmark-outline" onPress={() => savePublicBook(book, 'want-to-read')} />
  );
}

export function BookRow({ book, activity }: { book: PublicBook; activity?: string }) {
  const { colors } = useAppTheme();
  const p = useCommunityPalette();
  const compact = Boolean(activity);
  return (
    <View style={[styles.identity, compact && styles.feedIdentity]}>
      <BookCover
        instant
        artwork={book.artwork}
        isbn={book.isbn}
        quality="thumbnail"
        coverUrl={catalogCover(book)}
        color={book.coverColor || colors.sage}
        style={{ width: compact ? 52 : 64, height: compact ? 78 : 94, borderRadius: 5, justifyContent: 'center' }}
      >
        <Text
          numberOfLines={4}
          style={{
            marginHorizontal: 6,
            backgroundColor: colors.paper,
            color: colors.ink,
            padding: 3,
            fontSize: 10,
            textAlign: 'center',
            fontFamily: typography.editorial,
          }}
        >
          {book.title}
        </Text>
      </BookCover>
      <View style={{ flex: 1, gap: 4 }}>
        {activity && <Text style={[styles.activity, { color: p.accent }]}>{activity}</Text>}
        <Text style={{ color: p.text, fontFamily: typography.ui, fontWeight: '700', fontSize: compact ? 15 : 16 }}>{book.title}</Text>
        {!!book.author && <Text style={{ color: p.muted, fontSize: compact ? 13 : 14 }}>{book.author}</Text>}
        {book.status && (
          <Text style={{ color: p.muted }}>
            {book.status === 'reading'
              ? 'Lendo · ' + book.currentPage + ' de ' + book.totalPages + ' páginas'
              : book.status === 'want-to-read'
                ? 'Quero ler'
                : 'Concluído'}
          </Text>
        )}
        {!compact && <SaveBookAction book={book} />}
      </View>
    </View>
  );
}
export function failure() {
  showAlert('Não foi possível concluir', 'Verifique a conexão e tente de novo.');
}

function ProfileAttachment({ post }: { post: Post }) {
  const { person } = post;
  const welcome = post.kind === 'welcome';
  const edition = welcome ? visibleTheme(post.profileTheme, person.isPlus === true) : 'default';
  const palette = profilePalette(edition);
  const title = welcome
    ? post.body.legacy ? `Boas-vindas, ${person.name}!` : `${person.name} entrou na comunidade!`
    : 'Ver cantinho';
  const p = useCommunityPalette();
  const dark = profileIsDark(edition, p.night);
  const accent = palette?.accent ?? p.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={welcome ? `${title} Abrir perfil` : `Ver cantinho de ${person.name} no perfil`}
      onPress={() => openCommunity('profile', person.id)}
      style={({ pressed }) => [
        styles.attachment,
        { backgroundColor: palette?.surface ?? p.selection, opacity: pressed ? 0.78 : 1 },
        tactileReliefStyle(dark, { borderColor: palette?.line ?? p.border, compact: true }),
      ]}
    >
      <Image
        source={welcome ? require('@/assets/onboarding/niko-welcome.webp') : require('@/assets/images/profile-share-art.webp')}
        contentFit="contain"
        style={styles.attachmentArt}
      />
      <Text
        style={{
          flex: 1,
          color: palette?.ink ?? p.text,
          fontFamily: typography.editorial,
          fontSize: welcome ? 19 : 21,
          lineHeight: welcome ? 24 : 26,
        }}
      >
        {title}
      </Text>
      <Ionicons name="arrow-forward" size={20} color={accent} accessible={false} />
    </Pressable>
  );
}

const menuIcons = {
  magnifyingglass: 'search-outline',
  globe: 'globe-outline',
  lock: 'lock-closed-outline',
  'person.crop.circle': 'person-circle-outline',
  house: 'home-outline',
  flag: 'flag-outline',
  nosign: 'ban-outline',
  trash: 'trash-outline',
} as const;
type SymbolName = keyof typeof menuIcons;
type Option = { text: string; icon: SymbolName; onPress: () => void; style?: string };
let androidIcons: Promise<Partial<Record<SymbolName, MenuAction['image']>>> | undefined;
function loadIcons() {
  return (androidIcons ??= Promise.all(
    Object.entries(menuIcons).map(async ([key, name]) => [key, await Ionicons.getImageSource(name, 24, 'black')]),
  ).then(Object.fromEntries));
}
function Options({ label, items, tint, night }: { night?: boolean; label: string; items: Option[]; tint?: string }) {
  const p = useCommunityPalette();
  const [icons, setIcons] = useState<Partial<Record<SymbolName, MenuAction['image']>>>({});
  useEffect(() => {
    if (Platform.OS === 'android')
      void loadIcons()
        .then(setIcons)
        .catch(() => {
          androidIcons = undefined;
        });
  }, []);
  return (
    <MenuView
      style={styles.icon}
      colorScheme={(night ?? p.night) ? 'dark' : 'light'}
      actions={items.map(({ text, style, icon }) => ({
        image: Platform.OS === 'android' ? (icons[icon] ?? undefined) : icon,
        imageColor: style === 'destructive' ? p.danger : undefined,
        id: text,
        title: text,
        attributes: { destructive: style === 'destructive' },
      }))}
      onPressAction={({ nativeEvent }) => items.find((x) => x.text === nativeEvent.event)?.onPress()}
    >
      <View accessible accessibilityLabel={label} accessibilityRole="button" style={styles.icon}>
        <Ionicons name="ellipsis-horizontal" size={21} color={tint ?? p.accent} />
      </View>
    </MenuView>
  );
}

export function Like({
  tint,
  liked,
  count,
  save,
}: {
  tint?: string;
  liked: boolean;
  count: number;
  save: (enabled: boolean) => Promise<void>;
}) {
  const { colors } = useAppTheme();
  const p = useCommunityPalette();
  const [pending, setPending] = useState<boolean>();
  const active = pending ?? liked;
  const total = count + Number(active) - Number(liked);
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const toggle = async () => {
    setPending(!liked);
    scale.set(
      withSequence(
        ReduceMotion.System,
        withTiming(liked ? 0.8 : 1.3, { duration: 110 }),
        withTiming(1, { duration: 165 }),
      ),
    );
    try {
      await save(!liked);
    } catch {
      failure();
    } finally {
      setPending(undefined);
    }
  };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      accessibilityLabel={active ? 'Descurtir' : 'Curtir'}
      accessibilityValue={{ text: String(total) }}
      disabled={pending !== undefined}
      onPress={toggle}
      style={{ flexDirection: 'row', gap: 6, alignItems: 'center', minHeight: 44, minWidth: 44 }}
    >
      <Animated.View style={style}>
        <Ionicons
          name={active ? 'heart' : 'heart-outline'}
          color={active ? colors.terracotta : tint ?? p.accent}
          size={21}
        />
      </Animated.View>
      <Text style={{ color: tint ?? p.accent, fontVariant: ['tabular-nums'] }}>{total}</Text>
    </Pressable>
  );
}

function moderation(target: string, reload: () => void, post?: string): Option[] {
  const report = (reason: string) =>
    void social('report', { target, post, reason })
      .then(() => {
        reload();
        showAlert('Denúncia enviada', 'Vamos analisar sua denúncia.');
      })
      .catch(failure);
  return [
    {
      text: 'Denunciar',
      icon: 'flag',
      onPress: () =>
        showMenu(
          'Motivo da denúncia',
          ['Spam', 'Assédio', 'Conteúdo inadequado', 'Outro'].map((reason) => ({
            text: reason,
            onPress: () => report(reason),
          })),
        ),
    },
    {
      text: 'Bloquear',
      icon: 'nosign',
      style: 'destructive',
      onPress: () =>
        showAlert(
          'Bloquear leitor?',
          'Vocês deixarão de se ver no app. Links públicos continuam acessíveis na web.',
          [
            { text: 'Cancelar', style: 'cancel' },
            {
              text: 'Bloquear',
              style: 'destructive',
              onPress: () => void social('block', { target, enabled: true }).then(reload).catch(failure),
            },
          ],
        ),
    },
  ];
}
function PostOptions({ own, post, refresh }: { own: boolean; post: Post; refresh: () => void }) {
  return (
    <Options
      label="Opções da publicação"
      items={
        own
          ? [
              {
                text: 'Remover do feed',
                icon: 'trash',
                style: 'destructive',
                onPress: () =>
                  showAlert('Remover do feed?', 'Seu histórico pessoal será mantido.', [
                    { text: 'Cancelar', style: 'cancel' },
                    {
                      text: 'Remover',
                      style: 'destructive',
                      onPress: () => void social('remove', { post: post.id }).then(refresh).catch(failure),
                    },
                  ]),
              },
            ]
          : moderation(post.person.id, refresh, post.id)
      }
    />
  );
}

export function ReaderOptions({ id, tint, night }: { id: string; tint?: string; night: boolean }) {
  return <Options night={night} tint={tint} label="Opções do leitor" items={moderation(id, () => router.back())} />;
}
function shareRoom(onRefresh: () => void) {
  showAlert('Compartilhar cantinho?', 'Seu cantinho aparecerá no feed da comunidade.', [
    { text: 'Cancelar', style: 'cancel' },
    { text: 'Publicar', onPress: () => void postRoom().then(onRefresh).catch(failure) },
  ]);
}
export function CommunityTools({ onRefresh }: { onRefresh: () => void }) {
  const profile = useCommunity((s) => s.profile);
  const p = useCommunityPalette();
  if (!profile?.chosen) return null;
  const options: Option[] = [
    { text: 'Buscar leitores', icon: 'magnifyingglass', onPress: () => openCommunity('search') },
    {
      text: profile.visible ? 'Perfil público · Privacidade' : 'Perfil privado · Privacidade',
      icon: profile.visible ? 'globe' : 'lock',
      onPress: () => openCommunity('settings'),
    },
  ];
  if (profile.visible)
    options.push({ text: 'Compartilhar cantinho', icon: 'house', onPress: () => shareRoom(onRefresh) });
  return (
    <View style={{ flexDirection: 'row' }}>
      <Pressable
        accessibilityLabel="Notificações"
        accessibilityRole="button"
        onPress={() => openCommunity('notifications')}
        style={({ pressed }) => [styles.icon, pressed && { opacity: 0.6 }]}
      >
        <Ionicons name="notifications-outline" size={21} color={p.accent} />
      </Pressable>
      <Options label="Opções da comunidade" items={options} />
    </View>
  );
}

function sessionSummary(pages?: number, seconds?: number) {
  const progress = pages != null && (pages > 0 || !seconds)
    ? `${pages} ${pages === 1 ? 'página' : 'páginas'}`
    : undefined;
  return ['Sessão de leitura', progress, seconds ? formatReadingDuration(seconds) : undefined].filter(Boolean).join(' · ');
}

export type FeedCache = { scope: string; posts: Post[]; more: boolean; news: boolean };

export function CommunityFeed({ following, ref, scope, cache, onChange }: {
  following: boolean;
  ref: Ref<() => Promise<void>>;
  scope: string;
  cache?: FeedCache;
  onChange: (next: FeedCache) => void;
}) {
  const p = useCommunityPalette();
  const { profile, account, pending } = useCommunity();
  const posts = cache?.posts ?? [];
  const latestCache = useRef(cache);
  const update = useCallback((next: FeedCache) => {
    latestCache.current = next;
    onChange(next);
  }, [onChange]);
  const [busy, setBusy] = useState(!cache);
  const [error, setError] = useState(false);
  const more = cache?.more;
  const request = useRef(0);
  const loading = useRef(false);

  const load = useCallback(async (last?: Post) => {
    if (!profile?.chosen || !account) return;
    const current = ++request.current;
    loading.current = true;
    setBusy(!latestCache.current || !!last);
    setError(false);
    try {
      const rows = await social<Post[]>('feed', {
        following, welcomes: true, before: last?.created, cursor: last?.id,
      }, account);
      if (current !== request.current) return;
      const previous = latestCache.current;
      update({
        scope,
        posts: last && previous ? [...previous.posts, ...rows] : rows,
        more: rows.length === 20,
        news: !!last && !!previous?.news,
      });
    } catch {
      if (current === request.current) setError(true);
    } finally {
      if (current === request.current) {
        loading.current = false;
        setBusy(false);
      }
    }
  }, [following, profile?.chosen, account, scope, update]);

  useFocusEffect(useCallback(() => {
    if (!profile?.chosen || !account) return;
    let checking = false;
    const check = async () => {
      if (AppState.currentState !== 'active' || checking || loading.current) return;
      const page = latestCache.current;
      if (!page) return load();
      const current = request.current;
      checking = true;
      try {
        const ids = page.posts.map(post => post.id);
        const { latest, hidden } = await social<{ latest: string | null; hidden: string[] }>(
          'feed_check', { following, ids }, account,
        );
        if (current !== request.current) return;
        const existing = latestCache.current;
        if (!existing) return;
        const next = reconcileFeed(existing.posts, latest, hidden);
        if (!hidden.length && next.news === existing.news) return;
        update({ ...existing, ...next, more: !!latest && existing.more });
        if (!next.posts.length && latest) return load();
      } catch {
        // A failed background check should not interrupt reading.
      } finally {
        checking = false;
      }
    };
    setBusy(false);
    void check();
    const timer = setInterval(check, 45000);
    const sub = AppState.addEventListener('change', state => {
      if (state === 'active') void check();
    });
    return () => {
      request.current++;
      loading.current = false;
      clearInterval(timer);
      sub.remove();
    };
  }, [account, following, load, update, profile?.chosen]));
  useImperativeHandle(ref, () => () => load(), [load]);
  const refresh = () => void load();
  if (!account)
    return (
      <ReadingEmptyState
        isNight={p.night}
        artwork={require('@/assets/onboarding/niko-reading.webp')}
        title="Conheça outros leitores"
        description="Visite cantinhos, descubra livros e acompanhe as leituras de quem você segue."
        label="Entrar na comunidade"
        icon="people-outline"
        onPress={() => router.push('/account')}
      />
    );
  if (!profile?.chosen)
    return (
      <View style={styles.section}>
        <CommunityAccess night={p.night} />
      </View>
    );
  return (
    <View style={[styles.section, { paddingTop: 14 }]}>
      {pending && (
        <Text style={{ color: p.muted }}>Publicação pendente. Vamos tentar novamente ao reconectar.</Text>
      )}
      {!busy && !error && !posts.length && (
        <ReadingEmptyState
          isNight={p.night}
          artwork={
            following
              ? require('@/assets/onboarding/niko-reading.webp')
              : require('@/assets/onboarding/niko-room-cozy.webp')
          }
          title={following ? 'Nenhuma novidade' : 'Ainda não há publicações'}
          description={
            following
              ? 'Siga leitores para acompanhar o que estão lendo e conhecer seus cantinhos.'
              : profile.visible
                ? 'Convide outros leitores para conhecer seu cantinho e explorar sua biblioteca.'
                : 'Visite bibliotecas de outros leitores e descubra quais livros vocês têm em comum.'
          }
          label={!following && profile.visible ? 'Compartilhar cantinho' : 'Encontrar leitores'}
          icon={!following && profile.visible ? 'home-outline' : 'search-outline'}
          onPress={() => (!following && profile.visible ? shareRoom(refresh) : openCommunity('search'))}
        />
      )}
      {posts.map((post, index) => {
        const { person, body } = post;
        const own = person.id === account;
        const activity = post.kind === 'session' ? sessionSummary(body.pages, body.seconds)
          : post.kind === 'start' ? 'Começou a ler'
          : post.kind === 'completion' ? 'Terminou de ler' : undefined;
        return (
          <View
            key={post.id}
            style={[
              styles.post,
              index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: p.border, paddingTop: 16 },
            ]}
          >
            <View style={[styles.row, { flexWrap: 'nowrap' }]}>
              <Identity compact person={person} detail={post.kind === 'welcome' && body.legacy ? undefined : feedTimestamp(post.created)} />
              <PostOptions own={own} post={post} refresh={refresh} />
            </View>
            {activity && body.book ? (
              <TactileCard
                compact
                isNight={p.night}
                backgroundColor={p.surface}
                borderColor={p.border}
                radius={16}
                style={styles.bookCard}
              >
                <BookRow activity={activity} book={body.book} />
              </TactileCard>
            ) : activity ? (
              <Text style={[styles.activity, { color: p.accent }]}>{activity}</Text>
            ) : (
              <ProfileAttachment post={post} />
            )}
            {!!body.rating && <RatingStars rating={body.rating} size={18} color={p.accent} />}
            {!!body.review && <Text style={{ color: p.text, lineHeight: 22 }}>{body.review}</Text>}
            <View style={styles.row}>
              <Like
                liked={post.liked}
                count={post.likes}
                save={async (enabled) => {
                  await social('like', { post: post.id, enabled });
                  const page = latestCache.current;
                  if (!page) return;
                  update({
                    ...page,
                    posts: page.posts.map(v => v.id === post.id && v.liked !== enabled
                      ? { ...v, liked: enabled, likes: v.likes + (enabled ? 1 : -1) }
                      : v),
                  });
                }}
              />
              {activity && body.book && <SaveBookAction book={body.book} />}
            </View>
          </View>
        );
      })}
      {busy ? (
        <ActivityIndicator color={p.accent} />
      ) : error ? (
        <Action label="Não foi possível carregar. Tentar de novo" onPress={refresh} />
      ) : more ? (
        <Action label="Ver mais" onPress={() => void load(posts.at(-1))} />
      ) : null}
    </View>
  );
}
const styles = StyleSheet.create({
  attachment: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingLeft: 10,
    paddingRight: 16,
    paddingVertical: 8,
    borderRadius: 20,
  },
  attachmentArt: {
    width: '30%',
    minWidth: 76,
    maxWidth: 96,
    height: 82,
  },
  bookCard: { paddingHorizontal: 12, paddingVertical: 9 },
  feedIdentity: { minHeight: 44, paddingVertical: 2, gap: 10 },
  activity: { fontFamily: typography.ui, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  section: { gap: 8 },
  icon: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  identity: { flexDirection: 'row', alignItems: 'center', gap: 12, flexShrink: 1, paddingVertical: 6 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 4 },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    minHeight: 44,
    paddingHorizontal: 6,
    borderRadius: radii.medium,
    alignSelf: 'flex-start',
  },
  avatar: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center' },
  post: { gap: 8 },
});
