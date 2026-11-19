import type { ReadingGoalUnit } from '@/src/store/library-store';
import * as ImagePicker from 'expo-image-picker';
import { showAlert, showMenu } from '@/src/components/app-dialog';
import { AppTextInput } from '@/src/components/app-text-input';
import { prepareAvatar } from '@/src/services/profile-avatar';
import { AuthActions } from '@/src/components/auth-actions';
import { BookCover } from '@/src/components/book-cover';
import { LibrarySheet } from '@/src/components/library-sheet';
import { useAuth } from '@/src/providers/auth-provider';
import { ProfileAvatar, useProfilePhoto } from '@/src/components/profile-avatar';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

import { resolveAmbience } from '@/src/types/ambience';
import { ShareRoomModal } from '@/src/components/room/share-room-modal';
import { captureRoomSnapshot } from '@/src/services/room-snapshot-service';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, colors, darkTheme, radii, typography } from '@/src/theme';

const GOAL_OPTIONS = {
  minutes: { label: 'Minutos', singular: 'minuto', plural: 'minutos', max: 120 },
  pages: { label: 'Páginas', singular: 'página', plural: 'páginas', max: 200 },
  sessions: { label: 'Sessões', singular: 'sessão', plural: 'sessões', max: 12 },
} as const;
type DailyGoalUnit = Exclude<ReadingGoalUnit, 'hours'>;
const GOAL_UNITS: DailyGoalUnit[] = ['minutes', 'pages', 'sessions'];

export default function ProfileScreen() {
  const insets = useSafeAreaInsets();
  const { fontScale, height } = useWindowDimensions();
  const books = useLibraryStore((state) => state.books);
  const favoriteBookIds = useLibraryStore((state) => state.favoriteBookIds);
  const toggleFavoriteBook = useLibraryStore((state) => state.toggleFavoriteBook);
  const favoriteBooks = favoriteBookIds.flatMap((id) => books.find((book) => book.id === id) ?? []);
  const [favoritePickerOpen, setFavoritePickerOpen] = useState(false);
  const profile = useLibraryStore((state) => state.profile);
  const { username, user, isLoading } = useAuth();
  const avatarPhoto = useProfilePhoto(profile.avatar);
  const [photoViewer, setPhotoViewer] = useState<'avatar' | 'banner'>();
  const [goalOpen, setGoalOpen] = useState(false);
  const [goalDraft, setGoalDraft] = useState('');
  const [goalUnit, setGoalUnit] = useState<DailyGoalUnit>('minutes');
  const [sliderWidth, setSliderWidth] = useState(0);
  const goalOption = GOAL_OPTIONS[goalUnit];
  const savedGoalValue = profile.readingGoalUnit === 'hours'
    ? Math.round((profile.readingGoal ?? 0) * 60)
    : profile.readingGoal ?? 0;
  const savedGoalUnit = profile.readingGoalUnit === 'hours' ? 'minutes' : profile.readingGoalUnit;
  const goalLimit = Math.max(goalOption.max, savedGoalUnit === goalUnit ? savedGoalValue : 0);
  const goalValue = Number(goalDraft);
  const validGoal = Number.isInteger(goalValue) && goalValue >= 1 && goalValue <= goalLimit;
  const sliderValue = Math.min(goalLimit, Math.max(1, goalValue));
  const sliderProgress = (sliderValue - 1) / (goalLimit - 1);
  const moveSlider = (x: number) => {
    if (sliderWidth <= 24) return;
    const fraction = Math.max(0, Math.min(1, (x - 12) / (sliderWidth - 24)));
    setGoalDraft(String(1 + Math.round(fraction * (goalLimit - 1))));
  };
  const openGoal = () => {
    setGoalUnit(savedGoalUnit ?? 'minutes');
    setGoalDraft(String(savedGoalUnit ? Math.max(1, savedGoalValue) : 1));
    setGoalOpen(true);
  };
  const saveGoal = (readingGoal?: number) => {
    useLibraryStore.getState().updateProfile({ readingGoal, readingGoalUnit: readingGoal ? goalUnit : undefined });
    setGoalOpen(false);
  };
  const [photoBusy, setPhotoBusy] = useState(false);
  const openPhoto = (field: 'avatar' | 'banner') => {
    if (photoBusy || isLoading) return;
    const photo = profile[field];
    const uri = field === 'avatar' ? avatarPhoto.uri : banner.uri;
    showMenu(field === 'avatar' ? 'Foto de perfil' : 'Banner', [
      ...(uri ? [{ text: 'Ampliar', onPress: () => setPhotoViewer(field) }] : []),
      { text: uri ? 'Trocar imagem' : 'Escolher imagem', onPress: async () => {
        setPhotoBusy(true);
        const scope = useLibraryStore.persist.getOptions().name;
        try {
          const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: field === 'avatar' ? [1, 1] : [3, 1] });
          if (result.canceled || scope !== useLibraryStore.persist.getOptions().name) return;
          const next = await prepareAvatar(result.assets[0].uri, user?.id ?? 'guest', photo, undefined, field === 'avatar' ? 512 : 1280);
          if (scope === useLibraryStore.persist.getOptions().name) useLibraryStore.getState().updateProfile({ [field]: next });
        } catch {
          showAlert('Não foi possível trocar a imagem', 'Tente escolher a imagem novamente.');
        } finally { setPhotoBusy(false); }
      } },
      ...(photo && photo.source !== 'none' ? [{ text: 'Remover imagem', style: 'destructive' as const, onPress: () => {
        useLibraryStore.getState().updateProfile({ [field]: { source: 'none', version: String(Date.now()), previousPath: photo.storagePath ?? photo.previousPath, pending: Boolean(user) } });
      } }] : []),
    ]);
  };
  const banner = useProfilePhoto(profile.banner);
  const ambienceMode = useLibraryStore((state) => state.ambienceMode);

  const completedBooks = books.filter((book) => book.status === 'completed').length;
  const totalPagesRead = books.reduce((sum, book) => sum + book.currentPage, 0);
  const noteCount = books.reduce((sum, book) => sum + (book.readingEntries?.length ?? 0), 0);
  const isNight = resolveAmbience(ambienceMode) === 'night';
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const selection = isNight ? darkTheme.selection : colors.sageSoft;
  const pageBackground = isNight ? darkTheme.bg : colors.cream;
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);

  const handleOpenShare = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setIsShareModalOpen(true);
  };

  return (
    <>
      <StatusBar style={isNight ? 'light' : 'dark'} />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ paddingBottom: Math.max(insets.bottom, 12) + 96 }}
        showsVerticalScrollIndicator={false}
        style={[styles.screen, { backgroundColor: pageBackground }]}
      >
        <View style={[styles.hero, { backgroundColor: isNight ? darkTheme.inputBg : colors.softFill, paddingTop: process.env.EXPO_OS === 'ios' ? 18 : insets.top + 18 }]}>
          <Pressable accessibilityRole="button" accessibilityLabel="Opções do banner" onPress={() => openPhoto('banner')} style={StyleSheet.absoluteFill}>
            {banner.uri && <Image source={{ uri: banner.uri }} onError={banner.onError} contentFit="cover" style={StyleSheet.absoluteFill} />}
          </Pressable>
          <View pointerEvents="box-none" style={styles.heroHeading}>
            <Pressable accessibilityLabel="Configurações" accessibilityRole="button" onPress={() => router.navigate('/settings')} style={({ pressed }) => [styles.gearButton, isNight && styles.nightCard, pressed && styles.pressed]}>
              <Ionicons name="settings-outline" size={25} color={accent} />
            </Pressable>
          </View>
        </View>
        <View style={styles.body}>
          <View style={[styles.profileCard, isNight && styles.nightCard]}>
            <View style={styles.profileRow}>
              <Pressable accessibilityRole="button" accessibilityLabel="Opções da foto de perfil" onPress={() => openPhoto('avatar')}>
                <ProfileAvatar avatar={profile.avatar} name={profile.name} fallbackColor={selection} fallbackTextColor={accent} />
              </Pressable>
              <View style={styles.profileInfo}>
                <Text numberOfLines={2} selectable style={[styles.name, isNight && styles.darkTitle]}>{profile.name}</Text>
                {username && <Text selectable style={[styles.heroSubtitle, isNight && styles.darkMutedText]}>@{username}</Text>}
              </View>
              <Pressable accessibilityLabel="Editar perfil" accessibilityRole="button" onPress={() => router.navigate('/edit-profile')} style={({ pressed }) => [styles.editButton, isNight && styles.editButtonNight, pressed && styles.pressed]}>
                <Ionicons name="pencil-outline" size={20} color={accent} />
              </Pressable>
            </View>

            {profile.bio ? (
              <View style={[styles.quoteWrap, isNight && styles.darkDividerTop]}>
                <Text selectable style={[styles.quoteText, isNight && styles.darkTitle]}>“{profile.bio}”</Text>
                {profile.bioAttribution ? (
                  <Text selectable style={[styles.quoteAuthor, isNight && styles.darkMutedText]}>— {profile.bioAttribution}</Text>
                ) : null}
              </View>
            ) : null}
          </View>

          {!user && <AuthActions isNight={isNight} accentColor={accent} />}

          <View style={[styles.journeySection, isNight && styles.journeySectionNight]}>
            <View style={styles.journeyHeading}>
              <View style={styles.journeyHeadingCopy}>
                <Text style={[styles.sectionTitle, styles.journeyTitle, isNight && styles.journeyTitleNight]}>Minha jornada</Text>
                <Text style={[styles.sectionDescription, styles.journeyDescription, isNight && styles.journeyDescriptionNight]}>Seu progresso de leitura até agora.</Text>
              </View>
              <Pressable accessibilityRole="button" accessibilityLabel="Configurar meta de leitura" onPress={openGoal}
                style={({ pressed }) => [styles.goalSettings, pressed && styles.pressed]}>
                <Ionicons name="settings-outline" size={20} color={accent} />
              </Pressable>
            </View>
            <View style={styles.journeyCard}>
              <View style={[styles.pagesCard, { backgroundColor: selection }]}>
                <View style={[styles.pagesIcon, { backgroundColor: isNight ? darkTheme.surface : colors.paper }]}>
                  <Ionicons color={accent} name="book-outline" size={20} />
                </View>
                <View style={styles.pagesCopy}>
                  <Text style={[styles.pagesLabel, isNight && styles.journeyMutedNight]}>Páginas lidas</Text>
                  <Text selectable style={[styles.pagesValue, isNight && styles.journeyValueNight]}>{totalPagesRead.toLocaleString('pt-BR')}</Text>
                </View>
              </View>

              <View style={[styles.metricsRow, fontScale > 1.3 && styles.metricsStack]}>
                <Metric icon="checkmark-done-outline" isNight={isNight} label="livros concluídos" value={completedBooks} />

                <Metric icon="library-outline" isNight={isNight} label="no acervo" value={books.length} />

                <Metric icon="reader-outline" isNight={isNight} label="memórias" value={noteCount} />
              </View>
            </View>
          </View>

          <View style={styles.favoritesSection}>
            <Text style={[styles.sectionTitle, isNight && styles.darkTitle]}>Livros favoritos</Text>
            <View style={styles.favoriteSlots}>
              {Array.from({ length: 3 }, (_, index) => {
                const book = favoriteBooks[index];
                return (
                  <View key={index} style={styles.favoriteSlotWrap}>
                    <Pressable
                      accessibilityRole="button"
                      accessibilityLabel={book ? `Abrir ${book.title}` : `Adicionar livro favorito ${index + 1}`}
                      onPress={() => book ? router.navigate({ pathname: '/book-progress', params: { bookId: book.id } }) : setFavoritePickerOpen(true)}
                      style={({ pressed }) => [styles.favoriteSlot, !book && { borderWidth: 1, borderStyle: 'dashed', borderColor: isNight ? darkTheme.border : colors.line, backgroundColor: isNight ? darkTheme.surface : colors.paper }, pressed && styles.pressed]}
                    >
                      {book ? <BookCover color={book.coverColor} coverUrl={book.coverUrl} style={styles.favoriteCover} /> : <Ionicons name="add" size={26} color={accent} />}
                    </Pressable>
                    {book ? (
                      <Pressable accessibilityRole="button" accessibilityLabel={`Remover ${book.title} dos favoritos`} hitSlop={6} onPress={() => toggleFavoriteBook(book.id)} style={[styles.removeFavorite, { backgroundColor: isNight ? darkTheme.surface : colors.paper }]}>
                        <Ionicons name="close" size={16} color={isNight ? darkTheme.text : colors.ink} />
                      </Pressable>
                    ) : null}
                  </View>
                );
              })}
            </View>
            <View style={styles.favoriteShelf}>
              <Image source={require('@/assets/images/library-shelf.png')} contentFit="fill" style={[styles.favoriteWood, isNight && { opacity: 0.72 }]} accessibilityIgnoresInvertColors />
            </View>
          </View>

          <Pressable
            accessibilityHint="Gera uma imagem da sala e do progresso de leitura para compartilhar"
            accessibilityLabel="Compartilhar Refúgio"
            accessibilityRole="button"
            onPress={handleOpenShare}
            style={({ pressed }) => [styles.shareCard, isNight && styles.shareCardNight, pressed && styles.pressed]}
          >
            <View pointerEvents="none" style={styles.shareArtwork}>
              <Image source={require('@/assets/images/profile-share-art.png')} contentFit="contain" style={styles.shareImage} />
            </View>
            <View style={styles.shareTextWrap}>
              <Text style={styles.shareTitle}>Compartilhar Refúgio</Text>
              <Text style={styles.shareSubtitle}>Sua sala, seus livros e seu progresso.</Text>
            </View>
            <View style={styles.shareArrow}>
              <Ionicons color={colors.paper} name="chevron-forward" size={22} />
            </View>
          </Pressable>

          <Text style={[styles.footer, isNight && styles.darkMutedText]}>Nookly · Sua biblioteca, no seu ritmo</Text>
        </View>
      </ScrollView>

      <LibrarySheet title="Meta de leitura" visible={goalOpen} hasForm height={Math.min(620, height * 0.84)}
        backgroundColor={isNight ? darkTheme.surface : colors.paper} textColor={isNight ? darkTheme.text : colors.ink}
        mutedColor={isNight ? darkTheme.textMuted : colors.muted} onClose={() => setGoalOpen(false)}
        footer={
          <View style={styles.goalActions}>
            <Pressable accessibilityRole="button" disabled={!validGoal}
              onPress={() => saveGoal(goalValue)}
              style={({ pressed }) => [
                controls.button, { backgroundColor: isNight ? darkTheme.primary : colors.ink },
                !validGoal && controls.buttonDisabled, pressed && styles.pressed,
              ]}>
              <Text style={[controls.buttonText, { color: isNight ? darkTheme.actionText : colors.paper }]}>Salvar meta</Text>
            </Pressable>
            {profile.readingGoal ? (
              <Pressable accessibilityRole="button" onPress={() => Alert.alert(
                'Remover meta?', 'Sua meta de leitura será desativada.', [
                  { text: 'Cancelar', style: 'cancel' },
                  { text: 'Remover', style: 'destructive', onPress: () => saveGoal(undefined) },
                ],
              )} style={({ pressed }) => [styles.goalRemove, pressed && styles.pressed]}>
                <Text style={{ color: isNight ? darkTheme.danger : colors.danger }}>Remover meta</Text>
              </Pressable>
            ) : null}
          </View>
        }>
        <View style={styles.goalField}>
          <View style={styles.goalQuantity}>
            <AppTextInput accessibilityLabel="Quantidade por dia" placeholder="1" keyboardType="number-pad"
              value={goalDraft} maxLength={4} selectTextOnFocus textAlign="center"
              onChangeText={value => setGoalDraft(value.replace(/[^0-9]/g, ''))}
              style={[styles.goalNumber, { backgroundColor: isNight ? darkTheme.surfaceElevated : colors.paper, borderColor: isNight ? darkTheme.border : colors.line }, isNight && styles.darkTitle]} />
            <Text style={[styles.goalLabel, isNight && styles.darkTitle]}>
              {(goalValue || 1) === 1 ? goalOption.singular : goalOption.plural} por dia
            </Text>
          </View>
          <View accessible accessibilityRole="adjustable" accessibilityLabel="Quantidade da meta"
            accessibilityValue={{ min: 1, max: goalLimit, now: sliderValue }}
            accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
            onAccessibilityAction={({ nativeEvent }) => {
              const next = sliderValue + (nativeEvent.actionName === 'increment' ? 1 : -1);
              setGoalDraft(String(Math.max(1, Math.min(goalLimit, next))));
            }}
            onLayout={({ nativeEvent }) => setSliderWidth(nativeEvent.layout.width)}
            onStartShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={({ nativeEvent }) => moveSlider(nativeEvent.locationX)}
            onResponderMove={({ nativeEvent }) => moveSlider(nativeEvent.locationX)}
            style={styles.goalSlider}>
            <View pointerEvents="none" style={[styles.goalTrack, { backgroundColor: isNight ? darkTheme.border : colors.line }]}>
              <View style={[styles.goalFill, { width: `${sliderProgress * 100}%`, backgroundColor: accent }]} />
              <View style={[styles.goalThumb, { left: `${sliderProgress * 100}%`, backgroundColor: accent }]} />
            </View>
          </View>
          <View style={styles.goalRange}>
            <Text style={[styles.goalLimit, isNight && styles.darkMutedText]}>1</Text>
            <Text style={[styles.goalLimit, isNight && styles.darkMutedText]}>{goalLimit}</Text>
          </View>
          {!validGoal && goalDraft !== '' && (
            <Text accessibilityLiveRegion="polite" style={{ color: isNight ? darkTheme.danger : colors.danger }}>
              Informe um número entre 1 e {goalLimit}.
            </Text>
          )}
          <View style={[styles.goalSelector, { backgroundColor: isNight ? darkTheme.inputBg : colors.softFill }]}>
            {GOAL_UNITS.map(unit => {
              const selected = goalUnit === unit;
              return (
                <Pressable key={unit} accessibilityRole="button" accessibilityState={{ selected }}
                  onPress={() => {
                    if (selected) return;
                    setGoalUnit(unit);
                    setGoalDraft(String(savedGoalUnit === unit ? Math.max(1, savedGoalValue) : 1));
                  }}
                  style={({ pressed }) => [styles.goalSegment, fontScale > 1.25 && styles.goalSegmentLarge,
                    selected && { backgroundColor: selection }, pressed && styles.pressed]}>
                  <Text style={[styles.goalSegmentLabel, isNight && styles.darkMutedText,
                    selected && { color: accent, fontWeight: '700' }]}>{GOAL_OPTIONS[unit].label}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </LibrarySheet>
      <LibrarySheet title={photoViewer === 'avatar' ? 'Foto de perfil' : 'Banner'} visible={Boolean(photoViewer)}
        backgroundColor={isNight ? darkTheme.surface : colors.paper} textColor={isNight ? darkTheme.text : colors.ink}
        mutedColor={isNight ? darkTheme.textMuted : colors.muted} onClose={() => setPhotoViewer(undefined)}>
        <Image source={{ uri: photoViewer === 'avatar' ? avatarPhoto.uri : banner.uri }} contentFit="contain"
          style={{ width: '100%', aspectRatio: photoViewer === 'avatar' ? 1 : 2 }} />
      </LibrarySheet>
      <LibrarySheet
        title="Adicionar favorito"
        description="Escolha até três livros do seu acervo."
        height={520}
        visible={favoritePickerOpen}
        onClose={() => setFavoritePickerOpen(false)}
        backgroundColor={isNight ? darkTheme.surface : colors.paper}
        textColor={isNight ? darkTheme.text : colors.ink}
        mutedColor={isNight ? darkTheme.textMuted : colors.muted}
      >
        {books.filter((book) => !favoriteBookIds.includes(book.id)).map((book) => (
          <Pressable key={book.id} accessibilityRole="button" accessibilityLabel={`Favoritar ${book.title}`} onPress={() => { toggleFavoriteBook(book.id); setFavoritePickerOpen(false); }} style={({ pressed }) => [styles.favoriteOption, pressed && styles.pressed]}>
            <BookCover color={book.coverColor} coverUrl={book.coverUrl} style={styles.favoriteOptionCover} />
            <View style={styles.favoriteOptionCopy}>
              <Text numberOfLines={2} style={[styles.favoriteOptionTitle, isNight && styles.darkTitle]}>{book.title}</Text>
              <Text numberOfLines={1} style={[styles.favoriteOptionAuthor, isNight && styles.darkMutedText]}>{book.author}</Text>
            </View>
            <Ionicons name="add" size={22} color={accent} />
          </Pressable>
        ))}
        {books.length === 0 ? (
          <Pressable accessibilityRole="button" onPress={() => { setFavoritePickerOpen(false); router.navigate('/books/catalog'); }} style={styles.favoriteOption}>
            <Text style={[styles.favoriteOptionTitle, isNight && styles.darkTitle]}>Adicione seu primeiro livro ao acervo</Text>
            <Ionicons name="chevron-forward" size={20} color={accent} />
          </Pressable>
        ) : null}
      </LibrarySheet>

      <ShareRoomModal
        onCaptureSnapshot={captureRoomSnapshot}
        onClose={() => setIsShareModalOpen(false)}
        visible={isShareModalOpen}
      />
    </>
  );
}

function Metric({ icon, isNight, label, value }: { icon: keyof typeof Ionicons.glyphMap; isNight: boolean; label: string; value: number }) {
  return (
    <View style={[styles.metric, { backgroundColor: isNight ? darkTheme.surfaceElevated : colors.softFill }]}>
      <View style={styles.metricHeading}>
        <Ionicons color={isNight ? darkTheme.selectionText : colors.sageDark} name={icon} size={18} />
        <Text selectable adjustsFontSizeToFit numberOfLines={1} style={[styles.metricValue, isNight && styles.journeyValueNight]}>{value.toLocaleString('pt-BR')}</Text>
      </View>
      <Text style={[styles.metricLabel, isNight && styles.journeyMutedNight]}>{label}</Text>
    </View>
  );
}

const PROFILE_SURFACE = colors.paper;
const PROFILE_NIGHT_SURFACE = darkTheme.surface;

const styles = StyleSheet.create({
  goalSettings: { ...controls.iconButton, alignSelf: 'flex-start' },
  goalField: { gap: 16, paddingTop: 12 },
  goalSelector: { flexDirection: 'row', flexWrap: 'wrap', padding: 4, gap: 4, borderRadius: radii.medium },
  goalSegment: { flex: 1, minHeight: 44, paddingHorizontal: 4, justifyContent: 'center', borderRadius: radii.medium },
  goalSegmentLarge: { flexBasis: '100%' },
  goalSegmentLabel: { color: colors.muted, textAlign: 'center', fontSize: 14, fontWeight: '600' },
  goalRange: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 8 },
  goalLimit: { color: colors.muted, fontSize: 12, fontVariant: ['tabular-nums'] },
  goalQuantity: { alignItems: 'center', gap: 8 },
  goalNumber: { minWidth: 90, minHeight: 68, paddingHorizontal: 10, borderWidth: StyleSheet.hairlineWidth, borderRadius: radii.medium, fontFamily: typography.editorial, fontSize: 42, fontVariant: ['tabular-nums'] },
  goalSlider: { height: 48, paddingHorizontal: 12, justifyContent: 'center' },
  goalTrack: { height: 4, borderRadius: 2, justifyContent: 'center' },
  goalFill: { height: 4, borderRadius: 2 },
  goalThumb: { position: 'absolute', marginLeft: -11, width: 22, height: 22, borderRadius: 11 },
  goalLabel: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  goalActions: { paddingTop: 12, gap: 4 },
  goalRemove: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  favoritesSection: { gap: 12, paddingTop: 4 },
  favoriteSlots: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-evenly', gap: 12, paddingHorizontal: 14, paddingTop: 10 },
  favoriteSlotWrap: { flex: 1, maxWidth: 96 },
  favoriteSlot: { width: '100%', aspectRatio: 2 / 3, borderRadius: 6, alignItems: 'center', justifyContent: 'center' },
  favoriteCover: { width: '100%', height: '100%', borderRadius: 6 },
  removeFavorite: { position: 'absolute', top: -12, right: -10, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  favoriteShelf: { height: 28, overflow: 'hidden', borderRadius: 3, marginTop: -13 },
  favoriteWood: { position: 'absolute', width: '104%', left: '-2%', height: 330, top: -153 },
  favoriteOption: { minHeight: 84, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  favoriteOptionCover: { width: 42, height: 63, borderRadius: 4 },
  favoriteOptionCopy: { flex: 1, gap: 4 },
  favoriteOptionTitle: { color: colors.ink, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  favoriteOptionAuthor: { color: colors.muted, fontSize: 13 },
  screen: { flex: 1 },
  hero: { minHeight: 174, paddingBottom: 60, paddingHorizontal: 24 },
  heroHeading: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'flex-end', gap: 12 },
  heroSubtitle: { fontFamily: typography.ui, fontSize: 15, color: colors.inkSoft },
  gearButton: { ...controls.iconButton, backgroundColor: colors.paper, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.line },
  body: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: 16, paddingHorizontal: 18, marginTop: -36 },
  editButton: { ...controls.iconButton, alignSelf: 'flex-start', backgroundColor: colors.softFill },
  editButtonNight: { backgroundColor: darkTheme.surfaceElevated },
  shareArtwork: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 108, justifyContent: 'center' },
  shareImage: { width: 108, height: 108 },
  shareArrow: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.ink },
  profileCard: { gap: 16, padding: 20, borderRadius: 26, borderCurve: 'continuous', backgroundColor: PROFILE_SURFACE, borderWidth: 1, borderColor: colors.lineSubtle },
  nightCard: { backgroundColor: PROFILE_NIGHT_SURFACE, borderColor: darkTheme.border },
  profileRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  profileInfo: { flex: 1, gap: 3 },
  name: { color: colors.ink, fontFamily: typography.editorial, fontSize: 26, lineHeight: 34 },
  quoteWrap: { gap: 8, paddingTop: 16, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.line },
  darkDividerTop: { borderTopColor: darkTheme.borderSubtle },
  quoteText: { color: colors.ink, fontFamily: typography.editorial, fontSize: 18, lineHeight: 27 },
  quoteAuthor: { color: colors.muted, fontFamily: typography.ui, fontSize: 13 },
  journeySection: { gap: 16, padding: 16, borderRadius: 26, borderCurve: 'continuous', backgroundColor: colors.paper, borderWidth: 1, borderColor: colors.lineSubtle },
  journeySectionNight: { backgroundColor: darkTheme.surface, borderColor: darkTheme.border },
  journeyHeading: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  journeyHeadingCopy: { flex: 1, gap: 3 },
  journeyCard: { gap: 10 },
  pagesCard: { minHeight: 100, flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, borderRadius: radii.medium, borderCurve: 'continuous' },
  pagesIcon: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  pagesCopy: { flex: 1, gap: 1 },
  pagesLabel: { color: colors.inkSoft, fontFamily: typography.ui, fontSize: 13, fontWeight: '600' },
  pagesValue: { color: colors.ink, fontFamily: typography.editorial, fontSize: 36, lineHeight: 46, fontVariant: ['tabular-nums'] },
  journeyMutedNight: { color: darkTheme.textMuted },
  journeyValueNight: { color: darkTheme.text },
  metricsRow: { flexDirection: 'row', gap: 8 },
  metricsStack: { flexDirection: 'column' },
  metric: { flexGrow: 1, flexBasis: 0, minWidth: 0, padding: 12, borderRadius: radii.medium, borderCurve: 'continuous', gap: 8 },
  metricHeading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  metricValue: { color: colors.ink, fontFamily: typography.editorial, fontSize: 28, lineHeight: 36, fontVariant: ['tabular-nums'] },
  metricLabel: { color: colors.inkSoft, fontFamily: typography.ui, fontSize: 12, lineHeight: 17 },
  darkDivider: { backgroundColor: darkTheme.border },
  journeyTitle: { color: colors.ink },
  journeyTitleNight: { color: darkTheme.text },
  journeyDescription: { color: colors.inkSoft },
  journeyDescriptionNight: { color: darkTheme.textMuted },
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
