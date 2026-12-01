import { GoalSlider } from '@/src/components/goal-slider';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { router, useNavigation, type NativeStackNavigationProp } from 'expo-router';
import { useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, ReduceMotion, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppTextInput } from '@/src/components/app-text-input';
import { AuthActions } from '@/src/components/auth-actions';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { LibraryQuickSetup } from '@/src/components/onboarding/library-quick-setup';
import { PrimaryButton } from '@/src/components/primary-button';
import { ACCOUNT_SYNC_ENABLED } from '@/src/config/features';
import { useAuth } from '@/src/providers/auth-provider';
import { PROFILE_LIMITS, useLibraryStore } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import { resolveAmbience, type AmbienceMode } from '@/src/types/ambience';
import { annualProgress } from '@/src/utils/reading-goal';
import {
  HABIT_QUESTIONS,
  TOUR,
  getOnboardingMessage,
  onboardingIntroProgress,
  onboardingPhase,
} from '@/src/utils/onboarding';
import { getReadingControlsPalette } from '@/src/utils/reading-session';

const NIKO = require('@/assets/onboarding/niko-welcome.webp');
const ROOM = require('@/assets/onboarding/niko-room-cozy.webp');
const easeOut = Easing.bezier(0.23, 1, 0.32, 1);
const transition = FadeIn.duration(180).easing(easeOut).reduceMotion(ReduceMotion.System);
const illustrations: Record<number, number> = {
  0: NIKO,
  1: require('@/assets/onboarding/niko-rhythm.webp'),
  2: require('@/assets/onboarding/niko-intention.webp'),
  3: require('@/assets/onboarding/niko-moment.webp'),
};

const AMBIENCE_SEGMENTS: { id: AmbienceMode; label: string }[] = [
  { id: 'auto', label: 'Auto' },
  { id: 'day', label: 'Dia' },
  { id: 'sunset', label: 'Ocaso' },
  { id: 'night', label: 'Noite' },
];

export default function OnboardingScreen() {
  const reducedMotion = useReducedMotion();
  const illustrationEntry = reducedMotion ? transition : FadeInDown.withInitialValues({
    opacity: 0, transform: [{ translateY: 10 }],
  }).duration(240).easing(easeOut);
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<{ '(tabs)': undefined }>>('/');
  const { user, isAuthenticating, syncStatus } = useAuth();
  const step = useLibraryStore(state => state.onboardingStep);
  const answers = useLibraryStore(state => state.onboardingAnswers);
  const books = useLibraryStore(state => state.books);
  const ambienceMode = useLibraryStore(state => state.ambienceMode);
  const profileName = useLibraryStore(state => state.profile.name);
  const annualGoal = useLibraryStore(state => state.profile.annualGoal);
  const [targetDraft, setTarget] = useState<number>();
  const [nameDraft, setNameDraft] = useState(() => (profileName === 'Leitor(a)' ? '' : profileName));
  const target = targetDraft ?? annualGoal?.target ?? 12;
  const year = annualGoal?.year ?? new Date().getFullYear();
  const question = step >= 1 && step <= HABIT_QUESTIONS.length ? HABIT_QUESTIONS[step - 1] : undefined;
  const night = resolveAmbience(ambienceMode) === 'night';
  const palette = getReadingControlsPalette(night);
  const message = getOnboardingMessage(answers);
  const phase = onboardingPhase(step);
  const introProgress = onboardingIntroProgress(step);
  const completed = step === TOUR.goal ? annualProgress(books, year) : 0;
  const trimmedReaderName = nameDraft.trim();

  const tapHaptic = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
  };

  const commitReaderName = () => {
    const clean = nameDraft.trim();
    if (clean && clean !== profileName) {
      useLibraryStore.getState().updateProfile({ name: clean });
    }
  };

  const go = (next: number) => {
    Keyboard.dismiss();
    if (step === TOUR.profileSetup) commitReaderName();
    useLibraryStore.getState().setOnboardingStep(next);
  };

  const enterRoom = (skip = false) => {
    const state = useLibraryStore.getState();
    Keyboard.dismiss();
    if (step === TOUR.profileSetup) commitReaderName();
    if (skip) state.skipOnboarding();
    else state.completeOnboarding();
    navigation.reset({ index: 0, routes: [{ name: '(tabs)', state: { index: 0, routes: [{ name: 'index' }] } }] });
  };

  const secondary = (label: string, action: () => void, muted = false) => (
    <Pressable
      accessibilityRole="button"
      disabled={isAuthenticating}
      onPress={action}
      style={({ pressed }) => [styles.secondary, pressed && controls.buttonPressed]}
    >
      <Text style={{ color: muted ? palette.muted : palette.accent, fontWeight: '500', fontSize: 15 }}>
        {label}
      </Text>
    </Pressable>
  );

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      style={[styles.screen, { backgroundColor: palette.background, paddingTop: insets.top }]}
    >
      {/* Minimalist top bar: quiet back chevron, slender hairline progress, subtle skip */}
      <View style={styles.navigation}>
        <View style={styles.navSlot}>
          {step > 0 && step !== TOUR.goal ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Voltar"
              disabled={isAuthenticating}
              onPress={() => go(step - 1)}
              style={({ pressed }) => [styles.iconBtn, pressed && controls.buttonPressed]}
            >
              <Ionicons name="chevron-back" size={22} color={palette.text} accessible={false} />
            </Pressable>
          ) : null}
        </View>

        <View style={styles.progressSlot}>
          {step > 0 ? (
            <View
              accessible
              accessibilityRole="progressbar"
              accessibilityLabel={phase.label}
              accessibilityValue={{ min: 0, max: 100, now: Math.round(introProgress.ratio * 100) }}
              style={[styles.track, { backgroundColor: palette.border }]}
            >
              <View
                style={[
                  styles.trackFill,
                  {
                    width: `${Math.round(introProgress.ratio * 100)}%`,
                    backgroundColor: palette.accent,
                  },
                ]}
              />
            </View>
          ) : null}
        </View>

        <View style={[styles.navSlot, styles.navSlotEnd]}>
          {step > 0 && step !== TOUR.account ? (
            <Pressable
              accessibilityRole="button"
              disabled={isAuthenticating}
              onPress={() => enterRoom(true)}
              style={({ pressed }) => [styles.skipTopBtn, pressed && controls.buttonPressed]}
            >
              <Text style={[styles.skipTopLabel, { color: palette.muted }]}>Pular</Text>
            </Pressable>
          ) : null}
        </View>
      </View>

      <FormScrollView
        key={step}
        contentContainerStyle={[
          styles.content,
          step === 0 && styles.contentCentered,
        ]}
      >
        <Animated.View entering={transition} style={styles.stage}>
          {/* Step 0: Bookplate Cover */}
          {step === 0 ? (
            <View style={styles.welcomeStage}>
              <Text style={[styles.wordmark, { color: palette.muted }]}>NOOKLY</Text>
              <Animated.View entering={illustrationEntry} style={styles.welcomeArtWrap}>
                <Image source={NIKO} style={styles.niko} contentFit="contain" accessible={false} />
              </Animated.View>
              <Text accessibilityRole="header" style={[styles.welcomeTitle, { color: palette.text }]}>
                Seu cantinho{'\n'}de leitura
              </Text>
              <Text style={[styles.welcomeBody, { color: palette.muted }]}>
                Um lugar calmo para seus livros, suas pausas e o que fica depois de cada página.
              </Text>
            </View>
          ) : null}

          {/* Steps 1–3: Habit Questions — clean editorial inset list, zero icon-circles */}
          {question ? (
            <View style={styles.questionStage}>
              {illustrations[step] ? (
                <Animated.View entering={illustrationEntry}>
                  <Image source={illustrations[step]} style={styles.stepArt} contentFit="contain" accessible={false} />
                </Animated.View>
              ) : null}
              <View style={styles.headingBlock}>
                <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
                  {question.title}
                </Text>
                <Text style={[styles.subtitle, { color: palette.muted }]}>
                  {question.subtitle}
                </Text>
              </View>
              <View style={[styles.optionList, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                {question.options.map((option, index) => {
                  const selected = answers[question.key] === option.id;
                  return (
                    <View key={option.id}>
                      {index > 0 ? <View style={[styles.optionDivider, { backgroundColor: palette.border }]} /> : null}
                      <Pressable
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => {
                          tapHaptic();
                          useLibraryStore.getState().setOnboardingAnswers({ [question.key]: option.id });
                        }}
                        style={({ pressed }) => [
                          styles.optionRow,
                          selected && { backgroundColor: palette.selection },
                          pressed && controls.buttonPressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.optionLabel,
                            { color: selected ? palette.accent : palette.text },
                            selected && styles.optionLabelSelected,
                          ]}
                        >
                          {option.label}
                        </Text>
                        {selected ? (
                          <Ionicons name="checkmark" size={18} color={palette.accent} accessible={false} />
                        ) : null}
                      </Pressable>
                    </View>
                  );
                })}
              </View>
            </View>
          ) : null}

          {/* Step 4: Quick Library Customization */}
          {step === TOUR.librarySetup ? (
            <View style={styles.sectionStage}>
              <View style={styles.headingBlock}>
                <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
                  Monte sua estante
                </Text>
                <Text style={[styles.subtitle, { color: palette.muted }]}>
                  Escolha o clima inicial da biblioteca. Você pode mudar cada detalhe depois.
                </Text>
              </View>
              <LibraryQuickSetup
                night={night}
                surfaceColor={palette.surface}
                borderColor={palette.border}
                textColor={palette.text}
                mutedColor={palette.muted}
                accentColor={palette.accent}
              />
            </View>
          ) : null}

          {/* Step 5: Bookplate Signature + Ambience Segmented Bar */}
          {step === TOUR.profileSetup ? (
            <View style={styles.profileStage}>
              <View style={styles.headingBlock}>
                <Text style={[styles.exLibris, { color: palette.muted }]}>EX LIBRIS</Text>
                <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
                  Como podemos te chamar?
                </Text>
              </View>

              <View style={styles.signatureBlock}>
                <AppTextInput
                  accessibilityLabel="Seu nome"
                  autoCapitalize="words"
                  clearButtonMode="while-editing"
                  keyboardAppearance={night ? 'dark' : 'light'}
                  maxLength={PROFILE_LIMITS.name}
                  onChangeText={setNameDraft}
                  placeholder="Seu nome ou apelido"
                  placeholderTextColor={palette.muted}
                  returnKeyType="done"
                  selectionColor={palette.accent}
                  style={[
                    styles.signatureInput,
                    { color: palette.text, borderBottomColor: palette.border },
                  ]}
                  value={nameDraft}
                />
                <Text style={[styles.caption, { color: palette.muted }]}>
                  Aparece no seu perfil e nos cartões de leitura. Opcional.
                </Text>
              </View>

              <View style={[styles.hairlineRule, { backgroundColor: palette.border }]} />

              <View style={styles.ambienceBlock}>
                <Text style={[styles.microLabel, { color: palette.muted }]}>LUZ DA SALA</Text>
                <View style={[styles.segmentedBar, { backgroundColor: palette.surface, borderColor: palette.border }]}>
                  {AMBIENCE_SEGMENTS.map((seg) => {
                    const selected = ambienceMode === seg.id;
                    return (
                      <Pressable
                        key={seg.id}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => {
                          tapHaptic();
                          useLibraryStore.getState().setAmbienceMode(seg.id);
                        }}
                        style={({ pressed }) => [
                          styles.segmentedItem,
                          selected && { backgroundColor: palette.selection },
                          pressed && controls.buttonPressed,
                        ]}
                      >
                        <Text
                          style={[
                            styles.segmentedLabel,
                            { color: selected ? palette.accent : palette.muted },
                            selected && styles.segmentedLabelActive,
                          ]}
                        >
                          {seg.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </View>
          ) : null}

          {/* Step 6: Ready + Quiet Account Sync */}
          {step === TOUR.account ? (
            <View style={styles.readyStage}>
              <Animated.View entering={illustrationEntry}>
                <Image source={ROOM} style={styles.room} contentFit="contain" accessible={false} />
              </Animated.View>
              <View style={styles.headingBlock}>
                <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
                  {trimmedReaderName ? `Tudo pronto, ${trimmedReaderName}` : 'Sua sala está pronta'}
                </Text>
                <Text style={[styles.readyLead, { color: palette.text }]}>{message.title}</Text>
                <Text style={[styles.subtitle, { color: palette.muted }]}>{message.body}</Text>
              </View>

              {(ACCOUNT_SYNC_ENABLED || user) ? (
                <>
                  <View style={[styles.hairlineRule, { backgroundColor: palette.border }]} />
                  <View style={styles.syncBlock}>
                    <View style={styles.syncHeader}>
                      <Ionicons
                        name={syncStatus === 'synced' ? 'cloud-done-outline' : 'cloud-outline'}
                        size={18}
                        color={palette.accent}
                        accessible={false}
                      />
                      <Text style={[styles.syncTitle, { color: palette.text }]}>
                        {user ? 'Conta conectada' : 'Sincronize sua biblioteca'}
                      </Text>
                    </View>
                    <Text accessibilityLiveRegion="polite" style={[styles.caption, { color: palette.muted }]}>
                      {!user ? 'Opcional — conecte uma conta para manter livros e memórias em outros aparelhos.'
                        : syncStatus === 'synced' ? 'Sua biblioteca está sincronizada.'
                        : syncStatus === 'syncing' ? 'Sincronizando seus dados...'
                        : syncStatus === 'conflict' ? 'Abra Conta no perfil para escolher qual versão manter.'
                        : 'Sua biblioteca está salva neste aparelho.'}
                    </Text>
                    {!user && ACCOUNT_SYNC_ENABLED ? (
                      <View style={styles.authWrap}>
                        <AuthActions isNight={night} showDescription={false} indicatorColor={palette.accent} />
                      </View>
                    ) : null}
                  </View>
                </>
              ) : null}
            </View>
          ) : null}

          {/* Step 15: Annual Goal */}
          {step === TOUR.goal ? (
            <View style={styles.goalStage}>
              <View style={styles.headingBlock}>
                <Text style={[styles.exLibris, { color: palette.muted }]}>META {year}</Text>
                <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>
                  Quantos livros neste ano?
                </Text>
                <Text style={[styles.subtitle, { color: palette.muted }]}>
                  Sua meta avança a cada livro concluído e pode ser ajustada quando quiser.
                </Text>
              </View>
              <View style={styles.goalCenter}>
                <Text accessibilityLiveRegion="polite" style={[styles.goalQuantity, { color: palette.text }]}>
                  {target}
                </Text>
                <Text style={[styles.goalUnit, { color: palette.muted }]}>
                  {target === 1 ? 'livro em ' : 'livros em '}{year}
                </Text>
              </View>
              <GoalSlider
                value={target}
                maximum={Math.max(60, annualGoal?.target ?? 0)}
                isNight={night}
                onChange={setTarget}
              />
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
            </View>
          ) : null}
        </Animated.View>
      </FormScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 14) }]}>
        {step === 0 ? (
          <>
            <PrimaryButton label="Começar" isNight={night} onPress={() => go(1)} />
            {secondary('Ir direto para a sala', () => enterRoom(true), true)}
          </>
        ) : null}
        {question ? <PrimaryButton label="Continuar" isNight={night} onPress={() => go(step + 1)} /> : null}
        {step === TOUR.librarySetup ? <PrimaryButton label="Continuar" isNight={night} onPress={() => go(TOUR.profileSetup)} /> : null}
        {step === TOUR.profileSetup ? <PrimaryButton label="Continuar" isNight={night} onPress={() => go(TOUR.account)} /> : null}
        {step === TOUR.account ? (
          <>
            <PrimaryButton
              label="Entrar na sala"
              isNight={night}
              disabled={isAuthenticating}
              onPress={() => {
                const store = useLibraryStore.getState();
                const timer = store.activeReadingTimer;
                go(timer && store.selectActiveBook(timer.bookId) ? TOUR.pause : TOUR.room);
                router.replace('/(tabs)');
              }}
            />
            {secondary('Explorar sem guia', () => enterRoom(true), true)}
          </>
        ) : null}
        {step === TOUR.goal ? (
          <>
            <PrimaryButton
              label="Salvar meta"
              isNight={night}
              onPress={() => {
                useLibraryStore.getState().updateProfile({ annualGoal: { type: 'annual', target, year } });
                enterRoom();
              }}
            />
            {secondary('Agora não', () => enterRoom(), true)}
          </>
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
    paddingHorizontal: 14,
    minHeight: 48,
  },
  navSlot: {
    width: 64,
    alignItems: 'flex-start',
    justifyContent: 'center',
  },
  navSlotEnd: {
    alignItems: 'flex-end',
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  progressSlot: {
    flex: 1,
    paddingHorizontal: 12,
  },
  track: {
    height: 2.5,
    borderRadius: radii.full,
    overflow: 'hidden',
  },
  trackFill: {
    height: '100%',
    borderRadius: radii.full,
  },
  skipTopBtn: {
    minHeight: 44,
    paddingHorizontal: 8,
    justifyContent: 'center',
  },
  skipTopLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  content: {
    paddingHorizontal: 24,
    paddingTop: 12,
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
    gap: 20,
  },
  welcomeStage: {
    alignItems: 'center',
    gap: 14,
    paddingVertical: 12,
  },
  wordmark: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 3,
  },
  welcomeArtWrap: {
    width: '100%',
    marginVertical: 8,
  },
  niko: {
    width: '100%',
    height: 224,
  },
  welcomeTitle: {
    fontFamily: typography.editorial,
    fontSize: 36,
    lineHeight: 43,
    textAlign: 'center',
  },
  welcomeBody: {
    fontSize: 16,
    lineHeight: 24,
    textAlign: 'center',
    maxWidth: 320,
  },
  questionStage: {
    gap: 20,
  },
  stepArt: {
    width: '100%',
    height: 132,
  },
  sectionStage: {
    gap: 20,
  },
  headingBlock: {
    gap: 8,
  },
  exLibris: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1.6,
  },
  title: {
    fontFamily: typography.editorial,
    fontSize: 31,
    lineHeight: 37,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
  },
  optionList: {
    borderRadius: 18,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  optionDivider: {
    height: StyleSheet.hairlineWidth,
    marginLeft: 18,
  },
  optionRow: {
    minHeight: 58,
    paddingHorizontal: 18,
    paddingVertical: 14,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  optionLabel: {
    flex: 1,
    fontSize: 16,
    lineHeight: 22,
  },
  optionLabelSelected: {
    fontWeight: '600',
  },
  profileStage: {
    gap: 24,
    paddingTop: 12,
  },
  signatureBlock: {
    gap: 10,
  },
  signatureInput: {
    fontFamily: typography.editorial,
    fontSize: 26,
    minHeight: 48,
    paddingHorizontal: 0,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  caption: {
    fontSize: 13,
    lineHeight: 19,
  },
  hairlineRule: {
    height: StyleSheet.hairlineWidth,
  },
  ambienceBlock: {
    gap: 10,
  },
  microLabel: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 1,
  },
  segmentedBar: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 14,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    gap: 4,
  },
  segmentedItem: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentedLabel: {
    fontSize: 14,
    fontWeight: '500',
  },
  segmentedLabelActive: {
    fontWeight: '600',
  },
  readyStage: {
    gap: 20,
  },
  room: {
    width: '100%',
    height: 196,
  },
  readyLead: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '500',
    marginTop: 2,
  },
  syncBlock: {
    gap: 8,
  },
  syncHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  syncTitle: {
    fontSize: 15,
    fontWeight: '600',
  },
  authWrap: {
    marginTop: 4,
  },
  goalStage: {
    gap: 24,
    paddingTop: 8,
  },
  goalCenter: {
    alignItems: 'center',
    gap: 2,
    paddingVertical: 6,
  },
  goalQuantity: {
    fontFamily: typography.editorial,
    fontSize: 64,
    lineHeight: 72,
  },
  goalUnit: {
    fontSize: 15,
  },
  goalProgressBlock: {
    gap: 10,
  },
  goalTrack: {
    height: 4,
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
