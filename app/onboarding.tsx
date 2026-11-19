import { GoalSlider } from '@/src/components/goal-slider';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import { router, useNavigation, type NativeStackNavigationProp } from 'expo-router';
import { useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, ReduceMotion, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthActions } from '@/src/components/auth-actions';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { PrimaryButton } from '@/src/components/primary-button';
import { ACCOUNT_SYNC_ENABLED } from '@/src/config/features';
import { useAuth } from '@/src/providers/auth-provider';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';
import { annualProgress } from '@/src/utils/reading-goal';
import { HABIT_QUESTIONS, ONBOARDING_STEPS, TOUR, getOnboardingMessage } from '@/src/utils/onboarding';
import { getReadingControlsPalette } from '@/src/utils/reading-session';

const NIKO = require('@/assets/onboarding/niko-welcome.webp');
const ROOM = require('@/assets/onboarding/niko-room-cozy.webp');
const easeOut = Easing.bezier(0.23, 1, 0.32, 1);
const transition = FadeIn.duration(180).easing(easeOut).reduceMotion(ReduceMotion.System);
const illustrations = [
  NIKO,
  require('@/assets/onboarding/niko-rhythm.webp'),
  require('@/assets/onboarding/niko-intention.webp'),
  require('@/assets/onboarding/niko-moment.webp'),
];
const titles = ['Seu cantinho de leitura', ...HABIT_QUESTIONS.map(question => question.title), 'Sua sala está pronta'];

export default function OnboardingScreen() {
  const reducedMotion = useReducedMotion();
  const illustrationEntry = reducedMotion ? transition : FadeInDown.withInitialValues({
    opacity: 0, transform: [{ translateY: 12 }],
  }).duration(240).easing(easeOut);
  const insets = useSafeAreaInsets();
  const navigation = useNavigation<NativeStackNavigationProp<{ '(tabs)': undefined }>>('/');
  const { user, isAuthenticating, syncStatus } = useAuth();
  const step = useLibraryStore(state => state.onboardingStep);
  const answers = useLibraryStore(state => state.onboardingAnswers);
  const books = useLibraryStore(state => state.books);
  const ambienceMode = useLibraryStore(state => state.ambienceMode);
  const annualGoal = useLibraryStore(state => state.profile.annualGoal);
  const [targetDraft, setTarget] = useState<number>();
  const target = targetDraft ?? annualGoal?.target ?? 12;
  const year = annualGoal?.year ?? new Date().getFullYear();
  const question = HABIT_QUESTIONS[step - 1];
  const night = resolveAmbience(ambienceMode) === 'night';
  const palette = getReadingControlsPalette(night);
  const message = getOnboardingMessage(answers);
  const completed = step === TOUR.goal ? annualProgress(books, year) : 0;
  const go = (next: number) => {
    Keyboard.dismiss();
    useLibraryStore.getState().setOnboardingStep(next);
  };
  const enterRoom = (skip = false) => {
    const state = useLibraryStore.getState();
    Keyboard.dismiss();
    if (skip) state.skipOnboarding();
    else state.completeOnboarding();
    navigation.reset({ index: 0, routes: [{ name: '(tabs)', state: { index: 0, routes: [{ name: 'index' }] } }] });
  };
  const secondary = (label: string, action: () => void) => (
    <Pressable accessibilityRole="button" disabled={isAuthenticating} onPress={action}
      style={({ pressed }) => [styles.secondary, pressed && controls.buttonPressed]}>
      <Text style={{ color: palette.accent, fontWeight: '600' }}>{label}</Text>
    </Pressable>
  );

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={[styles.screen, { backgroundColor: palette.background, paddingTop: insets.top }]}>
      <View style={styles.navigation}>
        <View style={styles.navAction}>{step > 0 && secondary('Voltar', () => step === TOUR.goal ? enterRoom() : go(step - 1))}</View>
        <View accessible accessibilityRole="progressbar" accessibilityLabel="Progresso da apresentação"
          accessibilityValue={{ min: 0, max: ONBOARDING_STEPS, now: step + 1 }}
          style={[styles.track, { backgroundColor: palette.selection }]}>
          <View style={[styles.track, { width: `${(step + 1) / ONBOARDING_STEPS * 100}%`, backgroundColor: palette.accent }]} />
        </View>
        <View style={styles.navAction}>{step > 0 && step !== TOUR.account && secondary('Pular', () => enterRoom(true))}</View>
      </View>
      <FormScrollView key={step} contentContainerStyle={styles.content}>
        <Animated.View entering={transition} style={styles.stage}>
          {illustrations[step] && <Animated.View entering={illustrationEntry}>
            <Image source={illustrations[step]} style={step === 0 ? styles.niko : styles.stepArt} contentFit="contain" accessible={false} />
          </Animated.View>}
          <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>{step === TOUR.goal ? 'Meta anual' : titles[step]}</Text>
          {step === 0 && <Text style={[styles.body, { color: palette.muted }]}>Organize seus livros, registre suas leituras e monte uma sala do seu jeito.</Text>}
          {question && (
            <View key={question.key} style={styles.group}>
              <Text style={[styles.body, { color: palette.muted }]}>{question.subtitle}</Text>
              {question.options.map(option => {
                const selected = answers[question.key] === option.id;
                return <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ selected }}
                  onPress={() => useLibraryStore.getState().setOnboardingAnswers({ [question.key]: option.id })}
                  style={({ pressed }) => [styles.option, styles.book, { backgroundColor: selected ? palette.selection : palette.surface, borderColor: selected ? palette.accent : palette.border }, pressed && controls.buttonPressed]}>
                  <Text style={[styles.bookCopy, styles.label, { color: selected ? palette.accent : palette.text }]}>{option.label}</Text>
                  {selected && <Ionicons name="checkmark" size={18} color={palette.accent} accessible={false} />}
                </Pressable>;
              })}
            </View>
          )}
          {step === TOUR.goal && <>
            <Text style={[styles.body, { color: palette.muted }]}>Quantos livros você quer concluir em {year}? Você pode ajustar a meta depois, nos Insights.</Text>
            <View style={[styles.goalCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <Text accessibilityLiveRegion="polite" style={[styles.goalQuantity, { color: palette.text }]}>{target}</Text>
              <Text style={[styles.goalLabel, { color: palette.text }]}>{target === 1 ? 'livro' : 'livros'} em {year}</Text>
              <GoalSlider value={target} maximum={Math.max(60, annualGoal?.target ?? 0)} isNight={night} onChange={setTarget} />
              <View accessible accessibilityRole="progressbar" accessibilityLabel="Progresso da meta anual"
                accessibilityValue={{ min: 0, max: target, now: Math.min(completed, target) }}
                style={[styles.goalTrack, { backgroundColor: palette.selection }]}>
                <View style={[styles.goalTrack, { width: `${Math.min(1, completed / target) * 100}%`, backgroundColor: palette.accent }]} />
              </View>
              <Text style={[styles.goalLabel, { color: palette.muted }]}>{completed} {completed === 1 ? 'livro concluído' : 'livros concluídos'} · Meta de {target}</Text>
            </View>
          </>}
          {step === TOUR.account && <>
            <Image source={ROOM} style={styles.room} contentFit="contain" accessible={false} />
            <Text style={[styles.body, { color: palette.muted }]}>{message.body}</Text>
            {(ACCOUNT_SYNC_ENABLED || user) && <View style={[styles.accountCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
              <View style={styles.book}>
                <Ionicons name={syncStatus === 'synced' ? 'cloud-done-outline' : 'cloud-outline'} size={22} color={palette.accent} />
                <Text accessibilityRole="header" style={[styles.sectionTitle, { color: palette.text }]}>
                  {user ? 'Sua conta Nookly' : 'Leve sua biblioteca com você'}
                </Text>
              </View>
              <Text accessibilityLiveRegion="polite" style={[styles.body, { color: palette.muted }]}>
                {!user ? 'Conecte uma conta para sincronizar seus livros, memórias e progresso entre aparelhos. Você também pode entrar depois, pelo perfil.'
                  : syncStatus === 'synced' ? 'Sua biblioteca está sincronizada. Entre com a mesma conta em outro aparelho para continuar de onde parou.'
                  : syncStatus === 'syncing' ? 'Estamos sincronizando sua biblioteca e seu progresso.'
                  : syncStatus === 'conflict' ? 'Há duas versões da sua biblioteca. Abra Conta no perfil para escolher qual manter.'
                  : syncStatus === 'error' || syncStatus === 'offline' ? 'Sua biblioteca está neste aparelho. Você pode conferir a sincronização em Conta, no perfil.'
                  : 'Sua conta está conectada. Você pode acompanhar a sincronização no perfil.'}
              </Text>
              {!user && ACCOUNT_SYNC_ENABLED && <AuthActions isNight={night} showDescription={false} indicatorColor={palette.accent} />}
            </View>}
          </>}

        </Animated.View>
      </FormScrollView>
      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {step === 0 && <>
          <PrimaryButton label="Começar" isNight={night} onPress={() => go(1)} />
          {secondary('Ir para a sala', () => enterRoom(true))}
        </>}
        {question && <PrimaryButton label="Continuar" isNight={night} onPress={() => go(step + 1)} />}
        {step === TOUR.account && <PrimaryButton label={user ? 'Entrar na sala' : 'Continuar sem conta'} isNight={night}
          disabled={isAuthenticating} onPress={() => {
            const store = useLibraryStore.getState();
            const timer = store.activeReadingTimer;
            go(timer && store.selectActiveBook(timer.bookId) ? TOUR.pause : TOUR.room);
            router.replace('/(tabs)');
          }} />}
        {step === TOUR.goal && <>
          <PrimaryButton label="Salvar meta" isNight={night} onPress={() => {
            useLibraryStore.getState().updateProfile({ annualGoal: { type: 'annual', target, year } });
            enterRoom();
          }} />
          {secondary('Agora não', () => enterRoom())}
        </>}
      </View>

    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  navigation: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20 },
  navAction: { minWidth: 56, minHeight: 44, justifyContent: 'center' },
  track: { flex: 1, height: 4, borderRadius: radii.full, overflow: 'hidden' },
  content: { padding: 20, width: '100%', maxWidth: 560, alignSelf: 'center' },
  stage: { gap: 16 },
  group: { gap: 8 },
  niko: { width: '100%', height: 200 },
  stepArt: { width: '100%', height: 145 },
  goalCard: { padding: 20, gap: 8, borderRadius: radii.large, borderWidth: StyleSheet.hairlineWidth },
  goalTrack: { height: 6, borderRadius: radii.full, overflow: 'hidden' },
  goalQuantity: { textAlign: 'center', fontFamily: typography.editorial, fontSize: 56 },
  goalLabel: { textAlign: 'center', fontSize: 15, lineHeight: 21 },
  sectionTitle: { fontFamily: typography.editorial, fontSize: 22, flexShrink: 1 },
  accountCard: { gap: 12, padding: 16, borderRadius: radii.large, borderWidth: StyleSheet.hairlineWidth },
  room: { width: '100%', height: 220 },
  title: { fontFamily: typography.editorial, fontSize: 34 },
  body: { fontSize: 16, lineHeight: 23 },
  label: { fontSize: 15, fontWeight: '600' },
  option: { minHeight: 44, justifyContent: 'center', borderRadius: radii.medium, borderWidth: StyleSheet.hairlineWidth, padding: 12 },
  book: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  bookCopy: { flex: 1, gap: 3 },
  footer: { paddingHorizontal: 20, paddingTop: 8, gap: 6 },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
