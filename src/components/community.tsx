import { NooklyWatermark } from '@/src/components/nookly-watermark';
import { SessionThemes, sessionTheme, useSessionColors } from './session-themes';
import { hexToRgba, sessionCardPalette } from '@/src/utils/book-details-palette';
import { useBookCoverUri } from './use-book-cover-uri';
import type { Book } from '@/src/types/book';
import { useAppTheme } from '@/src/app-theme';
import { profileIsDark, profilePalette, visibleTheme, type ProfileTheme } from '@/src/profile-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { type ReactNode, type Ref, useImperativeHandle, useCallback, useEffect, useRef, useState } from 'react';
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
import { ActivityIndicator, AppState, Platform, Pressable, Switch, StyleSheet, Text, View } from 'react-native';
import { useLibraryStore } from '@/src/store/library-store';
import { type Person, type Post, social, useCommunity, postRoom, sharedBook } from '@/src/services/community';
import { catalogCover } from '@/src/services/shared-room-hub';
import { supabase } from '@/src/services/supabase';
import { radii, typography } from '@/src/theme';
import { formatReadingDuration } from '@/src/utils/reading-session';
import { feedTimestamp, visitorArtwork, sharedSessionFields, sessionProgress, type SessionProgress, type SessionSharing, type SessionTone, hasCommonBook, reconcileFeed, type PublicBook } from '@/src/utils/community';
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
        followsYou={person.followsYou}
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

type CardPalette = ReturnType<typeof useCommunityPalette>;

export function BookRow({ book, activity, local = false, palette, illustrated, exporting }: { exporting?: boolean; illustrated?: boolean; palette?: CardPalette; book: PublicBook; activity?: ReactNode; local?: boolean }) {
  const { colors } = useAppTheme();
  const base = useCommunityPalette();
  const p = palette ?? base;
  const compact = Boolean(activity);
  return (
    <View style={[styles.identity, compact && styles.feedIdentity]}>
      <BookCover
        instant
        artwork={book.artwork}
        isbn={book.isbn}
        quality={compact ? "shelf" : "thumbnail"}
        coverUrl={local ? book.coverUrl : catalogCover(book)}
        color={book.coverColor || colors.sage}
        style={{ width: exporting ? 80 : compact ? 68 : 64, height: exporting ? 120 : compact ? 102 : 94, borderRadius: 5, justifyContent: 'center' }}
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
        {activity && <Text allowFontScaling={!exporting} style={[styles.activity, { color: p.accent }]}>{activity}</Text>}
        <Text allowFontScaling={!exporting} numberOfLines={compact ? 2 : undefined} accessibilityLabel={book.title}
          style={[{ color: p.text, fontFamily: typography.ui, fontWeight: '700', fontSize: compact ? 17 : 16 },
            illustrated && styles.editionTitle]}>{book.title}</Text>
        {!!book.author && <Text allowFontScaling={!exporting} numberOfLines={compact ? 1 : undefined} style={{ color: p.muted, fontSize: compact ? 13 : 14 }}>{book.author}</Text>}
        {!local && book.status && (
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
function ReadingOpinion({ rating, review, favorite, local, palette, exporting, fullReview }: {
  fullReview?: boolean;
  exporting?: boolean;
  palette?: CardPalette;
  rating?: number; review?: string; favorite?: boolean; local?: boolean;
}) {
  const base = useCommunityPalette();
  const p = palette ?? base;
  const [long, setLong] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const text = review?.trim();
  if (!rating && !text && !favorite) return null;
  return (
    <View style={[styles.opinion, { borderTopColor: p.border }]}>
      {(!!rating || favorite) && (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', gap: 8 }}>
          {!!rating && <RatingStars rating={rating} size={15} color={p.accent} />}
          {favorite && (
            <View style={[styles.favorite, { backgroundColor: p.selection }]}>
              <Ionicons name="heart" size={12} color={p.accent} />
              <Text style={{ color: p.accent, fontWeight: '600', fontSize: 12 }}>Favoritado pelo autor</Text>
            </View>
          )}
        </View>
      )}
      {!!text && (
        <Text allowFontScaling={!exporting} style={[styles.quote, { color: p.text }]}
          numberOfLines={!fullReview && (local || (long && !expanded)) ? 3 : undefined}
          onTextLayout={local || long ? undefined : event => {
            if (event.nativeEvent.lines.length > 3) setLong(true);
          }}>
          “{text}”
        </Text>
      )}
      {!local && long && (
        <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
          style={({ pressed }) => [styles.action, pressed && { opacity: 0.65 }]}
          onPress={() => setExpanded(value => !value)}>
          <Text style={[styles.activity, { color: p.accent }]}>{expanded ? 'Mostrar menos' : 'Ler mais'}</Text>
        </Pressable>
      )}
    </View>
  );
}

export function ActivityBookCard({ book, activity, local, rating, review, favorite, sessionName, sessionColor, sessionAccent, sessionTone, exporting, communitySession, fullReview }: {
  fullReview?: boolean;
  communitySession?: boolean;
  exporting?: boolean;
  book: PublicBook; sessionName?: string; sessionColor?: string; sessionAccent?: string; sessionTone?: SessionTone; activity: ReactNode; local?: boolean; rating?: number; review?: string; favorite?: boolean;
}) {
  const p = useCommunityPalette();
  const theme = sessionTheme(sessionTone);
  const tint = sessionCardPalette(sessionColor, sessionAccent);
  const cover = useBookCoverUri(tint ? { artwork: book.artwork, coverUrl: catalogCover(book) } : undefined);
  const palette = tint ? { ...p, text: tint.text, muted: tint.muted, accent: tint.accent,
    selection: tint.surfaceStrong, border: tint.border } : theme ? { ...theme.reading, night: theme.isNight } : p;
  return (
    <TactileCard compact radius={16} isNight={tint?.isDark ?? palette.night}
      style={[styles.bookCard, exporting && styles.exportCard, tint && {
        experimental_backgroundImage: `linear-gradient(115deg, ${tint.background}, ${tint.surface} 52%, ${tint.end})`,
      }]}
      backgroundColor={tint?.surface ?? palette.surface} borderColor={palette.border}>
      {tint && cover && (
        <View pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Image source={cover} recyclingKey={cover} accessible={false} contentFit="cover"
            contentPosition="center" blurRadius={3} style={styles.coverCrop} />
          <View style={[StyleSheet.absoluteFill, {
            experimental_backgroundImage: `linear-gradient(90deg, ${tint.background} 0%, ${tint.surface} 46%, ${hexToRgba(tint.surface, 0.94)} 62%, ${hexToRgba(tint.surface, 0.72)} 78%, ${hexToRgba(tint.end, 0.12)} 100%)`,
          }]} />
          <View style={[StyleSheet.absoluteFill, {
            experimental_backgroundImage: `linear-gradient(180deg, ${hexToRgba(tint.surface, 0)} 50%, ${hexToRgba(tint.surface, 0.92)} 100%)`,
          }]} />
        </View>
      )}
      <View style={cover ? styles.illustratedRow : undefined}>
        {!!sessionName && (
          <Text allowFontScaling={!exporting} numberOfLines={exporting ? 1 : undefined}
            style={[styles.sessionName, { color: palette.text }]}>{sessionName}</Text>
        )}
        <BookRow exporting={exporting} illustrated={!!tint || exporting || communitySession} palette={palette} activity={activity} book={book} local={local} />
      </View>
      <ReadingOpinion fullReview={fullReview} exporting={exporting} palette={palette} key={review} rating={rating} review={review} favorite={favorite} local={local} />
      {(exporting || communitySession) && (
        <NooklyWatermark color={palette.text} mutedColor={palette.muted} size={exporting ? 12 : 10}
          showDomain={exporting} style={exporting ? undefined : styles.feedWatermark} />
      )}
    </TactileCard>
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

export function sessionSummary(pages?: SessionProgress, seconds?: number, endingPercent?: number) {
  const value = typeof pages === 'number' ? sessionProgress(pages, endingPercent) : pages;
  const progress = typeof value === 'string' && /^(100|[0-9]{1,2})%$/.test(value)
    ? `${value} do livro`
    : typeof pages === 'number' && (pages > 0 || !seconds)
    ? `${pages} ${pages === 1 ? 'página' : 'páginas'}`
    : undefined;
  return (
    <>
      {!!seconds && (
        <Text style={styles.sessionTime}>
          <Ionicons name="time-outline" size={14} /> {formatReadingDuration(seconds)}{'  '}
        </Text>
      )}
      {progress ?? (seconds ? 'de leitura' : 'Sessão de leitura')}
    </>
  );
}

export function useSessionSharing(book: Book | undefined, id?: string) {
  const profile = useCommunity(state => state.profile);
  const period = profile?.chosen && profile.visible ? profile.period : undefined;
  const [draft, setDraft] = useState<SessionSharing & { id?: string }>({});
  const choice = draft.id === id && draft.period === period ? draft : {};
  const colors = useSessionColors(choice.publish ? book : undefined);
  return [{ ...choice, ...colors }, (next: SessionSharing) => setDraft({ ...next, period, id })] as const;
}

export function SessionPreview({ book, name, description, pages, seconds, endingPercent, choice, onChange }: {
  book: Book; name: string; description: string; pages: number; seconds?: number; endingPercent?: number;
  choice: SessionSharing; onChange: (value: SessionSharing) => void;
}) {
  const profile = useCommunity(state => state.profile);
  const p = useCommunityPalette();
  const coverUri = useBookCoverUri(book);
  if (!profile?.visible || !profile.chosen) return null;
  const fields = sharedSessionFields({ name, description }, choice, profile.period);
  return (
    <View style={{ gap: 14, marginTop: 16 }}>
      <View style={styles.row}>
        <Text style={{ flex: 1, color: p.text, fontFamily: typography.editorial, fontSize: 20 }}>Publicar na comunidade</Text>
        <Switch accessibilityLabel="Publicar na comunidade" value={!!fields} trackColor={{ true: p.accent }}
          onValueChange={publish => onChange({ publish })} />
      </View>
      {fields && (
        <>
          <SessionThemes community selected={choice.tone ?? 'default'} color={choice.color} coverUri={coverUri}
            onSelect={tone => onChange({ ...choice, tone })} />
          {!!name.trim() && (
            <Pressable accessibilityRole="switch" accessibilityState={{ checked: !!choice.name }}
              accessibilityLabel="Incluir nome da sessão" onPress={() => onChange({ ...choice, name: !choice.name })}
              style={({ pressed }) => [styles.includeName, { opacity: pressed ? 0.65 : 1 }]}>
              <Text style={[styles.nameLabel, { color: p.text }]}>Incluir nome da sessão</Text>
              <View pointerEvents="none" style={styles.nameSwitch}>
                <Switch accessible={false} value={!!choice.name} trackColor={{ true: p.accent }} />
              </View>
            </Pressable>
          )}
          <ActivityBookCard communitySession book={{ ...sharedBook(book), artwork: book.artwork }} activity={sessionSummary(pages, seconds, endingPercent)}
            sessionName={fields.sessionName} review={fields.sessionNote} sessionTone={fields.sessionTone} sessionColor={fields.sessionColor} sessionAccent={fields.sessionAccent} />
          {!!fields.sessionNote && <Text style={{ color: p.muted, fontSize: 13 }}>Sua impressão será publicada com a sessão.</Text>}
        </>
      )}
    </View>
  );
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
  const books = useLibraryStore(state => state.books);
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
          : post.kind === 'book' ? 'Quer ler'
          : post.kind === 'start' ? 'Lendo'
          : post.kind === 'completion' ? 'Terminou de ler' : undefined;
        return (
          <View
            key={post.id}
            style={[
              styles.post,
              index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderColor: p.border, paddingTop: 16 },
            ]}
          >
            <View style={[styles.row, { flexWrap: 'nowrap', marginBottom: 8 }]}>
              <Identity compact person={person} detail={post.kind === 'welcome' && body.legacy ? undefined : feedTimestamp(post.created)} />
              <PostOptions own={own} post={post} refresh={refresh} />
            </View>
            {activity && body.book ? (
              <ActivityBookCard communitySession={post.kind === 'session' || !!body.sessionId} activity={activity} rating={body.rating} favorite={body.favorite}
                book={{ ...body.book, artwork: own
                  ? books.find(book => book.id === body.book?.id)?.artwork
                  : visitorArtwork(person.id, { cover: post.coverVersion }) }}
                sessionTone={body.cardStyle ? body.cardStyle.sessionTone : body.sessionTone}
                sessionColor={body.cardStyle ? body.cardStyle.sessionColor : body.sessionColor}
                sessionAccent={body.cardStyle ? body.cardStyle.sessionAccent : body.sessionAccent}
                sessionName={post.kind === 'completion' && body.sessionNote
                  ? [body.sessionName, body.sessionNote].filter(Boolean).join('\n') : body.sessionName}
                review={post.kind === 'session' ? body.sessionNote : body.review} />
            ) : activity ? (
              <>
                <Text style={[styles.activity, { color: p.accent }]}>{activity}</Text>
                <ReadingOpinion rating={body.rating} review={body.review} />
              </>
            ) : (
              <ProfileAttachment post={post} />
            )}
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
  opinion: { marginTop: 9, paddingTop: 10, paddingBottom: 3, gap: 8, borderTopWidth: StyleSheet.hairlineWidth },
  quote: { fontFamily: typography.editorial, fontSize: 14, lineHeight: 21, paddingHorizontal: 6, textAlign: 'center' },
  includeName: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 },
  nameLabel: { flex: 1, fontFamily: typography.ui, fontSize: 15, lineHeight: 21, includeFontPadding: false },
  nameSwitch: { height: 44, justifyContent: 'center' },
  sessionName: { fontFamily: typography.ui, fontWeight: '600', fontSize: 14, lineHeight: 20, marginBottom: 8 },
  favorite: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4, paddingHorizontal: 8, borderRadius: 12 },
  sessionTime: { fontSize: 15, fontWeight: '700', fontVariant: ['tabular-nums'] },
  illustratedRow: { paddingRight: '12%' },
  coverCrop: { position: 'absolute', right: '-8%', top: '-12%', bottom: '-12%', width: '66%' },
  editionTitle: { fontFamily: typography.editorial, fontWeight: '400', fontSize: 18, lineHeight: 23 },
  bookCard: { paddingHorizontal: 12, paddingVertical: 11 },
  feedWatermark: { alignSelf: 'flex-end', marginTop: 4 },
  exportCard: { flex: 1, paddingHorizontal: 16, paddingVertical: 12, justifyContent: 'space-between' },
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
