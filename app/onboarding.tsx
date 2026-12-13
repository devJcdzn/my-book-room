import { BookCover } from '@/src/components/book-cover';
import { LibraryWallpaper } from '@/src/components/library-wallpaper';
import { useAppearanceEditor, useLibraryAppearance } from '@/src/hooks/use-library-appearance';
import { enableDiscovery } from '@/src/components/onboarding-tour';
import { CommunityAccess } from '@/src/components/community-access';
import { GoalSlider } from '@/src/components/goal-slider';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { StatusBar } from 'expo-status-bar';
import { useNavigation, type NativeStackNavigationProp } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, ReduceMotion, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppTextInput, FieldError } from '@/src/components/app-text-input';
import { AuthActions } from '@/src/components/auth-actions';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { OnboardingLibraryStage, OnboardingThemeControls } from '@/src/components/onboarding/library-quick-setup';
import { PrimaryButton } from '@/src/components/primary-button';
import { ACCOUNT_SYNC_ENABLED } from '@/src/config/features';
import { getLibrarySheetContrast } from '@/src/library-palette';
import { useAuth } from '@/src/providers/auth-provider';
import { trackEvent } from '@/src/services/analytics';
import { PROFILE_LIMITS, useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
import { resolveAmbience, type AmbienceMode } from '@/src/types/ambience';
import { annualProgress } from '@/src/utils/reading-goal';
import { onboardingStepName, TOUR, validBookmark, type ReaderPath } from '@/src/utils/onboarding';
import { getReadingControlsPalette } from '@/src/utils/reading-session';

const SETUP_STEPS = [0, TOUR.profileSetup, TOUR.librarySetup] as const;

const DEMO_SHELVES = [
  {
    id: 'Biblioteca',
    label: 'Biblioteca',
    tip: 'Toque em uma capa para girar o livro em 3D, abrir os detalhes ou começar a ler.',
  },
  {
    id: 'Quero ler',
    label: 'Quero ler',
    tip: 'Guarde aqui os livros que quer ler depois. Quando começar, leve o livro para a mesa.',
  },
  {
    id: 'Favoritos',
    label: 'Favoritos',
    tip: 'Ao avaliar um livro, toque no coração para guardá-lo aqui, seja qual for a nota.',
  },
] as const;

const PATHS = [
  {
    id: 'organize' as const,
    icon: 'library-outline' as const,
    label: 'Organizar minha biblioteca',
    description: 'Conheça as coleções da estante e adicione seus livros',
  },
  {
    id: 'resume' as const,
    icon: 'bookmark-outline' as const,
    label: 'Retomar um livro',
    description: 'Marque a página atual e leve a leitura para a mesa',
  },
  {
    id: 'wishlist' as const,
    icon: 'book-outline' as const,
    label: 'Escolher minha próxima leitura',
    description: 'Comece montando sua lista de Quero ler',
  },
] as const;

const ACCOUNT_BENEFITS = [
  {
    icon: 'cloud-done-outline' as const,
    title: 'Estante e memórias protegidas',
    description: 'Backup automático na nuvem para não perder nada ao trocar de aparelho.',
  },
  {
    icon: 'people-outline' as const,
    title: 'Comunidade de leitores',
    description: 'Siga amigos, descubra livros e compartilhe seu cantinho quando quiser.',
  },
  {
    icon: 'sparkles-outline' as const,
    title: 'Metas e retrospectivas salvas',
    description: 'Todo o seu histórico de leitura preservado no seu perfil.',
  },
] as const;

const GOAL_PRESETS = [6, 12, 24, 36] as const;

const ROOM = require('@/assets/onboarding/niko-room-cozy.webp');
const easeOut = Easing.bezier(0.23, 1, 0.32, 1);
const transition = FadeIn.duration(180).easing(easeOut).reduceMotion(ReduceMotion.System);

const AMBIENCE_OPTIONS: { id: AmbienceMode; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'day', label: 'Dia' },
  { id: 'sunset', label: 'Ocaso' },
  { id: 'night', label: 'Noite' },
];

type AccountSurface = 'welcome_shortcut' | 'main_flow';

function formatGoalPace(target: number) {
  if (target <= 1) return 'No seu ritmo, sem pressa';
  if (target < 12) {
    const months = Math.round(12 / target);
    return months <= 1 ? 'Quase 1 livro por mês' : `~1 livro a cada ${months} meses`;
  }
  if (target === 12) return '1 livro por mês';
  if (target >= 48) {
    const perWeek = Math.round(target / 52);
    return perWeek <= 1 ? '~1 livro por semana' : `~${perWeek} livros por semana`;
  }
  const perMonth = (target / 12).toFixed(1).replace('.0', '').replace('.', ',');
  return `~${perMonth} livros por mês`;
}

export default function OnboardingScreen() {
  const reducedMotion = useReducedMotion();
  const illustrationEntry = reducedMotion ? transition : FadeInDown.withInitialValues({
    opacity: 0, transform: [{ translateY: 10 }],
  }).duration(240).easing(easeOut);
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<{ '(tabs)': undefined }>>('/');
  const { user, isAuthenticating, syncStatus } = useAuth();
  const step = useLibraryStore(state => state.onboardingStep);
  const restored = useLibraryStore(state => state.onboardingFrameUnlocked);
  const books = useLibraryStore(state => state.books);
  const ambienceMode = useLibraryStore(state => state.ambienceMode);
  const profileName = useLibraryStore(state => state.profile.name);
  const annualGoal = useLibraryStore(state => state.profile.annualGoal);
  const [targetDraft, setTarget] = useState<number>();
  const [nameDraft, setNameDraft] = useState(() => (profileName === 'Leitor(a)' ? '' : profileName));
  const target = targetDraft ?? annualGoal?.target ?? 12;
  const year = annualGoal?.year ?? new Date().getFullYear();
  const night = resolveAmbience(ambienceMode) === 'night';
  const path = useLibraryStore(state => state.onboardingAnswers.path);
  const activeId = useLibraryStore(state => state.activeBookId);
  const book = books.find(item => item.id === activeId);
  const [pageDraft, setPage] = useState<string>();
  const page = pageDraft ?? String(book?.currentPage || '');
  const [totalDraft, setTotalDraft] = useState('');
  const total = book?.totalPages || (/^\d{1,5}$/.test(totalDraft) ? Number(totalDraft) : 0);
  const firstName = profileName === 'Leitor(a)' ? '' : profileName.trim().split(/\s+/)[0];
  const [shelf, setShelf] = useState(0);
  const [accountSurface, setAccountSurface] = useState<AccountSurface>('welcome_shortcut');
  const promptedAccountRef = useRef<string | null>(null);
  const effectiveAccountSurface: AccountSurface =
    accountSurface === 'main_flow' || Boolean(path) ? 'main_flow' : 'welcome_shortcut';

  const setupIndex = SETUP_STEPS.findIndex(item => item === step);
  const backStep =
    step === TOUR.profileSetup ? 0
      : step === TOUR.librarySetup ? TOUR.profileSetup
        : step === TOUR.shelves || step === TOUR.bookmark ? TOUR.librarySetup
          : step === TOUR.account ? (effectiveAccountSurface === 'main_flow' ? TOUR.goal : 0)
            : 0;

  const palette = getReadingControlsPalette(night);
  const dangerColor = night ? darkTheme.danger : colors.danger;
  const libraryAppearance = useLibraryAppearance();
  const libraryContrast = getLibrarySheetContrast(libraryAppearance.palette);

  const completed = step === TOUR.goal ? annualProgress(books, year) : 0;
  const pageValid = validBookmark(page, total);
  const pageInvalid = Boolean(page && total && !pageValid);
  const pagePercent = pageValid && total > 0 ? Math.min(100, Math.round((Number(page) / total) * 100)) : 0;
  const currentDemoShelf = DEMO_SHELVES[shelf] ?? DEMO_SHELVES[0];

  const isLiveLibraryStep = step === TOUR.profileSetup || step === TOUR.shelves;

  const tapHaptic = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
  };

  const trackStepSkip = useCallback((skippedStep: number) => {
    trackEvent('onboarding_step_skipped', {
      step: skippedStep,
      step_name: onboardingStepName(skippedStep),
      ...(path ? { path } : {}),
    });
  }, [path]);

  // Track account prompt view once per entry surface for Himetrica funnel analysis.
  useEffect(() => {
    if (step !== TOUR.account) {
      promptedAccountRef.current = null;
      return;
    }
    const key = `${effectiveAccountSurface}:${user ? 'connected' : 'guest'}`;
    if (promptedAccountRef.current === key) return;
    promptedAccountRef.current = key;
    if (!user) {
      trackEvent('onboarding_account_prompted', { surface: effectiveAccountSurface });
    }
  }, [step, effectiveAccountSurface, user]);

  const commitReaderName = useCallback(() => {
    const clean = nameDraft.trim();
    if (clean && clean !== profileName) {
      useLibraryStore.getState().updateProfile({ name: clean });
    }
  }, [nameDraft, profileName]);

  const go = useCallback((next: number) => {
    Keyboard.dismiss();
    if (step === 0) {
      enableDiscovery();
      useAppearanceEditor.setState({ collection: undefined });
      if (next === TOUR.profileSetup) commitReaderName();
    }
    useLibraryStore.getState().setOnboardingStep(next);
  }, [step, commitReaderName]);

  const enterRoom = (skip = false) => {
    const state = useLibraryStore.getState();
    Keyboard.dismiss();

    if (skip) state.skipOnboarding(Boolean(user));
    else state.completeOnboarding(Boolean(user));
    navigation.reset({ index: 0, routes: [{ name: '(tabs)', state: { index: 0, routes: [{ name: 'index' }] } }] });
  };

  const finishGoalStep = (skipped: boolean) => {
    trackEvent('onboarding_goal_saved', { target: skipped ? 0 : target, skipped });
    if (!skipped) {
      useLibraryStore.getState().updateProfile({ annualGoal: { type: 'annual', target, year } });
    } else {
      trackStepSkip(TOUR.goal);
    }
    if (ACCOUNT_SYNC_ENABLED && !user) {
      setAccountSurface('main_flow');
      go(TOUR.account);
      return;
    }
    enterRoom(false);
  };

  const secondary = (label: string, action: () => void, muted = false, colorOverride?: string) => (
    <Pressable
      accessibilityRole="button"
      disabled={isAuthenticating}
      onPress={action}
      style={({ pressed }) => [styles.secondary, pressed && controls.buttonPressed]}
    >
      <Text
        style={{
          color: colorOverride ?? (muted ? palette.muted : palette.accent),
          fontWeight: '500',
          fontSize: 15,
        }}
      >
        {label}
      </Text>
    </Pressable>
  );

  useEffect(() => {
    if (step >= TOUR.room || step === 0) return;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!isAuthenticating) go(backStep);
      return true;
    });
    return () => listener.remove();
  }, [step, isAuthenticating, go, backStep]);

  const choosePath = (selectedPath: ReaderPath) => {
    setPage(undefined);
    setTotalDraft('');
    tapHaptic();
    trackEvent('onboarding_path_selected', { path: selectedPath });
    useAppearanceEditor.setState({ collection: selectedPath === 'wishlist' ? 'want-to-read' : undefined });
    const store = useLibraryStore.getState();
    store.setOnboardingAnswers({ path: selectedPath });
    if (selectedPath === 'organize') {
      setShelf(0);
      go(TOUR.shelves);
      return;
    }
    const timer = store.activeReadingTimer;
    go(timer && store.selectActiveBook(timer.bookId) ? TOUR.memory : TOUR.library);
  };

  const handleProfileSetupContinue = () => {
    trackEvent('onboarding_library_customized', {
      theme_preset: libraryAppearance.themePresetId ?? 'custom',
      ambience: ambienceMode,
      lights_on: libraryAppearance.fairyLightsActive,
    });
    go(TOUR.librarySetup);
  };

  /* ───────────────────────────────────────────────────────────────────────────
   * Full-bleed Live Library Canvas + Warm Paper Sheet (profileSetup & shelves)
   * ─────────────────────────────────────────────────────────────────────────── */
  if (isLiveLibraryStep) {
    const stageDark = libraryAppearance.isDarkSurface;
    const stageText = libraryAppearance.palette.text;
    const stageMuted = libraryAppearance.palette.mutedText;
    const stageTrackColor = stageDark ? 'rgba(255, 255, 255, 0.24)' : 'rgba(50, 37, 31, 0.18)';

    return (
      <View style={[styles.screen, { backgroundColor: libraryAppearance.palette.background }]}>
        <StatusBar animated style={stageDark ? 'light' : 'dark'} />

        <View style={styles.liveStage}>
          <LibraryWallpaper
            effectId={libraryAppearance.wallpaperId}
            isDarkSurface={stageDark}
            ambience={libraryAppearance.sceneAmbience}
            lightsOn={libraryAppearance.lightsOn}
            fairyLights={libraryAppearance.fairyLightsActive}
          />

          <View style={[styles.navigation, { paddingTop: insets.top }]}>
            <View style={styles.navSlot}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel="Voltar"
                disabled={isAuthenticating}
                style={({ pressed }) => [
                  styles.stageBackBtn,
                  { backgroundColor: libraryContrast.iconChipBg },
                  pressed && controls.buttonPressed,
                ]}
                onPress={() => go(backStep)}
              >
                <Ionicons name="chevron-back" size={20} color={stageText} accessible={false} />
              </Pressable>
            </View>

            {setupIndex >= 0 ? (
              <View
                accessible
                accessibilityLabel={`Etapa ${setupIndex + 1} de ${SETUP_STEPS.length}`}
                style={styles.progressSegments}
              >
                {SETUP_STEPS.map((item, index) => (
                  <View
                    key={item}
                    style={[
                      styles.segment,
                      index === setupIndex && styles.segmentActive,
                      { backgroundColor: index <= setupIndex ? stageText : stageTrackColor },
                    ]}
                  />
                ))}
              </View>
            ) : (
              <Text style={[styles.wordmark, { color: stageText }]}>nookly</Text>
            )}

            <View style={styles.navSlotEnd}>
              {step === TOUR.shelves
                ? secondary('Pular', () => { trackStepSkip(TOUR.shelves); go(TOUR.goal); }, true, stageMuted)
                : secondary('Pular', () => { trackStepSkip(step); enterRoom(true); }, true, stageMuted)}
            </View>
          </View>

          <OnboardingLibraryStage
            shelfTitle={step === TOUR.shelves ? currentDemoShelf.label : undefined}
            showShelfChevron={step === TOUR.shelves}
            onPressShelfTitle={
              step === TOUR.shelves
                ? () => {
                  tapHaptic();
                  setShelf((prev) => (prev + 1) % DEMO_SHELVES.length);
                }
                : undefined
            }
          />
        </View>

        <View
          style={[
            styles.liveSheet,
            {
              backgroundColor: palette.background,
              borderTopColor: palette.border,
              paddingBottom: Math.max(insets.bottom, 16),
            },
          ]}
        >
          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.liveSheetScroll}
          >
            <Animated.View key={step} entering={transition} style={styles.liveSheetBody}>
              {/* Universal Step 2: Library Style & Ambience */}
              {step === TOUR.profileSetup ? (
                <>
                  <View style={styles.sheetHeadingBlock}>
                    <Text accessibilityRole="header" style={[styles.sheetTitle, { color: palette.text }]}>
                      {firstName ? `${firstName}, escolha o estilo da estante` : 'Sua estante, seu estilo'}
                    </Text>
                    <Text style={[styles.sheetSubcopy, { color: palette.muted }]}>
                      Escolha o clima inicial. Depois, em Aparência, você personaliza cada detalhe.
                    </Text>
                  </View>

                  <OnboardingThemeControls
                    night={night}
                    borderColor={palette.border}
                    textColor={palette.text}
                    mutedColor={palette.muted}
                    accentColor={palette.accent}
                  />

                  <View style={styles.ambienceRow}>
                    <Text style={[styles.ambienceLabel, { color: palette.muted }]}>Ambiente</Text>
                    <View style={styles.ambienceChips}>
                      {AMBIENCE_OPTIONS.map((opt) => {
                        const selected = ambienceMode === opt.id;
                        return (
                          <Pressable
                            key={opt.id}
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            onPress={() => {
                              tapHaptic();
                              useLibraryStore.getState().setAmbienceMode(opt.id);
                            }}
                            style={({ pressed }) => [
                              styles.ambienceChip,
                              selected && { backgroundColor: palette.selection },
                              pressed && controls.buttonPressed,
                            ]}
                          >
                            <Text
                              style={[
                                styles.ambienceChipLabel,
                                { color: selected ? palette.accent : palette.muted },
                                selected && styles.ambienceChipLabelActive,
                              ]}
                            >
                              {opt.label}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </View>
                </>
              ) : null}

              {/* Organize Path: Live Shelves Preview -> Direct to Real Catalog */}
              {step === TOUR.shelves ? (
                <>
                  <Text accessibilityRole="header" style={[styles.sheetTitle, { color: palette.text }]}>
                    Três estantes, um acervo
                  </Text>
                  <SegmentedTabs
                    items={DEMO_SHELVES.map((item) => ({ id: item.id, label: item.label }))}
                    isNight={night}
                    selected={currentDemoShelf.id}
                    onSelect={(selectedId) => {
                      const nextIndex = DEMO_SHELVES.findIndex((item) => item.id === selectedId);
                      if (nextIndex >= 0) setShelf(nextIndex);
                    }}
                  />
                  <Animated.Text
                    key={shelf}
                    entering={transition}
                    accessibilityLiveRegion="polite"
                    style={[styles.sheetEditorialCopy, { color: palette.muted }]}
                  >
                    {currentDemoShelf.tip}
                  </Animated.Text>
                </>
              ) : null}
            </Animated.View>
          </ScrollView>

          <View style={styles.liveSheetFooter}>
            {step === TOUR.profileSetup ? (
              <PrimaryButton label="Continuar" isNight={night} onPress={handleProfileSetupContinue} />
            ) : null}
            {step === TOUR.shelves ? (
              <>
                <PrimaryButton
                  label="Adicionar meu primeiro livro"
                  isNight={night}
                  onPress={() => go(TOUR.library)}
                />
                {secondary('Adicionar depois', () => { trackStepSkip(TOUR.shelves); go(TOUR.goal); }, true)}
              </>
            ) : null}
          </View>
        </View>
      </View>
    );
  }

  /* ───────────────────────────────────────────────────────────────────────────
   * Warm Editorial Paper Steps (Welcome, Path Choice, Bookmark, Goal, Account)
   * ─────────────────────────────────────────────────────────────────────────── */
  const paperTrackColor = palette.border;

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.screen, { backgroundColor: palette.background, paddingTop: insets.top }]}
    >
      <StatusBar animated style={night ? 'light' : 'dark'} />

      <View style={styles.navigation}>
        <View style={styles.navSlot}>
          {step !== 0 && step !== TOUR.goal ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Voltar"
              disabled={isAuthenticating}
              style={({ pressed }) => [styles.plainBackBtn, pressed && controls.buttonPressed]}
              onPress={() => go(backStep)}
            >
              <Ionicons name="chevron-back" size={23} color={palette.text} accessible={false} />
            </Pressable>
          ) : null}
        </View>

        {setupIndex >= 0 ? (
          <View
            accessible
            accessibilityLabel={`Etapa ${setupIndex + 1} de ${SETUP_STEPS.length}`}
            style={styles.progressSegments}
          >
            {SETUP_STEPS.map((item, index) => (
              <View
                key={item}
                style={[
                  styles.segment,
                  index === setupIndex && styles.segmentActive,
                  { backgroundColor: index <= setupIndex ? palette.accent : paperTrackColor },
                ]}
              />
            ))}
          </View>
        ) : (
          <Text style={[styles.wordmark, { color: palette.accent }]}>nookly</Text>
        )}

        <View style={styles.navSlotEnd}>
          {step !== TOUR.goal && step !== TOUR.account
            ? secondary('Pular', () => { trackStepSkip(step); enterRoom(true); }, true)
            : null}
        </View>
      </View>

      <FormScrollView key={step} contentContainerStyle={[styles.content, styles.contentCentered]}>
        <Animated.View entering={illustrationEntry} style={styles.stage}>
          {/* STEP 0: Welcome & Name */}
          {step === 0 ? (
            <View style={styles.welcomeStage}>
              <Image
                source={require('@/assets/onboarding/niko-welcome.webp')}
                style={styles.nikoArt}
                contentFit="contain"
                accessible={false}
              />
              <View style={styles.centeredHeading}>
                <Text accessibilityRole="header" style={[styles.welcomeTitle, { color: palette.text }]}>
                  Como posso te chamar?
                </Text>
                <Text style={[styles.welcomeBody, { color: palette.muted }]}>
                  Sou o Niko. Vamos preparar seu cantinho juntos?
                </Text>
              </View>
              <View style={styles.fieldBlock}>
                <AppTextInput
                  accessibilityLabel="Seu nome ou apelido"
                  autoCapitalize="words"
                  keyboardAppearance={night ? 'dark' : 'light'}
                  maxLength={PROFILE_LIMITS.name}
                  placeholder="Seu nome ou apelido"
                  placeholderTextColor={palette.muted}
                  value={nameDraft}
                  onChangeText={setNameDraft}
                  returnKeyType="next"
                  onSubmitEditing={() => go(TOUR.profileSetup)}
                  style={[
                    styles.inputField,
                    {
                      color: palette.text,
                      backgroundColor: palette.surface,
                      borderColor: palette.border,
                    },
                  ]}
                />
                <Text style={[styles.caption, { color: palette.muted, textAlign: 'center' }]}>
                  Opcional · Aparece no seu perfil.
                </Text>
              </View>
            </View>
          ) : null}

          {/* STEP 4: Choose Reader Path */}
          {step === TOUR.librarySetup ? (
            <View style={styles.sectionStage}>
              <View style={styles.pathHero}>
                <Image
                  source={require('@/assets/onboarding/niko-reading.webp')}
                  style={styles.nikoReading}
                  contentFit="contain"
                  accessible={false}
                />
                <Text accessibilityRole="header" style={[styles.titleCentered, { color: palette.text }]}>
                  {firstName ? `${firstName}, por onde quer começar?` : 'Por onde você quer começar?'}
                </Text>
              </View>
              <View style={[styles.choiceList, { borderTopColor: palette.border }]}>
                {PATHS.map((item) => (
                  <Pressable
                    key={item.id}
                    accessibilityRole="button"
                    accessibilityLabel={`${item.label}. ${item.description}`}
                    onPress={() => choosePath(item.id)}
                    style={({ pressed }) => [
                      styles.choiceRow,
                      { borderBottomColor: palette.border },
                      pressed && controls.buttonPressed,
                    ]}
                  >
                    <Ionicons name={item.icon} size={21} color={palette.accent} accessible={false} />
                    <View style={styles.choiceCopy}>
                      <Text style={[styles.choiceTitle, { color: palette.text }]}>{item.label}</Text>
                      <Text style={[styles.choiceDescription, { color: palette.muted }]}>{item.description}</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={17} color={palette.muted} accessible={false} />
                  </Pressable>
                ))}
              </View>
            </View>
          ) : null}

          {/* STEP 3: Bookmark Current Page */}
          {step === TOUR.bookmark && book ? (
            <View style={styles.welcomeStage}>
              <View style={styles.bookmarkCoverShadow}>
                <BookCover
                  bookId={book.id}
                  color={book.coverColor}
                  coverUrl={book.coverUrl}
                  artwork={book.artwork}
                  style={styles.cover}
                >
                  {!book.coverUrl ? (
                    <Text numberOfLines={4} style={styles.coverFallbackTitle}>{book.title}</Text>
                  ) : null}
                </BookCover>
              </View>

              <View style={styles.centeredHeading}>
                <Text accessibilityRole="header" style={[styles.welcomeTitle, { color: palette.text }]}>
                  Onde você parou?
                </Text>
                <Text style={[styles.welcomeBody, { color: palette.muted }]}>
                  {book.author ? `${book.title} · ${book.author}` : book.title}
                </Text>
              </View>

              <View style={styles.bookmarkInputs}>
                {!book.totalPages ? (
                  <AppTextInput
                    accessibilityLabel="Total de páginas"
                    placeholder="Total de páginas do livro"
                    keyboardType="number-pad"
                    keyboardAppearance={night ? 'dark' : 'light'}
                    maxLength={5}
                    value={totalDraft}
                    onChangeText={setTotalDraft}
                    placeholderTextColor={palette.muted}
                    style={[
                      styles.inputField,
                      {
                        color: palette.text,
                        backgroundColor: palette.surface,
                        borderColor: palette.border,
                      },
                    ]}
                  />
                ) : null}

                <View
                  style={[
                    styles.pageCard,
                    {
                      backgroundColor: palette.surface,
                      borderColor: pageInvalid ? dangerColor : palette.border,
                    },
                  ]}
                >
                  <View style={styles.pageRow}>
                    <Text style={[styles.pageLabel, { color: palette.muted }]}>Página</Text>
                    <AppTextInput
                      accessibilityLabel="Página atual"
                      placeholder="—"
                      selectTextOnFocus
                      keyboardType="number-pad"
                      keyboardAppearance={night ? 'dark' : 'light'}
                      maxLength={5}
                      value={page}
                      onChangeText={setPage}
                      placeholderTextColor={palette.muted}
                      style={[styles.pageInput, { color: palette.text }]}
                    />
                    {total > 0 ? (
                      <Text style={[styles.pageTotal, { color: palette.muted }]}>de {total}</Text>
                    ) : null}
                  </View>

                  {pageValid && total > 0 ? (
                    <View style={styles.pageProgressRow}>
                      <View style={[styles.goalTrack, { flex: 1, backgroundColor: palette.border }]}>
                        <View style={[styles.goalTrackFill, { width: `${pagePercent}%`, backgroundColor: palette.accent }]} />
                      </View>
                      <Text style={[styles.pagePercentText, { color: palette.accent }]}>{pagePercent}%</Text>
                    </View>
                  ) : null}
                </View>

                {pageInvalid ? (
                  <View style={styles.errorCenter}>
                    <FieldError message={`Escolha uma página entre 1 e ${total}.`} isNight={night} />
                  </View>
                ) : null}
              </View>
            </View>
          ) : null}

          {/* STEP 15: Annual Reading Goal */}
          {step === TOUR.goal ? (
            <View style={styles.goalStage}>
              <View style={styles.goalHero}>
                <Image
                  source={require('@/assets/onboarding/book-stack.webp')}
                  style={styles.stepArt}
                  contentFit="contain"
                  accessible={false}
                />
                <View style={styles.centeredHeading}>
                  <Text accessibilityRole="header" style={[styles.titleCentered, { color: palette.text }]}>
                    {path === 'wishlist' ? 'Uma meta para suas leituras?' : 'Quantos livros neste ano?'}
                  </Text>
                  <Text style={[styles.subtitleCentered, { color: palette.muted }]}>
                    Ela avança a cada livro concluído e pode mudar quando quiser.
                  </Text>
                </View>
              </View>

              <View style={styles.goalCenter}>
                <Text accessibilityLiveRegion="polite" style={[styles.goalQuantity, { color: palette.text }]}>
                  {target}
                </Text>
                <Text style={[styles.goalUnit, { color: palette.muted }]}>
                  {target === 1 ? 'livro em ' : 'livros em '}{year} · {formatGoalPace(target)}
                </Text>
              </View>

              <View style={styles.goalControls}>
                <View style={styles.presetChipsRow}>
                  {GOAL_PRESETS.map((preset) => {
                    const active = target === preset;
                    return (
                      <Pressable
                        key={preset}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={`Meta de ${preset} livros`}
                        onPress={() => {
                          tapHaptic();
                          setTarget(preset);
                        }}
                        style={({ pressed }) => [
                          styles.goalPresetChip,
                          {
                            backgroundColor: active ? palette.selection : 'transparent',
                            borderColor: active ? 'transparent' : palette.border,
                          },
                          pressed && controls.buttonPressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.goalPresetLabel,
                            { color: active ? palette.accent : palette.muted },
                            active && styles.ambienceChipLabelActive,
                          ]}
                        >
                          {preset}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <GoalSlider
                  value={target}
                  maximum={Math.max(60, annualGoal?.target ?? 0)}
                  isNight={night}
                  onChange={setTarget}
                />
              </View>

              {completed > 0 ? (
                <View style={styles.goalProgressBlock}>
                  <View
                    accessible
                    accessibilityRole="progressbar"
                    accessibilityLabel="Progresso da meta anual"
                    accessibilityValue={{ min: 0, max: target, now: Math.min(completed, target) }}
                    style={[styles.goalTrack, { backgroundColor: palette.border }]}
                  >
                    <View
                      style={[
                        styles.goalTrackFill,
                        { width: `${Math.min(1, completed / target) * 100}%`, backgroundColor: palette.accent },
                      ]}
                    />
                  </View>
                  <Text style={[styles.caption, { color: palette.muted, textAlign: 'center' }]}>
                    {completed} {completed === 1 ? 'livro concluído' : 'livros concluídos'} · Meta de {target}
                  </Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {/* STEP 6: Account & Community Invitation (welcome shortcut OR main flow) */}
          {step === TOUR.account ? (
            <View style={styles.readyStage}>
              <View style={styles.accountHero}>
                <Image source={ROOM} style={styles.room} contentFit="contain" accessible={false} />
                <View style={styles.centeredHeading}>
                  <Text accessibilityRole="header" style={[styles.titleCentered, { color: palette.text }]}>
                    {user
                      ? 'Sua biblioteca conectada'
                      : effectiveAccountSurface === 'main_flow'
                        ? 'Guarde seu cantinho e entre na comunidade'
                        : 'Bem-vindo de volta'}
                  </Text>
                  <Text style={[styles.subtitleCentered, { color: palette.muted }]}>
                    {user
                      ? syncStatus === 'synced'
                        ? 'Tudo está sincronizado e protegido na nuvem.'
                        : syncStatus === 'syncing'
                          ? 'Sincronizando sua biblioteca...'
                          : syncStatus === 'conflict'
                            ? 'Abra Conta no perfil para escolher qual versão manter.'
                            : 'Sua conta está conectada neste aparelho.'
                      : effectiveAccountSurface === 'main_flow'
                        ? 'Crie uma conta gratuita em segundos — ou continue só neste aparelho se preferir.'
                        : 'Entre na sua conta para restaurar seus livros, estante e anotações.'}
                  </Text>
                </View>
              </View>

              {!user && effectiveAccountSurface === 'main_flow' ? (
                <View style={[styles.benefitList, { borderTopColor: palette.border }]}>
                  {ACCOUNT_BENEFITS.map((benefit) => (
                    <View
                      key={benefit.title}
                      style={[styles.benefitRow, { borderBottomColor: palette.border }]}
                    >
                      <Ionicons name={benefit.icon} size={19} color={palette.accent} accessible={false} />
                      <View style={styles.benefitCopy}>
                        <Text style={[styles.benefitTitle, { color: palette.text }]}>{benefit.title}</Text>
                        <Text style={[styles.caption, { color: palette.muted }]}>{benefit.description}</Text>
                      </View>
                    </View>
                  ))}
                </View>
              ) : null}

              {user ? <CommunityAccess night={night} /> : null}

              {!user && ACCOUNT_SYNC_ENABLED ? (
                <View style={styles.authWrap}>
                  <AuthActions isNight={night} showDescription={false} indicatorColor={palette.accent} />
                </View>
              ) : null}
            </View>
          ) : null}
        </Animated.View>
      </FormScrollView>

      <View
        style={[
          styles.footer,
          { paddingBottom: Math.max(insets.bottom, 14) },
        ]}
      >
        {step === 0 ? (
          <>
            <PrimaryButton label="Continuar" isNight={night} onPress={() => go(TOUR.profileSetup)} />
            {ACCOUNT_SYNC_ENABLED && !user
              ? secondary('Já tenho uma conta', () => {
                setAccountSurface('welcome_shortcut');
                go(TOUR.account);
              })
              : null}
          </>
        ) : null}

        {step === TOUR.librarySetup
          ? secondary('Importar biblioteca de um arquivo', () => choosePath('import'), true)
          : null}

        {step === TOUR.bookmark && book ? (
          <>
            <PrimaryButton
              label="Marcar página"
              isNight={night}
              disabled={!pageValid}
              onPress={() => {
                const store = useLibraryStore.getState();
                if (!book.totalPages) store.updateTotalPages(book.id, total);
                store.updateProgress(book.id, Number(page));
                go(TOUR.start);
              }}
            />
            {secondary(
              book.currentPage ? `Manter página ${book.currentPage}` : 'Ainda não comecei',
              () => go(TOUR.start),
              true,
            )}
          </>
        ) : null}

        {step === TOUR.goal ? (
          <>
            <PrimaryButton
              label="Salvar meta"
              isNight={night}
              onPress={() => finishGoalStep(false)}
            />
            {secondary('Agora não', () => finishGoalStep(true), true)}
          </>
        ) : null}

        {step === TOUR.account ? (
          user ? (
            <PrimaryButton
              label={effectiveAccountSurface === 'main_flow' || restored ? 'Abrir minha sala' : 'Continuar'}
              disabled={isAuthenticating || syncStatus === 'syncing'}
              isNight={night}
              onPress={() => {
                trackEvent('onboarding_account_action', {
                  action: restored ? 'restored' : 'connected',
                  surface: effectiveAccountSurface,
                });
                if (effectiveAccountSurface === 'main_flow' || restored) enterRoom(false);
                else go(TOUR.profileSetup);
              }}
            />
          ) : (
            secondary(
              effectiveAccountSurface === 'main_flow'
                ? 'Continuar sem conta por enquanto'
                : 'Continuar sem conta',
              () => {
                trackEvent('onboarding_account_action', {
                  action: 'continued_without_account',
                  surface: effectiveAccountSurface,
                });
                if (effectiveAccountSurface === 'main_flow') enterRoom(false);
                else go(TOUR.profileSetup);
              },
              true,
            )
          )
        ) : null}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  navigation: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    minHeight: 52,
    justifyContent: 'space-between',
    zIndex: 5,
  },
  navSlot: {
    width: 68,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  navSlotEnd: {
    width: 68,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  plainBackBtn: {
    width: 44,
    height: 44,
    marginLeft: -8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordmark: {
    fontFamily: typography.editorial,
    fontSize: 26,
    letterSpacing: -0.3,
  },
  progressSegments: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  segment: {
    width: 14,
    height: 4,
    borderRadius: 2,
  },
  segmentActive: {
    width: 26,
  },

  /* Full-bleed live library mode */
  liveStage: {
    flex: 1,
    minHeight: 268,
    overflow: 'hidden',
  },
  liveSheet: {
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    borderCurve: 'continuous',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 22,
    maxHeight: '62%',
  },
  liveSheetScroll: {
    paddingHorizontal: 24,
    paddingBottom: 14,
  },
  liveSheetBody: {
    gap: 16,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },
  sheetHeadingBlock: {
    gap: 5,
  },
  sheetTitle: {
    fontFamily: typography.editorial,
    fontSize: 27,
    lineHeight: 33,
  },
  sheetSubcopy: {
    fontSize: 14.5,
    lineHeight: 20.5,
  },
  sheetEditorialCopy: {
    fontSize: 15,
    lineHeight: 22,
    minHeight: 66,
  },
  ambienceRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  ambienceLabel: {
    fontSize: 13.5,
    fontWeight: '500',
  },
  ambienceChips: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  ambienceChip: {
    minHeight: 32,
    paddingHorizontal: 10,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ambienceChipLabel: {
    fontSize: 13,
    fontWeight: '500',
  },
  ambienceChipLabelActive: {
    fontWeight: '600',
  },
  liveSheetFooter: {
    paddingHorizontal: 24,
    paddingTop: 6,
    gap: 4,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },

  /* Warm Editorial Paper Steps */
  content: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 24,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },
  contentCentered: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  stage: {
    gap: 18,
  },
  centeredHeading: {
    alignItems: 'center',
    gap: 6,
  },
  welcomeStage: {
    alignItems: 'center',
    gap: 16,
    paddingVertical: 8,
  },
  nikoArt: {
    width: '100%',
    height: 196,
  },
  nikoReading: {
    width: '100%',
    height: 160,
  },
  welcomeTitle: {
    fontFamily: typography.editorial,
    fontSize: 31,
    lineHeight: 37,
    textAlign: 'center',
  },
  welcomeBody: {
    fontSize: 15.5,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 320,
  },
  fieldBlock: {
    width: '100%',
    gap: 8,
    marginTop: 4,
  },
  inputField: {
    width: '100%',
    minHeight: 54,
    paddingHorizontal: 16,
    fontSize: 16.5,
    borderRadius: radii.medium,
    borderWidth: 1,
  },
  caption: {
    fontSize: 13,
    lineHeight: 18.5,
  },
  sectionStage: {
    gap: 20,
  },
  pathHero: {
    alignItems: 'center',
    gap: 12,
  },
  titleCentered: {
    fontFamily: typography.editorial,
    fontSize: 29,
    lineHeight: 35,
    textAlign: 'center',
  },
  subtitleCentered: {
    fontSize: 14.5,
    lineHeight: 21,
    textAlign: 'center',
    maxWidth: 330,
  },
  choiceList: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  choiceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 70,
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  choiceCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  choiceTitle: {
    fontSize: 16.5,
    fontWeight: '600',
    lineHeight: 21,
  },
  choiceDescription: {
    fontSize: 13,
    lineHeight: 18,
  },
  bookmarkCoverShadow: {
    borderRadius: 8,
    boxShadow: '0px 8px 20px rgba(24, 16, 10, 0.2)',
  },
  cover: {
    width: 122,
    height: 182,
    borderRadius: 8,
    borderCurve: 'continuous',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 10,
    overflow: 'hidden',
  },
  coverFallbackTitle: {
    fontFamily: typography.editorial,
    color: colors.paper,
    fontSize: 15,
    lineHeight: 20,
    textAlign: 'center',
  },
  bookmarkInputs: {
    width: '100%',
    gap: 10,
  },
  pageCard: {
    width: '100%',
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: 1,
    paddingHorizontal: 18,
    paddingVertical: 10,
    gap: 8,
  },
  pageRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pageLabel: {
    fontSize: 14.5,
    fontWeight: '500',
  },
  pageInput: {
    flex: 1,
    minHeight: 46,
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  pageTotal: {
    fontSize: 14.5,
    fontVariant: ['tabular-nums'],
  },
  pageProgressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingBottom: 2,
  },
  pagePercentText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  errorCenter: {
    alignItems: 'center',
  },
  readyStage: {
    gap: 18,
  },
  accountHero: {
    alignItems: 'center',
    gap: 12,
  },
  room: {
    width: '100%',
    height: 152,
  },
  benefitList: {
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  benefitRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  benefitCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  benefitTitle: {
    fontSize: 14.5,
    fontWeight: '600',
    lineHeight: 19,
  },
  authWrap: {
    marginTop: 2,
  },
  goalStage: {
    gap: 20,
  },
  goalHero: {
    alignItems: 'center',
    gap: 12,
  },
  stepArt: {
    width: '100%',
    height: 112,
  },
  goalCenter: {
    alignItems: 'center',
    gap: 4,
  },
  goalQuantity: {
    fontFamily: typography.editorial,
    fontSize: 64,
    lineHeight: 70,
    fontVariant: ['tabular-nums'],
  },
  goalUnit: {
    fontSize: 14.5,
    textAlign: 'center',
  },
  goalControls: {
    gap: 14,
  },
  presetChipsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 8,
  },
  goalPresetChip: {
    minWidth: 56,
    minHeight: 36,
    paddingHorizontal: 14,
    borderRadius: radii.full,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  goalPresetLabel: {
    fontSize: 14,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  goalProgressBlock: {
    gap: 8,
  },
  goalTrack: {
    height: 5,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  goalTrackFill: {
    height: '100%',
    borderRadius: radii.full,
  },
  footer: {
    paddingHorizontal: 24,
    paddingTop: 10,
    gap: 4,
    width: '100%',
    maxWidth: 540,
    alignSelf: 'center',
  },
  secondary: {
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
