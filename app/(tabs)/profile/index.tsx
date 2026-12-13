import { DiscoveryTip } from '@/src/components/onboarding-tour';
import { StickerRewardsLink } from '@/src/components/sticker-picker';
import { PROFILE_METRIC_TONES, ProfileShareSheet } from '@/src/components/profile-share-sheet';
import { useMonthlyWrappedAvailability } from '@/src/hooks/use-monthly-wrapped-banner';
import { useOpenPlus } from '@/src/components/plus-cta';
import { useCollectionPurchases } from '@/src/services/collection-access';
import { hasPlusAccess } from '@/src/config/features';
import * as ImagePicker from 'expo-image-picker';
import { showAlert } from '@/src/components/app-dialog';
import { prepareAvatar } from '@/src/services/profile-avatar';
import { AuthActions } from '@/src/components/auth-actions';
import { BookCover } from '@/src/components/book-cover';
import { BookshelfPlank } from '@/src/components/bookshelf-plank';
import { useBookCoverUri } from '@/src/components/use-book-cover-uri';
import { LibrarySheet } from '@/src/components/library-sheet';
import { useAuth } from '@/src/providers/auth-provider';
import { profileBadges, ProfileCard, ProfileAvatar, useProfilePhoto } from '@/src/components/profile-avatar';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { useRef, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { resolveAmbience } from '@/src/types/ambience';
import { bookThickness } from '@/src/types/book-artwork';
import type { Book } from '@/src/types/book';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, colors, darkTheme, radii, typography } from '@/src/theme';

type PhotoField = 'avatar' | 'banner';

export default function ProfileScreen() {
  const plus = useCollectionPurchases(state => hasPlusAccess(state.plus));
  const openPlus = useOpenPlus('favorites');
  const books = useLibraryStore((state) => state.books);
  const favoriteBookIds = useLibraryStore((state) => state.favoriteBookIds);
  const toggleFavoriteBook = useLibraryStore((state) => state.toggleFavoriteBook);
  const favoriteBooks = favoriteBookIds.flatMap((id) => books.find((book) => book.id === id) ?? []);
  const [favoritePickerOpen, setFavoritePickerOpen] = useState(false);
  const profile = useLibraryStore((state) => state.profile);
  const { username, user, isLoading } = useAuth();
  const avatarPhoto = useProfilePhoto(profile.avatar);
  const banner = useProfilePhoto(profile.banner);
  const [photoSheet, setPhotoSheet] = useState<PhotoField>();
  const [photoViewer, setPhotoViewer] = useState<PhotoField>();
  const [photoBusy, setPhotoBusy] = useState<PhotoField>();
  const [shareSheetOpen, setShareSheetOpen] = useState(false);
  const pendingPhotoAction = useRef<{ type: 'pick' | 'view' | 'remove'; field: PhotoField } | undefined>(undefined);

  const openPhoto = (field: PhotoField) => {
    if (photoBusy || isLoading) return;
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    pendingPhotoAction.current = undefined;
    setPhotoSheet(field);
  };

  const triggerPhotoAction = (type: 'pick' | 'view' | 'remove', field: PhotoField) => {
    pendingPhotoAction.current = { type, field };
    if (type === 'pick') setPhotoBusy(field);
    setPhotoSheet(undefined);
  };

  const runPendingPhotoAction = async () => {
    const action = pendingPhotoAction.current;
    pendingPhotoAction.current = undefined;
    if (!action) return;
    const { type, field } = action;
    const photo = useLibraryStore.getState().profile[field];

    if (type === 'view') {
      setPhotoViewer(field);
      return;
    }

    if (type === 'remove') {
      if (!photo || photo.source === 'none') return;
      useLibraryStore.getState().updateProfile({
        [field]: {
          source: 'none',
          version: String(Date.now()),
          previousPath: photo.storagePath ?? photo.previousPath,
          pending: Boolean(user),
        },
      });
      return;
    }

    setPhotoBusy(field);
    const scope = useLibraryStore.persist.getOptions().name;
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: field === 'avatar' ? [1, 1] : [3, 1],
      });
      if (result.canceled || scope !== useLibraryStore.persist.getOptions().name) return;
      const next = await prepareAvatar(result.assets[0].uri, user?.id ?? 'guest', photo, undefined, field === 'avatar' ? 512 : 1280);
      if (scope === useLibraryStore.persist.getOptions().name) {
        useLibraryStore.getState().updateProfile({ [field]: next });
      }
    } catch {
      showAlert('Não foi possível trocar a imagem', 'Tente escolher a imagem novamente.');
    } finally {
      setPhotoBusy(undefined);
    }
  };

  const ambienceMode = useLibraryStore((state) => state.ambienceMode);
  const completedBooks = books.filter((book) => book.status === 'completed').length;
  const totalPagesRead = books.reduce((sum, book) => sum + book.currentPage, 0);
  const noteCount = books.reduce((sum, book) => sum + (book.readingEntries?.length ?? 0), 0);
  const isNight = resolveAmbience(ambienceMode) === 'night';
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const selection = isNight ? darkTheme.selection : colors.sageSoft;
  const surface = isNight ? darkTheme.surface : colors.paper;
  const softSurface = isNight ? darkTheme.surfaceElevated : colors.softFill;
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const line = isNight ? darkTheme.border : colors.line;
  const wrappedAvailability = useMonthlyWrappedAvailability();
  const hasNewWrapped = Boolean(
    wrappedAvailability.hasPreviousMonthWrapped &&
      wrappedAvailability.seenMonth !== wrappedAvailability.previousMonthKey,
  );

  const handleOpenShare = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setShareSheetOpen(true);
  };

  const activePhotoField = photoSheet ?? 'avatar';
  const activePhoto = profile[activePhotoField];
  const activePhotoUri = activePhotoField === 'avatar' ? avatarPhoto.uri : banner.uri;
  const canRemoveActivePhoto = Boolean(activePhoto && activePhoto.source !== 'none');

  const { avatar, badge } = profileBadges(
    <ProfileAvatar avatar={profile.avatar} name={profile.name} fallbackColor={selection} fallbackTextColor={accent} />,
    plus,
    isNight,
  );

  return (
    <>
      <ProfilePage isNight={isNight} pages={totalPagesRead} completed={completedBooks} count={books.length}
        secondaryCount={noteCount} favorites={favoriteBooks} onRemove={toggleFavoriteBook} onAction={handleOpenShare}
        onBook={book => book ? router.navigate({ pathname: '/book-progress', params: { bookId: book.id } })
          : plus ? setFavoritePickerOpen(true) : openPlus()}
        hero={<>
          <Pressable accessibilityRole="button" accessibilityLabel="Opções do banner" onPress={() => openPhoto('banner')} style={StyleSheet.absoluteFill}>
            {banner.uri && <Image source={{ uri: banner.uri }} onError={banner.onError} contentFit="cover" style={StyleSheet.absoluteFill} />}
          </Pressable>
          <View pointerEvents="box-none" style={styles.heroHeading}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={banner.uri ? 'Editar capa do perfil' : 'Adicionar capa do perfil'}
              accessibilityState={{ busy: photoBusy === 'banner', disabled: Boolean(photoBusy) }}
              disabled={Boolean(photoBusy)}
              onPress={() => openPhoto('banner')}
              style={({ pressed }) => [
                styles.bannerBadge,
                { backgroundColor: surface, borderColor: line },
                pressed && styles.pressed,
              ]}
            >
              {photoBusy === 'banner' ? (
                <>
                  <ActivityIndicator size="small" color={accent} />
                  <Text style={[styles.bannerBadgeLabel, { color: accent }]}>Abrindo…</Text>
                </>
              ) : (
                <>
                  <Ionicons name="camera-outline" size={16} color={accent} accessible={false} />
                  {!banner.uri && <Text style={[styles.bannerBadgeLabel, { color: muted }]}>Capa</Text>}
                </>
              )}
            </Pressable>

            <View style={styles.heroRightActions}>
              <Pressable
                accessibilityLabel={hasNewWrapped ? 'Notificações e novo Wrapped' : 'Notificações e Wrappeds'}
                accessibilityRole="button"
                onPress={() => {
                  if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
                  router.push({ pathname: '/community', params: { view: 'notifications' } });
                }}
                style={({ pressed }) => [styles.gearButton, isNight && styles.nightCard, pressed && styles.pressed]}
              >
                <Ionicons name="notifications-outline" size={22} color={accent} accessible={false} />
                {hasNewWrapped ? (
                  <View
                    style={[
                      styles.noticeDot,
                      {
                        backgroundColor: isNight ? darkTheme.accent : colors.terracotta,
                        borderColor: surface,
                      },
                    ]}
                  />
                ) : null}
              </Pressable>
              <Pressable
                accessibilityLabel="Configurações"
                accessibilityRole="button"
                onPress={() => router.navigate('/settings')}
                style={({ pressed }) => [styles.gearButton, isNight && styles.nightCard, pressed && styles.pressed]}
              >
                <Ionicons name="settings-outline" size={23} color={accent} accessible={false} />
              </Pressable>
            </View>
          </View>
        </>}
        identity={(
          <ProfileCard isNight={isNight} name={profile.name} username={username} bio={profile.bio}
            bioAttribution={profile.bioAttribution} nameBadge={badge} avatar={(
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Opções da foto de perfil"
                accessibilityState={{ busy: photoBusy === 'avatar', disabled: Boolean(photoBusy) }}
                disabled={Boolean(photoBusy)}
                onPress={() => openPhoto('avatar')}
                style={styles.avatarTrigger}
              >
                {avatar}
                {photoBusy === 'avatar' ? (
                  <View pointerEvents="none" style={[styles.avatarLoadingOverlay, { backgroundColor: isNight ? 'rgba(36, 33, 31, 0.56)' : 'rgba(250, 245, 238, 0.64)' }]}>
                    <ActivityIndicator size="small" color={accent} />
                  </View>
                ) : null}
                <View pointerEvents="none" style={[styles.avatarBadge, { backgroundColor: surface, borderColor: line }]}>
                  {photoBusy === 'avatar' ? (
                    <ActivityIndicator size="small" color={accent} style={{ transform: [{ scale: 0.65 }] }} />
                  ) : (
                    <Ionicons name="camera" size={12} color={accent} />
                  )}
                </View>
              </Pressable>
            )} action={(
              <Pressable accessibilityLabel="Editar perfil" accessibilityRole="button" onPress={() => router.navigate('/edit-profile')} style={({ pressed }) => [styles.editButton, isNight && styles.editButtonNight, pressed && styles.pressed]}>
                <Ionicons name="pencil-outline" size={20} color={accent} />
              </Pressable>
            )} />
        )}
        badge={<>
              {!plus ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Desbloquear destaques com Nookly+"
                  onPress={openPlus}
                  style={({ pressed }) => [styles.plusPill, { backgroundColor: selection }, pressed && styles.pressed]}
                >
                  <Ionicons name="sparkles" size={11} color={accent} accessible={false} />
                  <Text style={[styles.plusPillText, { color: accent }]}>Nookly+</Text>
                </Pressable>
              ) : (
                <View style={[styles.countPill, { backgroundColor: softSurface }]}>
                  <Text style={[styles.countPillText, { color: muted }]}>{favoriteBooks.length}/3</Text>
                </View>
              )}
        </>}
      >
        <DiscoveryTip area="profile" night={isNight}>{'Edite seu perfil e escolha quem pode visitar sua sala. ' + (plus ? 'Destaque até três livros no perfil.' : 'Com o Nookly+, destaque até três livros no perfil.')}</DiscoveryTip>
          {!user && <AuthActions isNight={isNight} accentColor={accent} />}
          <StickerRewardsLink isNight={isNight}/>
      </ProfilePage>

      <ProfileShareSheet
        visible={shareSheetOpen}
        isNight={isNight}
        profile={profile}
        username={username}
        totalPages={totalPagesRead}
        completedBooks={completedBooks}
        totalBooks={books.length}
        noteCount={noteCount}
        favoriteBooks={favoriteBooks}
        onClose={() => setShareSheetOpen(false)}
      />

      <LibrarySheet
        title={activePhotoField === 'avatar' ? 'Foto de perfil' : 'Capa do perfil'}
        description={activePhotoField === 'avatar' ? 'Escolha como exibir sua foto no perfil.' : 'Personalize o cabeçalho do seu perfil.'}
        visible={Boolean(photoSheet)}
        onClose={() => setPhotoSheet(undefined)}
        onDismiss={() => { void runPendingPhotoAction(); }}
        backgroundColor={surface}
        textColor={ink}
        mutedColor={muted}
      >
        <View style={styles.photoSheetInset}>
          <View style={[styles.photoSheetGroup, { borderColor: line }]}>
            {activePhotoUri ? (
              <>
                <PhotoSheetAction
                  icon="expand-outline"
                  title="Ampliar imagem"
                  subtitle="Visualizar em tamanho completo"
                  accent={accent}
                  selection={selection}
                  softSurface={softSurface}
                  ink={ink}
                  muted={muted}
                  onPress={() => triggerPhotoAction('view', activePhotoField)}
                />
                <View style={[styles.photoSheetDivider, { backgroundColor: line }]} />
              </>
            ) : null}
            <PhotoSheetAction
              icon="images-outline"
              title={activePhotoUri ? 'Trocar da galeria' : 'Escolher da galeria'}
              subtitle={activePhotoField === 'avatar' ? 'Recorte quadrado 1:1' : 'Formato panorâmico 3:1'}
              accent={accent}
              selection={selection}
              softSurface={softSurface}
              ink={ink}
              muted={muted}
              onPress={() => triggerPhotoAction('pick', activePhotoField)}
            />
            {canRemoveActivePhoto ? (
              <>
                <View style={[styles.photoSheetDivider, { backgroundColor: line }]} />
                <PhotoSheetAction
                  icon="trash-outline"
                  title="Remover imagem"
                  destructive
                  accent={isNight ? darkTheme.danger : colors.danger}
                  selection={isNight ? 'rgba(238, 155, 141, 0.14)' : 'rgba(182, 65, 53, 0.10)'}
                  softSurface={softSurface}
                  ink={isNight ? darkTheme.danger : colors.danger}
                  muted={muted}
                  onPress={() => triggerPhotoAction('remove', activePhotoField)}
                />
              </>
            ) : null}
          </View>
        </View>
      </LibrarySheet>

      <LibrarySheet
        title={photoViewer === 'avatar' ? 'Foto de perfil' : 'Capa do perfil'}
        visible={Boolean(photoViewer)}
        backgroundColor={surface}
        textColor={ink}
        mutedColor={muted}
        onClose={() => setPhotoViewer(undefined)}
      >
        <Image
          source={{ uri: photoViewer === 'avatar' ? avatarPhoto.uri : banner.uri }}
          contentFit="contain"
          style={{ width: '100%', aspectRatio: photoViewer === 'avatar' ? 1 : 2, borderRadius: radii.medium }}
        />
      </LibrarySheet>

      <LibrarySheet
        title="Vitrine literária"
        description="Escolha até três livros do seu acervo."
        height={520}
        visible={plus && favoritePickerOpen}
        onClose={() => setFavoritePickerOpen(false)}
        backgroundColor={surface}
        textColor={ink}
        mutedColor={muted}
      >
        {books.filter((book) => !favoriteBookIds.includes(book.id)).map((book) => (
          <FavoriteOptionRow
            key={book.id}
            book={book}
            isNight={isNight}
            accent={accent}
            onSelect={() => {
              toggleFavoriteBook(book.id);
              setFavoritePickerOpen(false);
            }}
          />
        ))}
        {books.length === 0 ? (
          <Pressable accessibilityRole="button" onPress={() => { setFavoritePickerOpen(false); router.navigate('/books/catalog'); }} style={styles.favoriteOption}>
            <Text style={[styles.favoriteOptionTitle, isNight && styles.darkTitle]}>Adicione seu primeiro livro ao acervo</Text>
            <Ionicons name="chevron-forward" size={20} color={accent} />
          </Pressable>
        ) : null}
      </LibrarySheet>
    </>
  );
}

type DisplayBook = Pick<Book, 'id' | 'title' | 'totalPages' | 'coverUrl' | 'coverColor' | 'dominantCoverColor' | 'artwork'>;

export function ProfilePage({ isNight, hero, identity, interactions, children, pages, completed, count, secondaryCount, favorites, badge, onBook, onRemove, onAction, visiting = false }: {
  isNight: boolean;
  hero: React.ReactNode;
  identity: React.ReactNode;
  interactions?: React.ReactNode;
  children?: React.ReactNode;
  pages?: number | null;
  completed?: number | null;
  count?: number;
  secondaryCount: number;
  favorites: DisplayBook[];
  badge?: React.ReactNode;
  onBook: (book?: DisplayBook) => void;
  onRemove?: (id: string) => void;
  onAction: () => void;
  visiting?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { fontScale } = useWindowDimensions();
  const cta = visiting ? 'Visitar cantinho' : 'Compartilhar perfil';
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const selection = isNight ? darkTheme.selection : colors.sageSoft;
  const surface = isNight ? darkTheme.surface : colors.paper;
  const softSurface = isNight ? darkTheme.surfaceElevated : colors.softFill;
  const ink = isNight ? darkTheme.text : colors.ink;
  const border = isNight ? darkTheme.border : colors.lineSubtle;
  const line = isNight ? darkTheme.border : colors.line;
  const pageBackground = isNight ? darkTheme.bg : colors.cream;
  return (
      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 12) + (visiting ? 24 : 96) }}
        showsVerticalScrollIndicator={false}
        style={[styles.screen, { backgroundColor: pageBackground }]}
      >
        <View style={[styles.hero, { backgroundColor: isNight ? darkTheme.inputBg : colors.softFill, paddingTop: visiting ? insets.top + 8 : 18 }]}>
          {hero}
        </View>
        <View style={styles.body}>
          {identity}
          {interactions}
          <View style={styles.journeySection}>
            <View style={styles.journeyCard}>
              <View style={[styles.pagesCard, { backgroundColor: selection }]}>
                <View style={[styles.pagesIcon, { backgroundColor: surface }]}>
                  <Ionicons color={accent} name="book-outline" size={20} />
                </View>
                <View style={styles.pagesCopy}>
                  <Text style={[styles.pagesLabel, isNight && styles.journeyMutedNight]}>Páginas lidas</Text>
                  <Text selectable style={[styles.pagesValue, isNight && styles.journeyValueNight]}>{pages?.toLocaleString('pt-BR') ?? '—'}</Text>
                </View>
              </View>

              <View style={[styles.metricsRow, fontScale > 1.3 && styles.metricsStack]}>
                {completed != null && (
                  <Metric
                    icon="checkmark-done-outline"
                    isNight={isNight}
                    label="livros concluídos"
                    tone="completed"
                    value={completed}
                  />
                )}
                {count != null && (
                  <Metric
                    icon="library-outline"
                    isNight={isNight}
                    label="no acervo"
                    tone="collection"
                    value={count}
                  />
                )}
                <Metric
                  icon={visiting ? 'people-outline' : 'reader-outline'}
                  isNight={isNight}
                  label={visiting ? 'seguidores' : 'memórias'}
                  tone="memories"
                  value={secondaryCount}
                />
              </View>
            </View>
          </View>

          {(!visiting || favorites.length > 0) && <View style={[styles.favoritesCard, { backgroundColor: surface, borderColor: border }]}>
            <View style={styles.favoritesHeader}>
              <View style={styles.journeyHeadingCopy}>
                <Text style={[styles.sectionTitle, isNight && styles.darkTitle]}>Vitrine literária</Text>
                <Text style={[styles.sectionDescription, isNight && styles.darkMutedText]}>
                  {visiting ? 'Seleção especial desta biblioteca.' : 'Escolha até três livros para sua vitrine.'}
                </Text>
              </View>
              {badge}
            </View>

            <View style={styles.favoriteShelfStage}>
              <View style={styles.favoriteSlots}>
                {Array.from({ length: 3 }, (_, index) => {
                  const book = favorites[index];
                  if (visiting && !book) return <View key={index} style={styles.favoriteSlotWrap} />;
                  return (
                    <FavoriteShelfSlot
                      key={book?.id ?? `slot-${index}`}
                      book={book}
                      index={index}
                      isNight={isNight}
                      accent={accent}
                      surface={surface}
                      softSurface={softSurface}
                      line={line}
                      ink={ink}
                      onPress={() => onBook(book)}
                      onRemove={book && onRemove ? () => onRemove(book.id) : undefined}
                    />
                  );
                })}
              </View>
              <View style={styles.favoriteShelf}>
                <BookshelfPlank isNight={isNight} size="compact" />
              </View>
            </View>
          </View>}
          {children}

          <Pressable
            accessibilityHint={visiting ? "Abre a sala 3D" : "Compartilhe a imagem do perfil ou publique no feed"}
            accessibilityLabel={cta}
            accessibilityRole="button"
            onPress={onAction}
            style={({ pressed }) => [styles.shareCard, isNight && styles.shareCardNight, pressed && styles.pressed]}
          >
            <View pointerEvents="none" style={styles.shareArtwork}>
              <Image source={require('@/assets/images/profile-share-art.webp')} contentFit="contain" style={styles.shareImage} />
            </View>
            <View style={styles.shareTextWrap}>
              <Text style={styles.shareTitle}>{cta}</Text>
              <Text style={styles.shareSubtitle}>
                {visiting
                  ? (count == null ? 'Conheça a sala em 3D.' : 'Conheça a sala e a biblioteca.')
                  : 'Imagem do perfil ou publicação no feed.'}
              </Text>
            </View>
            <View style={styles.shareArrow}>
              <Ionicons color={colors.paper} name="chevron-forward" size={22} />
            </View>
          </Pressable>

          <Text style={[styles.footer, isNight && styles.darkMutedText]}>Nookly · Sua biblioteca, no seu ritmo</Text>
        </View>
      </ScrollView>
  );
}

const FAVORITE_COVER_HEIGHT = 132;
const FAVORITE_COVER_WIDTH = 88;
const FAVORITE_SPINE_HEIGHT = 138;

function FavoriteShelfSlot({
  book,
  index,
  isNight,
  accent,
  surface,
  softSurface,
  line,
  ink,
  onPress,
  onRemove,
}: {
  book?: DisplayBook;
  index: number;
  isNight: boolean;
  accent: string;
  surface: string;
  softSurface: string;
  line: string;
  ink: string;
  onPress: () => void;
  onRemove?: () => void;
}) {
  const spineUri = useBookCoverUri(book, 'spine');
  const coverUri = useBookCoverUri(book, 'cover');
  const [spineSize, setSpineSize] = useState<{ uri: string; width: number; height: number }>();
  const [coverAspect, setCoverAspect] = useState<{ key?: string; ratio: number }>();

  if (!book) {
    return (
      <View style={styles.favoriteSlotWrap}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Adicionar livro ${index + 1} à vitrine literária`}
          onPress={onPress}
          style={({ pressed }) => [
            styles.favoriteEmptySlot,
            { borderColor: line, backgroundColor: softSurface },
            pressed && styles.pressed,
          ]}
        >
          <View style={[styles.favoriteEmptyIcon, { backgroundColor: surface }]}>
            <Ionicons name="add" size={20} color={accent} accessible={false} />
          </View>
        </Pressable>
      </View>
    );
  }

  const hasCustomCover = Boolean(book.artwork?.faces.cover);
  const showingSpineOnly = Boolean(spineUri && !coverUri && !hasCustomCover);
  const loadedSpine = spineSize?.uri === spineUri ? spineSize : undefined;
  const spineRatio = loadedSpine ? loadedSpine.width / loadedSpine.height : bookThickness(book.totalPages);
  const spineOnlyWidth = Math.min(54, Math.max(22, FAVORITE_SPINE_HEIGHT * spineRatio));
  const pairedSpineWidth = Math.min(24, Math.max(11, FAVORITE_COVER_HEIGHT * spineRatio));
  const coverKey = book.artwork?.faces.cover?.version ?? book.coverUrl;
  const dynamicCoverWidth = coverAspect && coverAspect.key === coverKey
    ? Math.min(98, Math.max(72, FAVORITE_COVER_HEIGHT * coverAspect.ratio))
    : FAVORITE_COVER_WIDTH;

  return (
    <View style={styles.favoriteSlotWrap}>
      <View style={styles.favoriteBookAnchor}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Abrir ${book.title}`}
          onPress={onPress}
          style={({ pressed }) => [styles.favoriteBookPressable, pressed && styles.pressed]}
        >
          <View pointerEvents="none" style={styles.favoriteBookContact} />
          {showingSpineOnly && spineUri ? (
            <View style={styles.favoriteBookDepth}>
              <View
                pointerEvents="none"
                style={[styles.favoriteBookSide, styles.favoriteSpineSide, { backgroundColor: book.dominantCoverColor ?? book.coverColor }]}
              >
                <View style={styles.favoriteBookSideShade} />
              </View>
              <Image
                source={spineUri}
                recyclingKey={spineUri}
                contentFit="contain"
                contentPosition={{ top: '100%', left: '50%' }}
                onLoad={({ source }) => {
                  if (source.width > 0 && source.height > 0) {
                    setSpineSize({ uri: spineUri, width: source.width, height: source.height });
                  }
                }}
                style={[styles.favoriteSpineOnly, { width: spineOnlyWidth, height: FAVORITE_SPINE_HEIGHT }]}
              />
              <View pointerEvents="none" style={[styles.favoriteBookRim, styles.favoriteSpineRim]} />
            </View>
          ) : (
            <View style={styles.favoritePairedBook}>
              {spineUri ? (
                <View style={[styles.favoritePairedSpineWrap, { width: pairedSpineWidth, height: FAVORITE_COVER_HEIGHT }]}>
                  <Image
                    source={spineUri}
                    recyclingKey={spineUri}
                    contentFit="cover"
                    onLoad={({ source }) => {
                      if (source.width > 0 && source.height > 0) {
                        setSpineSize({ uri: spineUri, width: source.width, height: source.height });
                      }
                    }}
                    style={StyleSheet.absoluteFill}
                  />
                  <View pointerEvents="none" style={[styles.favoriteBookRim, styles.favoriteSpineRim]} />
                </View>
              ) : null}
              <View style={styles.favoriteBookDepth}>
                <View
                  pointerEvents="none"
                  style={[styles.favoriteBookSide, { backgroundColor: book.dominantCoverColor ?? book.coverColor }]}
                >
                  <View style={styles.favoriteBookSideShade} />
                </View>
                <BookCover
                  color={book.coverColor}
                  coverUrl={book.coverUrl}
                  artwork={book.artwork}
                  onImageAspect={ratio => setCoverAspect({ key: coverKey, ratio })}
                  style={[styles.favoriteCover, { width: dynamicCoverWidth, height: FAVORITE_COVER_HEIGHT }]}
                >
                  {!coverUri && (
                    <Text numberOfLines={3} style={styles.favoriteFallbackTitle}>
                      {book.title}
                    </Text>
                  )}
                </BookCover>
                <View pointerEvents="none" style={styles.favoriteBookRim} />
              </View>
            </View>
          )}
        </Pressable>

        {onRemove ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`Remover ${book.title} dos destaques`}
            hitSlop={6}
            onPress={onRemove}
            style={[
              styles.removeFavorite,
              {
                backgroundColor: surface,
                borderColor: isNight ? darkTheme.border : colors.line,
              },
            ]}
          >
            <Ionicons name="close" size={14} color={ink} />
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

function FavoriteOptionRow({
  book,
  isNight,
  accent,
  onSelect,
}: {
  book: Book;
  isNight: boolean;
  accent: string;
  onSelect: () => void;
}) {
  const spineUri = useBookCoverUri(book, 'spine');
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Exibir ${book.title} no perfil`}
      onPress={onSelect}
      style={({ pressed }) => [styles.favoriteOption, pressed && styles.pressed]}
    >
      <View style={styles.favoriteOptionMedia}>
        {spineUri ? (
          <Image source={spineUri} recyclingKey={spineUri} contentFit="cover" style={styles.favoriteOptionSpine} />
        ) : null}
        <BookCover color={book.coverColor} coverUrl={book.coverUrl} artwork={book.artwork} style={styles.favoriteOptionCover} />
      </View>
      <View style={styles.favoriteOptionCopy}>
        <Text numberOfLines={2} style={[styles.favoriteOptionTitle, isNight && styles.darkTitle]}>{book.title}</Text>
        <Text numberOfLines={1} style={[styles.favoriteOptionAuthor, isNight && styles.darkMutedText]}>{book.author}</Text>
      </View>
      <Ionicons name="add-circle-outline" size={22} color={accent} />
    </Pressable>
  );
}

function PhotoSheetAction({
  icon,
  title,
  subtitle,
  destructive = false,
  accent,
  selection,
  softSurface,
  ink,
  muted,
  onPress,
}: {
  icon: ComponentProps<typeof Ionicons>['name'];
  title: string;
  subtitle?: string;
  destructive?: boolean;
  accent: string;
  selection: string;
  softSurface: string;
  ink: string;
  muted: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.photoSheetAction, { backgroundColor: softSurface }, pressed && styles.pressed]}
    >
      <View style={[styles.photoSheetIcon, { backgroundColor: selection }]}>
        <Ionicons name={icon} size={20} color={accent} accessible={false} />
      </View>
      <View style={styles.photoSheetCopy}>
        <Text style={[styles.photoSheetTitle, { color: ink }]}>{title}</Text>
        {subtitle ? <Text style={[styles.photoSheetSubtitle, { color: muted }]}>{subtitle}</Text> : null}
      </View>
      {!destructive && <Ionicons name="chevron-forward" size={18} color={muted} accessible={false} />}
    </Pressable>
  );
}

function Metric({
  icon,
  isNight,
  label,
  tone,
  value,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  isNight: boolean;
  label: string;
  tone: keyof typeof PROFILE_METRIC_TONES;
  value: number;
}) {
  const colorsForTone = PROFILE_METRIC_TONES[tone][isNight ? 'dark' : 'light'];
  return (
    <View
      style={[
        styles.metric,
        {
          backgroundColor: colorsForTone.bg,
          borderColor: colorsForTone.border,
        },
      ]}
    >
      <View style={styles.metricHeading}>
        <View style={[styles.metricIconChip, { backgroundColor: colorsForTone.iconBg }]}>
          <Ionicons color={colorsForTone.accent} name={icon} size={15} accessible={false} />
        </View>
        <Text
          selectable
          adjustsFontSizeToFit
          numberOfLines={1}
          style={[styles.metricValue, { color: colorsForTone.accent }]}
        >
          {value.toLocaleString('pt-BR')}
        </Text>
      </View>
      <Text numberOfLines={2} style={[styles.metricLabel, isNight && styles.journeyMutedNight]}>
        {label}
      </Text>
    </View>
  );
}


const styles = StyleSheet.create({
  favoritesCard: {
    gap: 14,
    padding: 18,
    paddingBottom: 16,
    borderRadius: 26,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  favoritesHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 10,
  },
  plusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  plusPillText: {
    fontSize: 12,
    fontWeight: '600',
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
  favoriteShelfStage: {
    paddingTop: 6,
  },
  favoriteSlots: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-evenly',
    gap: 10,
    paddingHorizontal: 8,
    minHeight: FAVORITE_SPINE_HEIGHT + 4,
  },
  favoriteSlotWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  favoriteEmptySlot: {
    width: FAVORITE_COVER_WIDTH,
    height: FAVORITE_COVER_HEIGHT,
    borderRadius: 6,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  favoriteEmptyIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  favoriteBookAnchor: {
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  favoriteBookPressable: {
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  favoritePairedBook: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
  },
  favoritePairedSpineWrap: {
    borderRadius: 3,
    overflow: 'hidden',
    boxShadow: '1px 2px 4px rgba(35, 24, 17, 0.18)',
  },
  favoriteBookDepth: {
    transformOrigin: 'center bottom',
    boxShadow: '2px 3px 6px rgba(35, 24, 17, 0.22)',
  },
  favoriteBookContact: {
    position: 'absolute',
    left: 2,
    right: -2,
    bottom: 0,
    height: 3,
    borderRadius: 3,
    backgroundColor: 'rgba(57, 41, 29, 0.22)',
  },
  favoriteBookSide: {
    position: 'absolute',
    top: 2,
    bottom: 0,
    right: -2,
    width: 4,
    borderRadius: 2,
    overflow: 'hidden',
  },
  favoriteSpineSide: {
    right: -1,
    width: 3,
  },
  favoriteBookSideShade: {
    ...StyleSheet.absoluteFill,
    backgroundColor: 'rgba(25, 17, 12, 0.36)',
  },
  favoriteBookRim: {
    ...StyleSheet.absoluteFill,
    borderRadius: 5,
    borderLeftWidth: 1.5,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderRightWidth: 1.5,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderLeftColor: 'rgba(30, 20, 15, 0.20)',
    borderRightColor: 'rgba(30, 20, 15, 0.22)',
    borderBottomColor: 'rgba(30, 20, 15, 0.24)',
    borderTopColor: 'rgba(255, 255, 255, 0.32)',
  },
  favoriteSpineRim: {
    borderRadius: 2,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  favoriteCover: {
    borderRadius: 5,
    borderCurve: 'continuous',
    justifyContent: 'center',
    padding: 6,
  },
  favoriteSpineOnly: {
    borderRadius: 2,
  },
  favoriteFallbackTitle: {
    color: colors.ink,
    backgroundColor: colors.paper,
    borderRadius: 4,
    overflow: 'hidden',
    padding: 4,
    fontFamily: typography.editorial,
    fontSize: 11,
    textAlign: 'center',
  },
  removeFavorite: {
    position: 'absolute',
    top: -10,
    right: -10,
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
  favoriteShelf: {
    height: 28,
    overflow: 'hidden',
    borderRadius: 4,
    marginTop: -2,
  },
  favoriteWood: {
    position: 'absolute',
    width: '104%',
    left: '-2%',
    height: 330,
    top: -153,
  },
  favoriteOption: {
    minHeight: 84,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 10,
  },
  favoriteOptionMedia: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  favoriteOptionSpine: {
    width: 12,
    height: 63,
    borderRadius: 2,
  },
  favoriteOptionCover: {
    width: 42,
    height: 63,
    borderRadius: 4,
  },
  favoriteOptionCopy: {
    flex: 1,
    gap: 4,
  },
  favoriteOptionTitle: {
    color: colors.ink,
    fontSize: 15,
    fontWeight: '600',
    flexShrink: 1,
  },
  favoriteOptionAuthor: {
    color: colors.muted,
    fontSize: 13,
  },
  photoSheetInset: {
    paddingTop: 4,
    paddingBottom: 6,
  },
  photoSheetGroup: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radii.large,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
  photoSheetDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 64,
  },
  photoSheetAction: {
    minHeight: 62,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  photoSheetIcon: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  photoSheetCopy: {
    flex: 1,
    gap: 2,
  },
  photoSheetTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  photoSheetSubtitle: {
    fontSize: 12,
    lineHeight: 16,
  },
  screen: { flex: 1 },
  hero: { minHeight: 142, paddingBottom: 60, paddingHorizontal: 20 },
  heroHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  heroRightActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  bannerBadge: {
    minHeight: 38,
    minWidth: 38,
    paddingHorizontal: 11,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    opacity: 0.94,
  },
  bannerBadgeLabel: {
    fontSize: 12,
    fontWeight: '600',
  },
  gearButton: {
    ...controls.iconButton,
    backgroundColor: colors.paper,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.line,
    position: 'relative',
  },
  noticeDot: {
    position: 'absolute',
    top: 9,
    right: 9,
    width: 8,
    height: 8,
    borderRadius: 4,
    borderWidth: 1.5,
  },
  body: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: 16, paddingHorizontal: 18, marginTop: -36 },
  avatarTrigger: { position: 'relative' },
  avatarLoadingOverlay: {
    ...StyleSheet.absoluteFill,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  editButton: { ...controls.iconButton, alignSelf: 'flex-start', backgroundColor: colors.softFill },
  editButtonNight: { backgroundColor: darkTheme.surfaceElevated },
  shareArtwork: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 108, justifyContent: 'center' },
  shareImage: { width: 108, height: 108 },
  shareArrow: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink },
  nightCard: { backgroundColor: darkTheme.surface, borderColor: darkTheme.border },
  journeySection: { gap: 12 },
  journeyHeadingCopy: { flex: 1, gap: 3 },
  journeyCard: { gap: 10 },
  pagesCard: { minHeight: 82, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radii.medium, borderCurve: 'continuous' },
  pagesIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  pagesCopy: { flex: 1, gap: 1 },
  pagesLabel: { color: colors.inkSoft, fontFamily: typography.ui, fontSize: 13, fontWeight: '600' },
  pagesValue: { color: colors.ink, fontFamily: typography.editorial, fontSize: 36, lineHeight: 46, fontVariant: ['tabular-nums'] },
  journeyMutedNight: { color: darkTheme.textMuted },
  journeyValueNight: { color: darkTheme.text },
  metricsRow: { flexDirection: 'row', gap: 8 },
  metricsStack: { flexDirection: 'column' },
  metric: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 0,
    padding: 12,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  metricHeading: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  metricIconChip: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  metricValue: { color: colors.ink, fontFamily: typography.editorial, fontSize: 26, lineHeight: 32, fontVariant: ['tabular-nums'], flexShrink: 1 },
  metricLabel: { color: colors.inkSoft, fontFamily: typography.ui, fontSize: 12, lineHeight: 16, fontWeight: '500' },
  darkDivider: { backgroundColor: darkTheme.border },
  shareCard: { minHeight: 116, flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, paddingLeft: 112, overflow: 'hidden', borderRadius: 26, borderCurve: 'continuous', backgroundColor: colors.sageDark },
  shareCardNight: { backgroundColor: darkTheme.surfaceElevated },
  shareTextWrap: { flex: 1, gap: 3 },
  shareTitle: { color: colors.paper, fontFamily: typography.editorial, fontSize: 18, lineHeight: 24 },
  shareSubtitle: { color: colors.cream, fontFamily: typography.ui, fontSize: 12, lineHeight: 18 },
  pressed: { opacity: 0.72 },
  sectionTitle: { color: colors.ink, fontFamily: typography.editorial, fontSize: 22, lineHeight: 30 },
  sectionDescription: { color: colors.muted, fontFamily: typography.ui, fontSize: 14, lineHeight: 20 },
  footer: { alignSelf: 'center', color: colors.muted, fontFamily: typography.ui, fontSize: 12, textAlign: 'center', paddingVertical: 8 },
  darkTitle: { color: darkTheme.text },
  darkMutedText: { color: darkTheme.textMuted },
});
