import { ReadingTimeline } from '@/src/components/reading-timeline';
import Animated, { FadeIn, ReduceMotion } from 'react-native-reanimated';
import Ionicons from '@expo/vector-icons/Ionicons';
import { DateTimePicker } from '@expo/ui/community/datetime-picker';
import { BookCover } from '@/src/components/book-cover';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { PaperSurface } from '@/src/components/paper-surface';
import { tactileReliefStyle } from '@/src/components/tactile-card';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppTheme } from '@/src/app-theme';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { AppTextInput, FieldError } from '@/src/components/app-text-input';
import { PrimaryButton } from '@/src/components/primary-button';
import { ScreenHeader } from '@/src/components/screen-header';
import { useOpenPlus } from '@/src/components/plus-cta';
import { hasPlusAccess } from '@/src/config/features';
import { useReadingDay } from '@/src/hooks/use-reading-day';
import { useCollectionPurchases } from '@/src/services/collection-access';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, typography } from '@/src/theme';
import { localDateKey } from '@/src/utils/reading-days';
import { offsetDate, paceForMinutes, suggestedRhythms, planProgress, projectedDeadline, secondsPerPage, type ReadingPlan } from '@/src/utils/reading-plan';

const weekdays = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];
const week = [1, 2, 3, 4, 5, 6, 0];
const modes = [
  { id: 'deadline', label: 'Prazo' },
  { id: 'pace', label: 'Páginas' },
  { id: 'time', label: 'Tempo' },
] as const;
const asDate = (key: string) => new Date(key + 'T12:00:00');

export default function ReadingPlanScreen() {
  const { bookId } = useLocalSearchParams<{ bookId: string }>();
  const book = useLibraryStore(state => state.books.find(item => item.id === bookId && item.status === 'reading'));
  const sessions = useLibraryStore(state => state.readingSessions);
  const plus = useCollectionPurchases(state => hasPlusAccess(state.plus));
  const openPlus = useOpenPlus();
  const today = useReadingDay();
  const previous = book?.readingPlan;
  const [mode, setMode] = useState(previous?.mode ?? 'deadline');
  const [days, setDays] = useState(previous?.days ?? week);
  const [date, setDate] = useState(previous && !previous.paused && previous.deadline >= today ? previous.deadline : '');
  const [pace, setPace] = useState(String(previous?.pace ?? 20));
  const [minutes, setMinutes] = useState(String(previous?.minutes ?? 20));
  const [total, setTotal] = useState('');
  const [picking, setPicking] = useState(false);
  const { width, fontScale } = useWindowDimensions();
  const compact = width < 380 || fontScale > 1.1;
  const [failed, setFailed] = useState(false);
  const speed = useMemo(() => secondsPerPage(sessions, bookId), [sessions, bookId]);
  const { colors, darkTheme, isNight } = useAppTheme();
  const { bottom } = useSafeAreaInsets();
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const tint = isNight ? darkTheme.selection : colors.sageSoft;
  const surface = isNight ? darkTheme.surface : colors.paper;
  const back = () => router.canGoBack() ? router.back() : router.replace('/reading-goals');
  const pages = book?.totalPages || Number(total);
  const current = book?.currentPage ?? 0;
  const remaining = pages - current;
  const byDate = mode === 'deadline';
  const byTime = mode === 'time';
  const quantity = byTime ? minutes : pace;
  const changeQuantity = byTime ? setMinutes : setPace;
  const unit = byTime ? 'Minutos' : 'Páginas';
  const dailyPages = byTime ? paceForMinutes(Number(minutes), speed) : Number(pace);
  const suggestions = useMemo(() => suggestedRhythms(sessions, byTime), [sessions, byTime]);
  const deadline = byDate ? date : projectedDeadline(today, days, remaining, dailyPages);
  const plan: ReadingPlan = {
    mode, days, deadline: deadline ?? '', paused: false, referenceDate: today, referencePage: current,
    pace: byDate ? undefined : dailyPages, minutes: byTime ? Number(minutes) : undefined,
  };
  const progress = deadline && planProgress(plan, { totalPages: pages, currentPage: current }, today);
  const error = !Number.isInteger(pages) || remaining <= 0 ? 'Informe um total maior que a página atual.'
    : !days.length ? 'Escolha pelo menos um dia da semana.'
    : byTime && !speed ? 'Use o cronômetro para estimar seu ritmo.'
    : byTime && Number(minutes) > 1440 ? 'Máximo de 1.440 minutos por dia.'
    : byTime && !dailyPages ? 'Escolha pelo menos ' + Math.ceil(speed! / 60) + ' min.'
    : !deadline ? byDate ? 'Escolha uma data.' : 'Informe as páginas por dia.'
    : deadline < today ? 'Escolha hoje ou uma data futura.'
    : !progress || !progress.slots ? 'Inclua pelo menos um dia de leitura até essa data.' : undefined;
  const target = progress ? progress.target : 0;
  const save = () => {
    if (!book || error || !plus) return;
    useLibraryStore.getState().setReadingPlan(book.id, plan, pages);
    if (useLibraryStore.getState().books.find(b => b.id === book.id)?.readingPlan !== plan) return setFailed(true);
    back();
  };
  const line = isNight ? darkTheme.border : colors.line;
  const step = (delta: number) => (
    <Pressable accessibilityRole="button" accessibilityLabel={(delta > 0 ? 'Aumentar ' : 'Diminuir ') + unit.toLowerCase()}
      onPress={() => changeQuantity(String(Math.max(1, Math.min(byTime ? 1440 : 99999, Number(quantity) + delta))))}
      style={({ pressed }) => [styles.step, { backgroundColor: surface }, tactileReliefStyle(isNight, { borderColor: line, compact: true }), pressed && controls.buttonPressed]}>
      <Ionicons name={delta > 0 ? 'add' : 'remove'} size={24} color={accent} />
    </Pressable>
  );
  const result = byDate ? target + (target === 1 ? ' página por dia' : ' páginas por dia')
    : deadline && 'Até ' + asDate(deadline).toLocaleDateString('pt-BR', { dateStyle: 'long' });

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: isNight ? darkTheme.bg : colors.cream }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader title="Planejar leitura" isNight={isNight} onBack={back} />
      <FormScrollView style={{ flex: 1 }} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.column, styles.content]}>
        {!book ? <Text style={{ color: ink }}>Selecione um livro em leitura.</Text>
          : !plus ? <PrimaryButton label="Conhecer Nookly+" onPress={openPlus} /> : <>
          <View style={styles.row}>
            <BookCover bookId={book.id} color={book.coverColor} coverUrl={book.coverUrl} isbn={book.isbn} artwork={book.artwork} style={styles.cover} />
            <View style={{ flex: 1, gap: 4 }}>
              <Text numberOfLines={2} style={[styles.title, { color: ink }]}>{book.title}</Text>
              <Text style={{ color: muted }}>{remaining > 0 ? remaining === 1 ? '1 página restante' : remaining + ' páginas restantes' : book.author}</Text>
            </View>
          </View>
          {!book.totalPages && <AppTextInput accessibilityLabel="Total de páginas" placeholder="Total de páginas" keyboardType="number-pad"
            maxLength={5} value={total} onChangeText={v => setTotal(v.replace(/\D/g, ''))}
            style={[controls.input, { height: 50, color: ink, backgroundColor: surface, borderColor: line }]} />}
          <SegmentedTabs items={modes} selected={mode} isNight={isNight} onSelect={value => { Keyboard.dismiss(); setMode(value); }} />
          <PaperSurface isNight={isNight} backgroundColor={surface} borderColor={line} style={styles.card}>
            {byDate ? (
              <Pressable accessibilityRole="button" onPress={() => { Keyboard.dismiss(); setPicking(true); }}
                style={({ pressed }) => [styles.row, pressed && controls.buttonPressed]}>
                <View style={[styles.badge, { backgroundColor: tint }]}><Ionicons name="calendar-outline" size={20} color={accent} /></View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Text style={{ color: muted }}>Terminar até</Text>
                  <Text style={[styles.title, { color: ink }]}>{date ? asDate(date).toLocaleDateString('pt-BR', { dateStyle: 'long' }) : 'Escolher data'}</Text>
                </View>
                <Ionicons name="chevron-forward" color={muted} size={18} />
              </Pressable>
            ) : <>
              <Text style={[styles.label, { color: ink }]}>{unit} por dia</Text>
              <View style={styles.row}>
                {step(-1)}
                <AppTextInput value={quantity} onChangeText={v => changeQuantity(v.replace(/\D/g, ''))} maxLength={5} selectTextOnFocus
                  keyboardType="number-pad" accessibilityLabel={unit + ' por dia'} style={[styles.number, { color: accent, fontSize: quantity.length > 3 ? 30 : 42 }]} />
                {step(1)}
              </View>
            </>}
            {(byDate || (suggestions.length > 0 && (!byTime || !!speed))) && <View style={[styles.row, { gap: 6 }]}>
              {(byDate ? [7, 15, 30] : suggestions).map((amount, i) => {
                const selected = byDate ? date === offsetDate(today, amount) : Number(quantity) === amount;
                return (
                  <Pressable key={amount} accessibilityRole="button" accessibilityState={{ selected }}
                    onPress={() => {
                      Keyboard.dismiss();
                      if (byDate) setDate(offsetDate(today, amount));
                      else changeQuantity(String(amount));
                    }}
                    style={[styles.preset, { borderColor: line, backgroundColor: selected ? tint : surface }]}>
                    <Text style={{ color: accent, fontSize: 13, fontWeight: '600' }}>{byDate ? amount + ' dias' : ['Leve', 'Habitual', 'Intenso'][i]}</Text>
                    {!byDate && <Text style={{ color: muted, fontSize: 13 }}>{amount} {byTime ? 'min' : 'pág.'}</Text>}
                  </Pressable>
                );
              })}
            </View>}
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: line }} />
            <View style={styles.row}>
              <Text style={[styles.label, { color: ink, flex: 1 }]}>Dias de leitura</Text>
              <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setDays(days.length === 7 ? week.slice(0, 5) : week)}>
                <Text style={{ color: accent, fontWeight: '600' }}>{days.length === 7 ? 'Seg a sex' : 'Todos'}</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', gap: 3 }}>
              {week.map(day => {
                const selected = days.includes(day);
                return (
                  <Pressable key={day} accessibilityRole="checkbox" accessibilityLabel={weekdays[day]} accessibilityState={{ checked: selected }}
                    onPress={() => setDays(old => selected ? old.filter(d => d !== day) : [...old, day])}
                    style={({ pressed }) => [styles.day, { backgroundColor: selected ? tint : surface, borderColor: selected ? tint : line }, pressed && controls.buttonPressed]}>
                    <Text maxFontSizeMultiplier={1.25} style={{ color: selected ? accent : muted, fontWeight: '600', fontSize: 13 }}>{weekdays[day].slice(0, compact ? 1 : 3)}</Text>
                    <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} color={selected ? accent : muted} size={15} />
                  </Pressable>
                );
              })}
            </View>
          </PaperSurface>
          {!error && <ReadingTimeline key={mode + deadline} plan={plan} today={today} remaining={remaining} />}
          {picking && <DateTimePicker value={asDate(date && date >= today ? date : today)} minimumDate={new Date(today + 'T00:00:00')}
            mode="date" display={Platform.OS === 'ios' ? 'spinner' : 'default'} presentation="dialog" locale="pt_BR"
            themeVariant={isNight ? 'dark' : 'light'} accentColor={accent} positiveButton={{ label: 'Confirmar' }} negativeButton={{ label: 'Cancelar' }}
            onDismiss={() => setPicking(false)} onValueChange={(_, value) => { setDate(localDateKey(value)); setPicking(false); }} />}
        </>}
      </FormScrollView>
      {book && plus && <View style={[styles.column, styles.footer, { borderColor: line, paddingBottom: Math.max(bottom, 12) }]}>
        {failed && <FieldError isNight={isNight} message="Não foi possível salvar. Tente novamente." />}
        {error ? <Text style={{ color: muted }}>{error}</Text> : (
          <Animated.View key={mode + deadline + target} entering={FadeIn.duration(160).reduceMotion(ReduceMotion.System)} accessibilityLiveRegion="polite" style={[styles.row, { flexWrap: 'wrap' }]}>
            <Text style={[styles.title, { color: ink }]}>{result}</Text>
            {byTime ? <Text style={{ color: accent }}>≈ {target} pág./dia</Text> : !!speed && <Text style={{ color: accent }}>≈ {Math.max(1, Math.round(speed * target / 60))} min/dia</Text>}
          </Animated.View>
        )}
        <PrimaryButton isNight={isNight} disabled={!!error} label={previous?.paused ? 'Retomar planejamento' : previous ? 'Salvar planejamento' : 'Criar planejamento'} onPress={save} />
      </View>}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  column: { width: '100%', maxWidth: 600, alignSelf: 'center', paddingHorizontal: 18 },
  content: { gap: 16, paddingTop: 8, paddingBottom: 24 },
  footer: { gap: 12, paddingTop: 12, borderTopWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center', justifyContent: 'space-between' },
  cover: { width: 50, height: 74, borderRadius: 5 },
  title: { fontFamily: typography.editorial, fontSize: 21 },
  label: { fontSize: 16, fontWeight: '600' },
  card: { padding: 16, gap: 16 },
  badge: { width: 40, height: 40, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  preset: { flex: 1, minHeight: 46, paddingVertical: 6, gap: 3, alignItems: 'center', justifyContent: 'center', borderRadius: 14, borderWidth: 1 },
  step: { width: 48, height: 48, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  number: { flex: 1, fontFamily: typography.editorial, textAlign: 'center', minHeight: 66, paddingVertical: 0 },
  day: { flex: 1, minHeight: 54, borderRadius: 14, alignItems: 'center', justifyContent: 'center', gap: 4, borderWidth: 1 },
});
