import { GoalSlider } from '@/src/components/goal-slider';
import { LibrarySheet } from '@/src/components/library-sheet';
import Ionicons from '@expo/vector-icons/Ionicons';
import { AppTextInput } from '@/src/components/app-text-input';
import { Image } from 'expo-image';
import { router, useNavigation, type NativeStackNavigationProp } from 'expo-router';
import { useIsFocused } from 'expo-router/react-navigation';
import { useEffect, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, ReduceMotion, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AuthActions } from '@/src/components/auth-actions';
import { BookCover } from '@/src/components/book-cover';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { PrimaryButton } from '@/src/components/primary-button';
import { ReadingSessionDock } from '@/src/components/room/room-reading-session';
import { SessionPageReview } from '@/src/components/session-page-review';
import { ACCOUNT_SYNC_ENABLED } from '@/src/config/features';
import { useAuth } from '@/src/providers/auth-provider';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';
import { HABIT_QUESTIONS, ONBOARDING_STEPS, getOnboardingMessage } from '@/src/utils/onboarding';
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
  require('@/assets/onboarding/book-stack.webp'),
  undefined,
  require('@/assets/onboarding/reading-lamp.webp'),
];
const titles = ['Seu cantinho de leitura', ...HABIT_QUESTIONS.map(question => question.title), 'Escolha um livro', 'Experimente uma sessão', 'Meta anual', 'Sua sala está pronta'];

export default function OnboardingScreen() {
  const reducedMotion = useReducedMotion();
  const illustrationEntry = reducedMotion ? transition : FadeInDown.withInitialValues({
    opacity: 0, transform: [{ translateY: 12 }],
  }).duration(240).easing(easeOut);
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const navigation = useNavigation<NativeStackNavigationProp<{ '(tabs)': undefined }>>('/');
  const { user, isAuthenticating } = useAuth();
  const step = useLibraryStore(state => state.onboardingStep);
  const answers = useLibraryStore(state => state.onboardingAnswers);
  const books = useLibraryStore(state => state.books);
  const ambienceMode = useLibraryStore(state => state.ambienceMode);
  const annualGoal = useLibraryStore(state => state.profile.annualGoal);
  const [targetDraft, setTarget] = useState<number>();
  const target = targetDraft ?? annualGoal?.target ?? 12;
  const year = annualGoal?.year ?? new Date().getFullYear();
  const question = HABIT_QUESTIONS[step - 1];
  const [bookId, setBookId] = useState<string>();
  const night = resolveAmbience(ambienceMode) === 'night';
  const palette = getReadingControlsPalette(night);
  const message = getOnboardingMessage(answers);
  const book = books.find(item => item.id === bookId);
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
        <View style={styles.navAction}>{step > 0 && secondary('Voltar', () => go(step - 1))}</View>
        <View accessible accessibilityRole="progressbar" accessibilityLabel="Progresso da apresentação"
          accessibilityValue={{ min: 0, max: ONBOARDING_STEPS, now: step + 1 }}
          style={[styles.track, { backgroundColor: palette.selection }]}>
          <View style={[styles.track, { width: `${(step + 1) / ONBOARDING_STEPS * 100}%`, backgroundColor: palette.accent }]} />
        </View>
        <View style={styles.navAction}>{step > 0 && step < 7 && secondary('Pular', () => enterRoom(true))}</View>
      </View>
      <FormScrollView key={step} contentContainerStyle={styles.content}>
        <Animated.View entering={transition} style={styles.stage}>
          {illustrations[step] && <Animated.View entering={illustrationEntry}>
            <Image source={illustrations[step]} style={step === 0 ? styles.niko : styles.stepArt} contentFit="contain" accessible={false} />
          </Animated.View>}
          <Text accessibilityRole="header" style={[styles.title, { color: palette.text }]}>{titles[step]}</Text>
          {step === 0 && <Text style={[styles.body, { color: palette.muted }]}>Organize seus livros, registre suas leituras e monte uma sala do seu jeito.</Text>}
          {question && (
            <View key={question.key} style={styles.group}>
              <Text style={[styles.body, { color: palette.muted }]}>{question.subtitle}</Text>
              {question.options.map(option => {
                const selected = answers[question.key] === option.id;
                return <Pressable key={option.id} accessibilityRole="button" accessibilityState={{ selected }}
                  onPress={() => useLibraryStore.getState().setOnboardingAnswers({ [question.key]: option.id })}
                  style={({ pressed }) => [styles.option, { backgroundColor: selected ? palette.selection : palette.surface, borderColor: selected ? palette.accent : palette.border }, pressed && controls.buttonPressed]}>
                  <Text style={{ color: selected ? palette.accent : palette.text }}>{option.label}</Text>
                </Pressable>;
              })}
            </View>
          )}
          {step === 4 && <>
            <Text style={[styles.body, { color: palette.muted }]}>Escolha uma leitura da biblioteca ou busque pelo título.</Text>
            {books.map(item => (
              <Pressable key={item.id} accessibilityRole="button" onPress={() => { setBookId(item.id); go(5); }}
                style={({ pressed }) => [styles.option, styles.book, { backgroundColor: palette.surface, borderColor: palette.border }, pressed && controls.buttonPressed]}>
                <BookCover coverUrl={item.coverUrl} color={item.coverColor} style={styles.cover} />
                <View style={styles.bookCopy}>
                  <Text style={[styles.label, { color: palette.text }]}>{item.title}</Text>
                  <Text style={{ color: palette.muted }}>{item.author}</Text>
                </View>
              </Pressable>
            ))}
            <PrimaryButton isNight={night} label="Buscar ou adicionar livro"
              onPress={() => router.push({ pathname: '/books/catalog', params: { from: 'onboarding' } })} />
          </>}
          {step === 5 && focused && <SessionDemo night={night} title={book?.title ?? 'Livro de exemplo'}
            coverColor={book?.coverColor ?? palette.accent} coverUrl={book?.coverUrl} onComplete={() => go(6)} />}
          {step === 6 && <View style={[styles.goalCard, { backgroundColor: palette.surface, borderColor: palette.border }]}>
            <Text accessibilityLiveRegion="polite" style={[styles.goalQuantity, { color: palette.text }]}>{target}</Text>
            <Text style={[styles.goalLabel, { color: palette.text }]}>{target === 1 ? 'livro' : 'livros'} em {year}</Text>
            <GoalSlider value={target} maximum={Math.max(60, annualGoal?.target ?? 0)} isNight={night} onChange={setTarget} />
            <Text style={[styles.goalLabel, { color: palette.muted }]}>Acompanhe seus livros concluídos na sala e nos Insights.</Text>
          </View>}
          {step === 7 && <>
            <Text style={[styles.body, { color: palette.text }]}>{message.title}</Text>
            <Image source={ROOM} style={styles.room} contentFit="contain" accessible={false} />
            {ACCOUNT_SYNC_ENABLED && !user && <AuthActions isNight={night} showDescription={false} indicatorColor={palette.accent} />}
            {user && <Text style={[styles.body, { color: palette.accent }]}>Conta conectada</Text>}
          </>}
        </Animated.View>
      </FormScrollView>
      {step !== 5 && <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 12) }]}>
        {step === 0 && <>
          <PrimaryButton label="Começar" isNight={night} onPress={() => go(1)} />
          {secondary('Ir para a sala', () => enterRoom(true))}
        </>}
        {question && <PrimaryButton label="Continuar" isNight={night} onPress={() => go(step + 1)} />}
        {step === 4 && secondary('Usar livro de exemplo', () => { setBookId(undefined); go(5); })}
        {step === 6 && <PrimaryButton label="Salvar e continuar" isNight={night}
          onPress={() => {
            useLibraryStore.getState().updateProfile({ annualGoal: { type: 'annual', target, year } });
            go(7);
          }} />}
        {step === 7 && <PrimaryButton label="Ir para a sala" isNight={night} disabled={isAuthenticating} onPress={() => enterRoom()} />}
      </View>}
    </KeyboardAvoidingView>
  );
}

function SessionDemo({ night, title, coverColor, coverUrl, onComplete }: {
  night: boolean; title: string; coverColor: string; coverUrl?: string; onComplete: () => void;
}) {
  const palette = getReadingControlsPalette(night);
  const [phase, setPhase] = useState<'ready' | 'running' | 'paused' | 'resumed' | 'review'>('ready');
  const [timer, setTimer] = useState({ elapsed: 0, startedAt: 0 });
  const [now, setNow] = useState(Date.now);
  const [memoryOpen, setMemoryOpen] = useState(false);
  const [memory, setMemory] = useState('');
  const [savedMemory, setSavedMemory] = useState('');
  const { height } = useWindowDimensions();
  const [page, setPage] = useState('1');
  const running = phase === 'running' || phase === 'resumed';
  useEffect(() => {
    if (!running) return;
    const interval = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(interval);
  }, [running]);
  const seconds = Math.floor((timer.elapsed + (running ? Math.max(0, now - timer.startedAt) : 0)) / 1000);
  const clock = [Math.floor(seconds / 60), seconds % 60].map(value => String(value).padStart(2, '0')).join(':');
  const start = (next: 'running' | 'resumed') => {
    const startedAt = Date.now();
    setNow(startedAt);
    setTimer(value => ({ ...value, startedAt }));
    setPhase(next);
  };
  const stop = (next: 'paused' | 'review') => {
    const stoppedAt = Date.now();
    setTimer(value => ({ elapsed: value.elapsed + stoppedAt - value.startedAt, startedAt: 0 }));
    setPhase(next);
  };
  const instruction = {
    ready: 'Toque em Iniciar para começar.',
    running: 'Toque em Pausar para fazer uma pausa.',
    paused: savedMemory ? 'Retome a leitura ou toque em Finalizar para revisar a sessão.' : 'Toque em Continuar para retomar.',
    resumed: savedMemory ? 'Toque em Finalizar para revisar a sessão.' : 'Toque em Nova memória para anotar uma ideia ou um trecho. Você encontra suas memórias no Diário.',
    review: 'Informe a página em que você parou.',
  }[phase];

  return <View style={styles.stage}>
    <Text style={[styles.body, { color: palette.muted }]}>Sessão de exemplo. Nenhum progresso será salvo.</Text>
    {phase !== 'review' && <Image source={ROOM} style={styles.room} contentFit="contain" accessible={false} />}
    <Animated.View key={instruction} entering={transition} style={[styles.guide, { backgroundColor: palette.selection }]}>
      <Ionicons name="compass-outline" size={19} color={palette.accent} accessible={false} />
      <Text accessibilityLiveRegion="polite" style={[styles.guideText, { color: palette.text }]}>{instruction}</Text>
    </Animated.View>
    <LibrarySheet title="Nova memória" visible={memoryOpen} height={height * 0.78} hasForm
      onClose={() => { Keyboard.dismiss(); setMemoryOpen(false); }}
      backgroundColor={palette.surface} textColor={palette.text} mutedColor={palette.muted}
      footer={<PrimaryButton label="Guardar memória" isNight={night} disabled={!memory.trim()}
        onPress={() => { Keyboard.dismiss(); setSavedMemory(memory.trim()); setMemoryOpen(false); }} />}>
      <Text style={[styles.body, { color: palette.muted }]}>{title}</Text>
      <AppTextInput accessibilityLabel="Texto da memória" placeholder="O que você quer lembrar?" placeholderTextColor={palette.muted}
        multiline value={memory} onChangeText={setMemory}
        style={[styles.memoryInput, { color: palette.text }]} />
    </LibrarySheet>
    {!!savedMemory && <Animated.View entering={transition}
      style={[styles.option, styles.group, { backgroundColor: palette.surface, borderColor: palette.border }]}>
      <Text style={[styles.label, { color: palette.accent }]}>Prévia no Diário</Text>
      <Text numberOfLines={3} style={[styles.body, { color: palette.text }]}>{savedMemory}</Text>
    </Animated.View>}
    {phase === 'review' ? <>
      <SessionPageReview startingPage={1} totalPages={200} endingPage={page} onChange={setPage} isNight={night} />
      <PrimaryButton isNight={night} label="Continuar" disabled={Number(page) < 1 || Number(page) > 200} onPress={onComplete} />
    </> : <ReadingSessionDock isNight={night} title={title} coverColor={coverColor} coverUrl={coverUrl} clock={clock} running={running}
      toggleLabel={phase === 'ready' ? 'Iniciar' : undefined}
      onToggle={phase === 'ready' ? () => start('running') : running ? () => stop('paused') : () => start('resumed')}
      onMemory={phase !== 'ready' ? () => setMemoryOpen(true) : undefined}
      onFinish={savedMemory && (phase === 'resumed' || phase === 'paused') && !memoryOpen ? () => {
        if (running) stop('review');
        else setPhase('review');
      } : undefined} />}
  </View>;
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
  goalQuantity: { textAlign: 'center', fontFamily: typography.editorial, fontSize: 56 },
  goalLabel: { textAlign: 'center', fontSize: 15, lineHeight: 21 },
  guide: { flexDirection: 'row', gap: 10, alignItems: 'center', borderRadius: radii.medium, padding: 12 },
  guideText: { flex: 1, fontSize: 15, lineHeight: 21 },
  memoryInput: { minHeight: 180, paddingVertical: 14, fontSize: 17, textAlignVertical: 'top' },
  room: { width: '100%', height: 220 },
  title: { fontFamily: typography.editorial, fontSize: 34 },
  body: { fontSize: 16, lineHeight: 23 },
  label: { fontSize: 15, fontWeight: '600' },
  option: { minHeight: 44, justifyContent: 'center', borderRadius: radii.medium, borderWidth: StyleSheet.hairlineWidth, padding: 12 },
  book: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cover: { width: 36, height: 52, borderRadius: 4 },
  bookCopy: { flex: 1, gap: 3 },
  footer: { paddingHorizontal: 20, paddingTop: 8, gap: 6 },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
});
