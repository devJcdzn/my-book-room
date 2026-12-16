import { SessionPreview, useSessionSharing } from '@/src/components/community';
import { ProgressUnitTabs } from '@/src/components/session-page-review';
import { bookPercent, pagePercent, percentPage } from '@/src/utils/reading-progress';
import { planFeedback } from '@/src/utils/reading-plan';
import { useAppTheme } from '@/src/app-theme';
import { TOUR } from '@/src/utils/onboarding';
import { editSharedSession, postSession } from '@/src/services/community';
import { useCollectionPurchases } from '@/src/services/collection-access';
import { hasPlusAccess } from '@/src/config/features';
import { goalSessionFeedback } from '@/src/utils/reading-goal';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { showSaveFeedback } from '@/src/components/save-feedback';
import { AppTextInput, FieldError } from '@/src/components/app-text-input';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Host, Picker } from '@expo/ui';
import * as Haptics from 'expo-haptics';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  View,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import { displayReadingDate, localDateKey, parseReadingDate } from '@/src/utils/reading-days';
import { ScreenHeader } from '@/src/components/screen-header';
import { PrimaryButton } from '@/src/components/primary-button';
import { PaperSurface } from '@/src/components/paper-surface';
import { TactileCard, tactileReliefStyle } from '@/src/components/tactile-card';
import { BookCover } from '@/src/components/book-cover';
import { getBookDetailsPalette } from '@/src/utils/book-details-palette';
import {
  readingTimeLabel,
  formatReadingDuration,
} from '@/src/utils/reading-session';

const HOURS = Array.from({ length: 100 }, (_, index) => index);
const MINUTES = Array.from({ length: 60 }, (_, index) => index);

export default function EditReadingSessionScreen() {
  const { colors, isNight, reading: palette } = useAppTheme();
  const { sessionId, bookId, mode } = useLocalSearchParams<{
    sessionId?: string;
    bookId?: string;
    mode?: string;
  }>();
  const state = useLibraryStore();
  const session = state.readingSessions.find((item) => item.id === sessionId);
  const book = state.books.find((item) => item.id === (session?.bookId ?? bookId));
  const manual = !session || session.source === 'manual';
  const insets = useSafeAreaInsets();
  const { width, fontScale } = useWindowDimensions();
  const stackPages = width < 340 || fontScale > 1.4;
  const scroll = useRef<ScrollView>(null);
  const durationTop = useRef(0);
  const coverColor = session?.coverColor ?? book?.coverColor ?? colors.sageDark;
  const coverUrl = session?.coverUrl ?? book?.coverUrl;
  const title = session?.bookTitle ?? book?.title ?? 'Livro indisponível';
  const author = session?.bookAuthor ?? book?.author;
  const coverInk = getBookDetailsPalette(coverColor, false).text;
  const [name, setName] = useState(session?.name ?? '');
  const [sharing, setSharing] = useSessionSharing(book, book?.id);
  const [description, setDescription] = useState(session?.description ?? '');
  const pageCount = session?.totalPages ?? book?.totalPages ?? 0;
  const [percent, setPercent] = useState(!pageCount || (session ? session.endingPercent : book?.currentPercent) !== undefined);
  const firstPage = session?.startingPage ?? book?.currentPage ?? 0;
  const lastPage = session?.endingPage ?? firstPage;
  const firstPercent = session ? session.startingPercent ?? pagePercent(firstPage, pageCount) : book ? bookPercent(book) : 0;
  const lastPercent = session ? session.endingPercent ?? pagePercent(lastPage, pageCount) : firstPercent;
  const [start, setStart] = useState(String(percent ? firstPercent : firstPage));
  const [end, setEnd] = useState(String(percent ? lastPercent : lastPage));
  const toPage = (value: number, initial: number, page: number) =>
    value === initial ? page : percentPage(value, pageCount);
  const changeUnit = (next: boolean) => {
    const convert = (value: string, initial: number, page: number) => {
      if (!value || Number(value) > (next ? pageCount : 100)) return '';
      return String(next ? pagePercent(Number(value), pageCount) : toPage(Number(value), initial, page));
    };
    setStart(convert(start, firstPercent, firstPage));
    setEnd(convert(end, lastPercent, lastPage));
    setPercent(next);
    setError('');
  };
  const [date, setDate] = useState(
    displayReadingDate(
      (mode === 'completion' ? book?.completedOn : session?.readingDate) ?? localDateKey(new Date()),
    ),
  );
  const [minutes, setMinutes] = useState(
    session?.durationSeconds === undefined ? '' : String(session.durationSeconds / 60),
  );
  const [error, setError] = useState('');
  const [errorField, setErrorField] = useState<'start' | 'end' | 'date' | 'duration' | 'form'>('form');
  const fail = (field: typeof errorField, message: string) => { setErrorField(field); setError(message); };
  const [customDate, setCustomDate] = useState(() => {
    if (!session && mode !== 'completion') return false;
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const initial = mode === 'completion' ? book?.completedOn : session?.readingDate;
    return Boolean(initial && initial !== localDateKey(new Date()) && initial !== localDateKey(yesterday));
  });
  const [durationOpen, setDurationOpen] = useState(false);
  useEffect(() => {
    if (durationOpen) scroll.current?.scrollTo({ y: Math.max(0, durationTop.current - 20), animated: true });
  }, [durationOpen]);
  const [detailsOpen, setDetailsOpen] = useState(
    Boolean(session?.description || (session?.name && session.name !== 'Leitura')),
  );
  const [keyboardVisible, setKeyboardVisible] = useState(false);
  useEffect(() => {
    const show = Keyboard.addListener('keyboardDidShow', () => setKeyboardVisible(true));
    const hide = Keyboard.addListener('keyboardDidHide', () => setKeyboardVisible(false));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);
  const saving = useRef(false);
  const [id] = useState(() => `manual-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const timerBlocked = mode !== 'completion' && !session && state.activeReadingTimer?.bookId === bookId;
  const totalPages = percent ? 100 : pageCount;
  const setRelativeDate = (offset: number) => {
    const day = new Date();
    day.setDate(day.getDate() + offset);
    setCustomDate(false);
    setDate(displayReadingDate(localDateKey(day)));
    setError('');
  };
  const save = () => {
    if (saving.current) return;
    const readingDate = parseReadingDate(date);
    if (mode === 'completion') {
      if (!readingDate || readingDate > localDateKey(new Date()) || !book || book.status !== 'completed')
        return fail('date', 'Informe uma data válida, até hoje.');
      saving.current = true;
      state.updateCompletedOn(book.id, readingDate);
      router.back();
      return;
    }
    const startingPage = Number(start),
      endingPage = Number(end);
    const durationSeconds = minutes.trim() ? Math.round(Number(minutes.replace(',', '.')) * 60) : undefined;
    if (!readingDate || readingDate > localDateKey(new Date()))
      return fail('date', 'Informe uma data válida, até hoje.');
    if (!start.trim() || !Number.isInteger(startingPage) || startingPage < 0 || startingPage > totalPages)
      return fail('start', percent ? 'Informe uma porcentagem de 0 a 100.' : `Informe uma página entre 0 e ${totalPages}.`);
    if (!end.trim() || !Number.isInteger(endingPage) || endingPage < startingPage || endingPage > totalPages)
      return fail('end', percent ? `Informe de ${startingPage}% a 100%.` : `Informe uma página entre ${startingPage} e ${totalPages}.`);
    if (manual && minutes.trim() && (!Number.isFinite(durationSeconds) || (durationSeconds ?? 0) <= 0))
      return fail('duration', 'Informe minutos positivos ou deixe o tempo em branco.');
    const duration = manual ? durationSeconds : session?.durationSeconds;
    if (endingPage === startingPage && !(duration && duration > 0))
      return fail('end', 'Registre o avanço ou um tempo positivo.');
    saving.current = true;
    const input = {
      name: name.trim() || 'Leitura',
      description,
      startingPage: percent ? toPage(startingPage, firstPercent, firstPage) : startingPage,
      endingPage: percent ? toPage(endingPage, lastPercent, lastPage) : endingPage,
      startingPercent: percent ? startingPage : undefined,
      endingPercent: percent ? endingPage : undefined,
      readingDate,
      ...(manual ? { durationSeconds } : {}),
    };
    const before = useLibraryStore.getState();
    if (session) {
      const previous = useLibraryStore.getState().readingSessions;
      state.updateReadingSession(session.id, input);
      if (useLibraryStore.getState().readingSessions === previous) {
        saving.current = false;
        return fail('form', 'Não foi possível atualizar a leitura. Confira se o registro ainda existe.');
      }
    }
    else if (!book || !state.addManualReading(book.id, { ...input, id })) {
      saving.current = false;
      return fail('form', 'Não foi possível salvar. Confira o livro e o cronômetro ativo.');
    }
    const saved = useLibraryStore.getState().readingSessions.find(item => item.id === (session?.id ?? id));
    if (saved && session) void editSharedSession(saved);
    else if (saved) postSession(saved, sharing);
    const after = useLibraryStore.getState();
    const plus = hasPlusAccess(useCollectionPurchases.getState().plus);
    const feedback = goalSessionFeedback(before.profile, before.readingSessions, after.readingSessions, readingDate, plus);
    const plan = plus && readingDate === localDateKey(new Date()) && !session && feedback === 'Leitura salva'
      ? planFeedback(after.books.find(item => item.id === saved?.bookId)) : undefined;
    showSaveFeedback(session ? 'Leitura salva' : plan ?? feedback);
    Keyboard.dismiss();
    if (!session && before.onboardingStep === TOUR.start && useLibraryStore.getState().onboardingStep === TOUR.goal) {
      router.replace('/onboarding');
      return;
    }
    router.back();
  };
  const selectedDate = parseReadingDate(date);
  const today = localDateKey(new Date());
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  const pages = Math.max(0, Number(end) - Number(start)) || 0;
  const duration = Number(minutes.replace(',', '.')) || 0;
  const hours = Math.floor(duration / 60);
  const minutePart = Math.floor(duration % 60);
  const hourOptions = hours < HOURS.length ? HOURS : [...HOURS, hours];
  const selectMinutes = (value: number) => {
    setMinutes(value > 0 ? String(value) : '');
    setError('');
  };
  const stepPage = (initial: boolean, amount: number) => {
    const current = Number(initial ? start : end) || 0;
    const next = Math.min(totalPages, Math.max(initial ? 0 : Number(start) || 0, current + amount));
    if (initial) {
      setStart(String(next));
      if (next > Number(end)) setEnd(String(next));
    } else setEnd(String(next));
    setError('');
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
  };
  const pageSelector = (initial: boolean) => {
    const value = initial ? start : end;
    const label = percent ? (initial ? 'Porcentagem inicial' : 'Porcentagem final') : initial ? 'Página inicial' : 'Página final';
    return (
      <View style={styles.pageColumn}>
        <Text style={[styles.controlLabel, { color: palette.muted }]}>
          {percent ? (initial ? 'Início (%)' : 'Fim (%)') : initial ? 'Comecei na' : 'Parei na'}
        </Text>
        <AppTextInput
          accessibilityLabel={label}
          value={value}
          selectTextOnFocus
          keyboardType="number-pad"
          keyboardAppearance={isNight ? 'dark' : 'light'}
          maxLength={5}
          onChangeText={(text) => {
            (initial ? setStart : setEnd)(text.replace(/\D/g, ''));
            setError('');
          }}
          selectionColor={palette.accent}
          returnKeyType="done"
          style={[styles.pageNumber, { color: palette.text }]}
        />
        <FieldError isNight={isNight} message={errorField === (initial ? 'start' : 'end') ? error : undefined} />
        <View style={styles.pageSteps}>
          {([-1, 1] as const).map((amount) => {
            const disabled =
              amount < 0 ? Number(value) <= (initial ? 0 : Number(start)) : Number(value) >= totalPages;
            return (
              <Pressable
                key={amount}
                accessibilityRole="button"
                accessibilityLabel={`${amount < 0 ? 'Diminuir' : 'Aumentar'} ${label.toLowerCase()}`}
                disabled={disabled}
                onPress={() => stepPage(initial, amount)}
                style={({ pressed }) => [
                  styles.pageStep,
                  { backgroundColor: palette.surfaceAlt },
                  tactileReliefStyle(isNight, { borderColor: palette.border, compact: true }),
                  disabled && styles.disabled,
                  pressed && styles.pressed,
                ]}
              >
                <Ionicons name={amount < 0 ? 'remove' : 'add'} size={21} color={palette.accent} />
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  };
  const choice = (
    label: string,
    selected: boolean,
    onPress: () => void,
    icon?: keyof typeof Ionicons.glyphMap,
  ) => (
    <Pressable
      key={label}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
      onPress={onPress}
      style={({ pressed }) => [
        styles.choice,
        {
          backgroundColor: selected ? palette.selection : palette.surfaceAlt,
        },
        tactileReliefStyle(isNight, { borderColor: selected ? palette.accent : palette.border, compact: true }),
        pressed && styles.pressed,
      ]}
    >
      {icon ? <Ionicons name={icon} size={17} color={selected ? palette.accent : palette.muted} /> : null}
      <Text style={[styles.choiceText, { color: selected ? palette.accent : palette.text }]}>
        {label}
      </Text>
    </Pressable>
  );
  return (
    <KeyboardAvoidingView
      key={fontScale}
      style={[styles.screen, { backgroundColor: palette.background }]}
      behavior={process.env.EXPO_OS === 'ios' ? 'padding' : 'height'}
      keyboardVerticalOffset={insets.top + 66}
    >
      <Stack.Screen options={{
        title: mode === 'completion' ? 'Data de conclusão' : session ? 'Editar leitura' : 'Registrar leitura',
        header: ({ options }) => (
          <View style={{ backgroundColor: palette.background }}>
            <ScreenHeader
              title={options.title ?? 'Registrar leitura'}
              isNight={isNight}
              onBack={() => router.back()}
              right={keyboardVisible ? (
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Ocultar teclado"
                  onPress={Keyboard.dismiss}
                  style={({ pressed }) => [
                    styles.keyboardButton,
                    { backgroundColor: palette.surface },
                    tactileReliefStyle(isNight, { borderColor: palette.border, compact: true }),
                    pressed && styles.pressed,
                  ]}
                >
                  <Ionicons name="checkmark" size={20} color={palette.accent} />
                </Pressable>
              ) : undefined}
            />
          </View>
        ),
      }} />
      <FormScrollView
        ref={scroll}
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.content}
      >
        <TactileCard isNight={isNight} compact backgroundColor={palette.surface} borderColor={palette.border} style={styles.bookHeroCard}>
          <View style={styles.bookHero}>
            <BookCover bookId={book?.id ?? session?.bookId} color={coverColor} coverUrl={coverUrl} artwork={book?.artwork} style={styles.cover}>
              <View style={styles.coverFallback}>
                <View style={[styles.coverSpine, { backgroundColor: coverInk, opacity: 0.15 }]} />
                <Text
                  allowFontScaling={false}
                  numberOfLines={4}
                  style={[styles.coverTitle, { color: coverInk }]}
                >
                  {title}
                </Text>
                <Text
                  allowFontScaling={false}
                  numberOfLines={2}
                  style={[styles.coverAuthor, { color: coverInk }]}
                >
                  {author}
                </Text>
              </View>
            </BookCover>
            <View style={styles.bookCopy}>
              <Text numberOfLines={2} style={[styles.bookTitle, { color: palette.text }]}>{title}</Text>
              {author ? <Text numberOfLines={1} style={[styles.bookAuthor, { color: palette.muted }]}>{author}</Text> : null}
              {book ? (
                <View style={[styles.bookmarkPill, { backgroundColor: palette.selection }]}>
                  <Ionicons name="bookmark-outline" size={13} color={palette.accent} accessible={false} />
                  <Text style={[styles.bookPage, { color: palette.accent }]}>
                    {percent ? `${bookPercent(book)}%` : `Pág. ${book.currentPage} de ${book.totalPages}`}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>
        </TactileCard>
        {timerBlocked ? (
          <PaperSurface isNight={isNight} backgroundColor={palette.surface} borderColor={palette.border} style={styles.card}>
            <View style={styles.cardHeader}>
              <View style={[styles.cardBadge, { backgroundColor: palette.selection }]}>
                <Ionicons name="timer-outline" size={20} color={palette.accent} accessible={false} />
              </View>
              <View style={styles.cardHeaderCopy}>
                <Text style={[styles.sectionTitle, { color: palette.text }]}>
                  Sua leitura já está em andamento
                </Text>
              </View>
            </View>
            <Text style={[styles.body, { color: palette.muted }]}>
              Retome ou finalize o cronômetro deste livro antes de registrar outra leitura.
            </Text>
            <PrimaryButton
              label="Retomar sessão"
              isNight={isNight}
              onPress={() => router.replace('/reading-timer')}
            />
          </PaperSurface>
        ) : session || book ? (
          <>
            {mode !== 'completion' ? (
              <PaperSurface isNight={isNight} backgroundColor={palette.surface} borderColor={palette.border} style={styles.pageCard}>
                <View style={styles.pageCardHead}>
                  <Text style={[styles.sectionTitle, { color: palette.text }]}>Até onde você leu?</Text>
                </View>
                {pageCount > 0 && <ProgressUnitTabs percent={percent} onChange={changeUnit} />}
                <View style={[styles.pageSelectors, stackPages && styles.stackedSelectors]}>
                  {pageSelector(true)}
                  <View
                    style={[
                      styles.pageDivider,
                      stackPages && styles.stackedDivider,
                      { backgroundColor: palette.border },
                    ]}
                  />
                  {pageSelector(false)}
                </View>
                <View style={[styles.pageSummary, { borderTopColor: palette.border }]}>
                  <Ionicons name="book-outline" size={16} color={palette.accent} accessible={false} />
                  <Text style={[styles.pageSummaryText, { color: palette.text }]}>
                    {percent ? `${start || 0}% → ${end || 0}%` : `${pages} ${pages === 1 ? 'página nesta leitura' : 'páginas nesta leitura'}`}
                  </Text>
                  <Text style={[styles.totalPages, { color: palette.muted }]}>{percent ? 'de 100%' : `de ${totalPages}`}</Text>
                </View>
              </PaperSurface>
            ) : null}
            <PaperSurface isNight={isNight} backgroundColor={palette.surface} borderColor={palette.border} style={styles.card}>
              <Text style={[styles.sectionTitle, { color: palette.text }]}>
                {mode === 'completion' ? 'Quando você terminou?' : 'Quando você leu?'}
              </Text>
              <View style={styles.choices}>
                {choice('Hoje', !customDate && selectedDate === today, () => setRelativeDate(0))}
                {choice('Ontem', !customDate && selectedDate === localDateKey(yesterday), () =>
                  setRelativeDate(-1),
                )}
                {choice(
                  'Outra data',
                  customDate,
                  () => {
                    setCustomDate(true);
                    setError('');
                  },
                  'calendar-outline',
                )}
              </View>
              {customDate ? (
                <View
                  style={[
                    styles.dateField,
                    { backgroundColor: palette.surfaceAlt, borderColor: error && errorField === 'date' ? palette.danger : palette.border },
                  ]}
                >
                  <Ionicons name="calendar-outline" color={palette.accent} size={19} accessible={false} />
                  <AppTextInput
                    accessibilityLabel="Data da leitura"
                    value={date}
                    onChangeText={(text) => {
                      setDate(text);
                      setError('');
                    }}
                    placeholder="DD/MM/AAAA"
                    maxLength={10}
                    selectTextOnFocus
                    keyboardType="numbers-and-punctuation"
                    keyboardAppearance={isNight ? 'dark' : 'light'}
                    selectionColor={palette.accent}
                    placeholderTextColor={palette.muted}
                    style={[styles.dateInput, { color: palette.text }]}
                  />
                </View>
              ) : null}
              <FieldError isNight={isNight} message={errorField === 'date' ? error : undefined} />
            </PaperSurface>
            {mode !== 'completion' ? (
              <>
                <View
                  onLayout={(event) => {
                    durationTop.current = event.nativeEvent.layout.y;
                  }}
                >
                  <PaperSurface isNight={isNight} backgroundColor={palette.surface} borderColor={palette.border} style={styles.card}>
                    <View style={styles.sectionHeading}>
                      <Text style={[styles.sectionTitle, { color: palette.text }]}>Tempo de leitura</Text>
                      {manual ? (
                        <Text style={[styles.optional, { color: palette.muted }]}>Opcional</Text>
                      ) : null}
                    </View>
                    {manual ? (
                      <>
                        <Pressable
                          accessibilityRole="button"
                          accessibilityLabel="Escolher duração da leitura"
                          accessibilityState={{ expanded: durationOpen }}
                          onPress={() => {
                            Keyboard.dismiss();
                            setDurationOpen(!durationOpen);
                          }}
                          style={({ pressed }) => [styles.durationHeading, pressed && styles.pressed]}
                        >
                          <View style={[styles.cardBadge, { backgroundColor: palette.selection }]}>
                            <Ionicons name="timer-outline" size={20} color={palette.accent} accessible={false} />
                          </View>
                          <View style={styles.durationCopy}>
                            <Text style={[styles.durationValue, { color: palette.text }]}>
                              {minutes
                                ? duration < 1
                                  ? `${Math.round(duration * 60)} s`
                                  : `${hours ? `${hours} h ` : ''}${minutePart} min`
                                : 'Sem tempo informado'}
                            </Text>
                            <Text style={[styles.durationHint, { color: palette.muted }]}>
                              {durationOpen ? 'Deslize para escolher' : 'Toque para escolher horas e minutos'}
                            </Text>
                          </View>
                          <Ionicons
                            name={durationOpen ? 'chevron-up' : 'chevron-down'}
                            size={18}
                            color={palette.muted}
                          />
                        </Pressable>
                        {durationOpen ? (
                          <View style={styles.wheels}>
                            <View style={styles.wheelColumn}>
                              <Text style={[styles.controlLabel, { color: palette.muted }]}>Horas</Text>
                              <Host
                                colorScheme={isNight ? 'dark' : 'light'}
                                seedColor={palette.accent}
                                ignoreSafeArea="all"
                                style={styles.wheel}
                              >
                                <Picker
                                  appearance="wheel"
                                  selectedValue={hours}
                                  onValueChange={(value) => selectMinutes(Number(value) * 60 + minutePart)}
                                  testID="reading-hours"
                                >
                                  {hourOptions.map((value) => (
                                    <Picker.Item key={value} label={`${value} h`} value={value} />
                                  ))}
                                </Picker>
                              </Host>
                            </View>
                            <View style={styles.wheelColumn}>
                              <Text style={[styles.controlLabel, { color: palette.muted }]}>Minutos</Text>
                              <Host
                                colorScheme={isNight ? 'dark' : 'light'}
                                seedColor={palette.accent}
                                ignoreSafeArea="all"
                                style={styles.wheel}
                              >
                                <Picker
                                  appearance="wheel"
                                  selectedValue={minutePart}
                                  onValueChange={(value) => selectMinutes(hours * 60 + Number(value))}
                                  testID="reading-minutes"
                                >
                                  {MINUTES.map((value) => (
                                    <Picker.Item key={value} label={`${value} min`} value={value} />
                                  ))}
                                </Picker>
                              </Host>
                            </View>
                          </View>
                        ) : null}
                        <View style={styles.durationPresets}>
                          {[15, 30, 45, 60].map((value) =>
                            choice(
                              value === 60 ? '1 h' : `${value} min`,
                              minutes !== '' && duration === value,
                              () => selectMinutes(value),
                            ),
                          )}
                        </View>
                        {minutes ? (
                          <Pressable
                            accessibilityRole="button"
                            onPress={() => {
                              setMinutes('');
                              setDurationOpen(false);
                              setError('');
                            }}
                            accessibilityLabel="Não informar tempo"
                            style={({ pressed }) => [styles.clearDuration, pressed && styles.pressed]}
                          >
                            <Ionicons name="close-circle-outline" size={16} color={palette.muted} />
                            <Text style={[styles.optional, { color: palette.muted }]}>Não informar tempo</Text>
                          </Pressable>
                        ) : null}
                      </>
                    ) : (
                      <View style={styles.timerReadOnly}>
                        <View style={[styles.cardBadge, { backgroundColor: palette.selection }]}>
                          <Ionicons name="timer-outline" size={20} color={palette.accent} accessible={false} />
                        </View>
                        <Text style={[styles.durationValue, { color: palette.text }]}>
                          {formatReadingDuration(session?.durationSeconds)}
                        </Text>
                        <Text style={[styles.optional, { color: palette.muted }]}>
                          {session && readingTimeLabel(session)}
                        </Text>
                      </View>
                    )}
                    <FieldError isNight={isNight} message={errorField === 'duration' ? error : undefined} />
                  </PaperSurface>
                </View>

                <PaperSurface isNight={isNight} backgroundColor={palette.surface} borderColor={palette.border} style={styles.detailsCard}>
                  <Pressable
                    accessibilityRole="button"
                    accessibilityLabel={detailsOpen ? 'Detalhes da leitura' : 'Adicionar nome e observações'}
                    accessibilityState={{ expanded: detailsOpen }}
                    onPress={() => setDetailsOpen(!detailsOpen)}
                    style={({ pressed }) => [styles.detailsToggle, pressed && styles.pressed]}
                  >
                    <View style={[styles.cardBadge, { backgroundColor: palette.selection }]}>
                      <Ionicons name="create-outline" size={18} color={palette.accent} accessible={false} />
                    </View>
                    <Text style={[styles.detailsLabel, { color: palette.text }]}>
                      {detailsOpen ? 'Detalhes da leitura' : 'Adicionar nome e observações'}
                    </Text>
                    <Ionicons name={detailsOpen ? 'chevron-up' : 'chevron-down'} size={18} color={palette.muted} />
                  </Pressable>
                  {detailsOpen ? (
                    <View style={[styles.detailsFields, { borderTopColor: palette.border }]}>
                      <View style={styles.field}>
                        <Text style={[styles.fieldLabel, { color: palette.muted }]}>Nome da leitura</Text>
                        <AppTextInput
                          accessibilityLabel="Nome da leitura"
                          value={name}
                          onChangeText={value => {
                            setName(value);
                            if (!value.trim() && sharing.name) setSharing({ ...sharing, name: false });
                          }}
                          maxLength={80}
                          placeholder="Ex.: Antes de dormir"
                          keyboardAppearance={isNight ? 'dark' : 'light'}
                          placeholderTextColor={palette.muted}
                          selectionColor={palette.accent}
                          returnKeyType="done"
                          style={[
                            styles.singleInput,
                            {
                              backgroundColor: palette.surfaceAlt,
                              borderColor: palette.border,
                              color: palette.text,
                            },
                          ]}
                        />
                      </View>
                      <View style={styles.field}>
                        <Text style={[styles.fieldLabel, { color: palette.muted }]}>
                          O que ficou desta leitura?
                        </Text>
                        <AppTextInput
                          accessibilityLabel="Observações da leitura"
                          value={description}
                          onChangeText={setDescription}
                          maxLength={500}
                          placeholder="Uma ideia, uma sensação, algo para lembrar…"
                          multiline
                          keyboardAppearance={isNight ? 'dark' : 'light'}
                          placeholderTextColor={palette.muted}
                          selectionColor={palette.accent}
                          textAlignVertical="top"
                          style={[
                            styles.input,
                            styles.descriptionInput,
                            {
                              backgroundColor: palette.surfaceAlt,
                              borderColor: palette.border,
                              color: palette.text,
                            },
                          ]}
                        />
                      </View>
                    </View>
                  ) : null}
                </PaperSurface>
              </>
            ) : null}
          </>
        ) : (
          <Text style={[styles.body, { color: palette.muted }]}>
            Este livro não está mais disponível na biblioteca.
          </Text>
        )}
        {!timerBlocked && book && !session && mode !== 'completion' && (
          <SessionPreview book={book} name={name} description={description}
            pages={percent ? Math.max(0, toPage(Number(end), lastPercent, lastPage) - toPage(Number(start), firstPercent, firstPage)) : pages}
            seconds={duration > 0 ? Math.round(duration * 60) : undefined}
            choice={sharing} onChange={setSharing} />
        )}
      </FormScrollView>
      {!timerBlocked && (session || book) ? (
        <View
          style={[
            styles.footer,
            {
              backgroundColor: palette.background,
              paddingBottom: Math.max(insets.bottom, 12),
            },
          ]}
        >
          <FieldError isNight={isNight} message={errorField === 'form' ? error : undefined} />
          <PrimaryButton
            label={mode === 'completion' ? 'Salvar data' : session ? 'Salvar alterações' : sharing.publish ? 'Salvar e publicar' : 'Registrar leitura'}
            isNight={isNight}
            onPress={save}
          />
        </View>
      ) : null}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { width: '100%', maxWidth: 600, alignSelf: 'center', gap: 14, paddingHorizontal: 18, paddingTop: 6, paddingBottom: 24 },
  bookHeroCard: { padding: 14 },
  bookHero: { flexDirection: 'row', gap: 14, alignItems: 'center' },
  cover: { width: 68, height: 102, borderRadius: 8, borderCurve: 'continuous', overflow: 'hidden' },
  coverFallback: { flex: 1, padding: 8, justifyContent: 'space-between' },
  coverSpine: { position: 'absolute', left: 5, top: 0, bottom: 0, width: 1 },
  coverTitle: { fontFamily: typography.editorial, fontSize: 10, lineHeight: 13 },
  coverAuthor: { fontSize: 7, lineHeight: 10 },
  bookCopy: { flex: 1, gap: 4 },
  bookTitle: { fontFamily: typography.editorial, fontSize: 21, lineHeight: 26 },
  bookAuthor: { fontSize: 13.5, lineHeight: 18 },
  bookmarkPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: radii.full,
    marginTop: 4,
  },
  bookPage: { fontSize: 12, fontWeight: '600', fontVariant: ['tabular-nums'] },
  card: { padding: 18, gap: 12 },
  cardHeader: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cardHeaderCopy: { flex: 1 },
  cardBadge: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageCard: { padding: 0, overflow: 'hidden' },
  pageCardHead: { paddingHorizontal: 18, paddingTop: 18, paddingBottom: 4 },
  sectionHeading: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 10 },
  sectionTitle: { fontFamily: typography.editorial, fontSize: 20, lineHeight: 25 },
  body: { fontSize: 15, lineHeight: 22 },
  controlLabel: { fontSize: 13, fontWeight: '500', textAlign: 'center' },
  pageSelectors: { flexDirection: 'row', paddingVertical: 14 },
  stackedSelectors: { flexDirection: 'column', gap: 14 },
  stackedDivider: { width: '100%', height: StyleSheet.hairlineWidth, marginVertical: 0 },
  fieldLabel: { fontSize: 13, fontWeight: '600' },
  pageColumn: { flex: 1, alignItems: 'center', gap: 4 },
  pageNumber: {
    fontSize: 38,
    fontFamily: typography.editorial,
    textAlign: 'center',
    minWidth: 80,
    minHeight: 54,
    height: 54,
    paddingVertical: 0,
    paddingTop: 0,
    paddingBottom: 0,
    fontVariant: ['tabular-nums'],
  },
  pageSteps: { flexDirection: 'row', gap: 16, marginTop: 4 },
  pageStep: {
    width: 42,
    height: 42,
    borderRadius: 13,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  pageDivider: { width: StyleSheet.hairlineWidth, marginVertical: 10 },
  pageSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 7,
    paddingHorizontal: 18,
    paddingVertical: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  pageSummaryText: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  totalPages: { fontSize: 12, marginLeft: 'auto', fontVariant: ['tabular-nums'] },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  choice: {
    flexGrow: 1,
    minHeight: 42,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 13,
    borderCurve: 'continuous',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  choiceText: { fontSize: 14, fontWeight: '600' },
  dateField: {
    height: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    borderCurve: 'continuous',
    paddingHorizontal: 14,
  },
  dateInput: {
    flex: 1,
    height: '100%',
    fontSize: 16,
    paddingVertical: 0,
    paddingTop: 0,
    paddingBottom: 0,
    fontVariant: ['tabular-nums'],
  },
  optional: { fontSize: 12, lineHeight: 18 },
  durationHeading: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 46 },
  durationCopy: { flex: 1, gap: 2 },
  durationValue: { fontFamily: typography.editorial, fontSize: 21 },
  durationHint: { fontSize: 12, lineHeight: 17 },
  durationPresets: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  wheels: { flexDirection: 'row', gap: 8 },
  wheelColumn: { flex: 1, gap: 0 },
  wheel: { width: '100%', height: 144 },
  clearDuration: {
    minHeight: 38,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 6,
  },
  timerReadOnly: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 12,
  },
  detailsCard: { padding: 0, overflow: 'hidden' },
  detailsToggle: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, paddingVertical: 10 },
  detailsLabel: { flex: 1, fontSize: 15, fontWeight: '600' },
  detailsFields: { borderTopWidth: StyleSheet.hairlineWidth, padding: 16, gap: 14 },
  field: { gap: 6 },
  singleInput: {
    ...controls.input,
    height: 48,
    minHeight: 48,
    borderRadius: 12,
    paddingVertical: 0,
    paddingTop: 0,
    paddingBottom: 0,
  },
  input: { ...controls.input, borderRadius: 12 },
  descriptionInput: { minHeight: 110, lineHeight: 22 },
  footer: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingTop: 8, paddingHorizontal: 18, gap: 10 },
  keyboardButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabled: controls.buttonDisabled,
  pressed: controls.buttonPressed,
});
