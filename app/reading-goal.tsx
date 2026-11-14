import Ionicons from '@expo/vector-icons/Ionicons';
import { PrimaryButton } from '@/src/components/primary-button';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppTextInput } from '@/src/components/app-text-input';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { ScreenHeader } from '@/src/components/screen-header';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
import { resolveAmbience } from '@/src/types/ambience';
import { localDateKey } from '@/src/utils/reading-days';
import { habitGoalsEnabled, type HabitUnit, type AnnualGoal, type HabitGoal } from '@/src/utils/reading-goal';

const GOAL_OPTIONS = {
  minutes: { label: 'Minutos', singular: 'minuto', plural: 'minutos', max: 120 },
  pages: { label: 'Páginas', singular: 'página', plural: 'páginas', max: 200 },
  sessions: { label: 'Sessões', singular: 'sessão', plural: 'sessões', max: 12 },
  annual: { label: 'Livros no ano', singular: 'livro', plural: 'livros', max: 999 },
} as const;
type DailyGoalUnit = Exclude<HabitUnit, 'sessions'> | 'annual';
const goalIcons = { minutes: 'time-outline', pages: 'book-outline', sessions: 'timer-outline', annual: 'calendar-outline' } as const;


export default function ReadingGoalScreen() {
  const profile = useLibraryStore(state => state.profile);
  const { mode, cycle } = useLocalSearchParams<{ mode?: string; cycle?: string }>();
  const annual = mode !== 'habit';
  const saved = annual ? profile.annualGoal : profile.habitGoal;
  const isNight = resolveAmbience(useLibraryStore(state => state.ambienceMode)) === 'night';
  const { fontScale } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const selection = isNight ? darkTheme.selection : colors.sageSoft;
  const stepperSurface = {
    backgroundColor: isNight ? darkTheme.surface : colors.paper,
    borderColor: isNight ? darkTheme.border : colors.line,
  };
  const goBack = () => {
    Keyboard.dismiss();
    if (router.canGoBack()) router.back();
    else router.replace('/reading-insights');
  };
  const [typesExpanded, setTypesExpanded] = useState(false);
  const [goalDraft, setGoalDraft] = useState(String(saved?.target ?? 1));
  const [goalUnit, setGoalUnit] = useState<DailyGoalUnit>(annual ? 'annual' : profile.habitGoal?.unit === 'pages' ? 'pages' : 'minutes');
  const [sliderWidth, setSliderWidth] = useState(0);
  const goalOption = GOAL_OPTIONS[goalUnit];
  const savedGoalValue = saved?.target ?? 0;
  const savedGoalUnit = saved?.type === 'annual' ? 'annual' : saved?.unit;
  const currentYear = new Date().getFullYear();
  const minimumYear = Math.min(currentYear, saved?.type === 'annual' ? saved.year : currentYear);
  const [year, setYear] = useState(saved?.type === 'annual' && cycle !== 'new' ? saved.year : currentYear);
  const [days, setDays] = useState<3 | 5 | 7>(saved?.type === 'habit' ? saved.days : 7);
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
  const saveGoal = (readingGoal?: number) => {
    if (readingGoal !== undefined && !validGoal) return;
    const state = useLibraryStore.getState();
    if (annual) {
      const previous = state.profile.annualGoal;
      const annualGoal: AnnualGoal | undefined = readingGoal === undefined ? undefined : { type: 'annual', target: readingGoal, year };
      const archived = (state.profile.annualHistory ?? []).filter(goal => goal.year !== year || !annualGoal);
      if (previous && annualGoal && previous.year !== year) archived.push(previous);
      state.updateProfile({ annualGoal, annualHistory: archived });
    } else {
      if (!habitGoalsEnabled || goalUnit === 'annual') return;
      const previous = state.profile.habitGoal;
      const today = localDateKey(new Date());
      if (previous && previous.target === readingGoal && previous.unit === goalUnit && previous.days === days) {
        goBack();
        return;
      }
      const habitHistory = [...(state.profile.habitHistory ?? [])];
      if (previous && previous.startedOn < today) habitHistory.push({ ...previous, endedOn: today });
      const habitGoal: HabitGoal | undefined = readingGoal === undefined ? undefined
        : { type: 'habit', target: readingGoal, unit: goalUnit, days, startedOn: today };
      state.updateProfile({ habitGoal, habitHistory });
    }
    goBack();
  };

  const stepButton = (label: string, disabled: boolean, onPress: () => void,
    icon: 'remove' | 'add' | 'chevron-back' | 'chevron-forward') => (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled }}
      disabled={disabled} onPress={onPress}
      style={({ pressed }) => [controls.iconButton, { backgroundColor: selection },
        disabled && controls.buttonDisabled, pressed && styles.pressed]}>
      <Ionicons name={icon} size={20} color={accent} />
    </Pressable>
  );

  return (
    <KeyboardAvoidingView enabled={Platform.OS === 'ios'} behavior="padding"
      style={{ flex: 1, backgroundColor: isNight ? darkTheme.bg : colors.cream }}>
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader title={annual ? 'Meta anual' : 'Rotina de leitura'} isNight={isNight} onBack={goBack}
        right={saved && cycle !== 'new' ? (
          <Pressable accessibilityLabel="Remover meta" accessibilityRole="button"
            style={({ pressed }) => [controls.iconButton, pressed && styles.pressed]}
            onPress={() => Alert.alert('Remover meta?', 'Sua meta de leitura será desativada.', [
              { text: 'Cancelar', style: 'cancel' },
              { text: 'Remover', style: 'destructive', onPress: () => saveGoal(undefined) },
            ])}>
            <Ionicons name="trash-outline" size={21} color={isNight ? darkTheme.danger : colors.danger} />
          </Pressable>
        ) : undefined} />
      <FormScrollView style={{ flex: 1 }}>
        <View style={styles.goalField}>
          {!annual && <>
          <Text style={[styles.goalLabel, isNight && styles.darkTitle]}>Tipo de meta</Text>
          <View style={[styles.goalSelector, { backgroundColor: isNight ? darkTheme.surface : colors.paper, borderColor: isNight ? darkTheme.border : colors.line }]}>
            <Pressable accessibilityRole="button" accessibilityLabel={`Tipo de meta, ${goalOption.label}`}
              accessibilityState={{ expanded: typesExpanded }} onPress={() => setTypesExpanded(value => !value)}
              style={({ pressed }) => [styles.goalSegment, pressed && styles.pressed]}>
              <Ionicons name={goalIcons[goalUnit]} size={20} color={accent} accessible={false} />
              <Text style={[styles.goalSegmentLabel, isNight && styles.darkTitle]}>{goalOption.label}</Text>
              <Ionicons name={typesExpanded ? 'chevron-up' : 'chevron-down'} size={17} color={accent} accessible={false} />
            </Pressable>
            {typesExpanded && (['minutes', 'pages'] as const).map(unit => {
              const selected = goalUnit === unit;
              return (
                <Pressable key={unit} accessibilityRole="button" accessibilityState={{ selected }}
                  onPress={() => {
                    setTypesExpanded(false);
                    if (selected) return;
                    setGoalUnit(unit);
                    setGoalDraft(String(savedGoalUnit === unit ? Math.max(1, savedGoalValue) : 1));
                  }}
                  style={({ pressed }) => [styles.goalSegment,
                    selected && { backgroundColor: selection }, pressed && styles.pressed]}>
                  <Ionicons name={goalIcons[unit]} size={20} color={selected ? accent : isNight ? darkTheme.textMuted : colors.muted} accessible={false} />
                  <Text style={[styles.goalSegmentLabel, isNight && styles.darkMutedText,
                    selected && { color: accent, fontWeight: '700' }]}>{GOAL_OPTIONS[unit].label}</Text>
                  {selected && <Ionicons name="checkmark" size={19} color={accent} accessible={false} />}
                </Pressable>
              );
            })}
          </View>
          </>}
          <Text style={[styles.goalLabel, isNight && styles.darkTitle]}>{annual ? 'Livros a concluir' : 'Quantidade por dia'}</Text>
          <View style={styles.goalQuantity}>
            <View style={annual ? styles.quantityStepper : undefined}>
              {annual && stepButton('Diminuir quantidade de livros', sliderValue <= 1,
                () => setGoalDraft(String(sliderValue - 1)), 'remove')}
              <AppTextInput accessibilityLabel={annual ? "Livros a concluir" : "Quantidade por dia"} placeholder="1" keyboardType="number-pad"
                value={goalDraft} maxLength={4} selectTextOnFocus textAlign="center"
                onChangeText={value => setGoalDraft(value.replace(/[^0-9]/g, ''))}
                style={[styles.goalNumber, annual && styles.annualNumber, isNight && styles.darkTitle]} />
              {annual && stepButton('Aumentar quantidade de livros', sliderValue >= goalLimit,
                () => setGoalDraft(String(sliderValue + 1)), 'add')}
            </View>
            <Text style={[styles.goalLabel, isNight && styles.darkTitle]}>
              {(goalValue || 1) === 1 ? goalOption.singular : goalOption.plural}
            </Text>
          </View>
          {!annual && <>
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
          </>}
          {!validGoal && goalDraft !== '' && (
            <Text accessibilityLiveRegion="polite" style={{ color: isNight ? darkTheme.danger : colors.danger }}>
              Informe uma quantidade entre 1 e {goalLimit}.
            </Text>
          )}
          {annual ? (
            <View style={{ gap: 6 }}>
              <Text style={[styles.goalLabel, isNight && styles.darkTitle]}>Ano da meta</Text>
              <View style={[styles.yearNavigation, stepperSurface]}>
                {stepButton('Ano anterior', year <= minimumYear,
                  () => setYear(value => Math.max(minimumYear, value - 1)), 'chevron-back')}
                <Text accessibilityLiveRegion="polite" style={[styles.yearValue, isNight && styles.darkTitle]}>{year}</Text>
                {stepButton('Próximo ano', year >= 9999,
                  () => setYear(value => Math.min(9999, value + 1)), 'chevron-forward')}
              </View>
            </View>
          ) : (
            <View style={{ gap: 6 }}>
              <Text style={[styles.goalLabel, isNight && styles.darkTitle]}>Frequência semanal</Text>
              <View style={[styles.frequencyRow, fontScale > 1.25 && styles.frequencyStack]}>
                {([3, 5, 7] as const).map(value => {
                  const selected = days === value;
                  return (
                    <Pressable key={value} accessibilityRole="button" accessibilityState={{ selected }}
                      onPress={() => setDays(value)}
                      style={({ pressed }) => [styles.frequencyButton, {
                        backgroundColor: selected ? selection : isNight ? darkTheme.surface : colors.paper,
                        borderColor: selected ? accent : isNight ? darkTheme.border : colors.line,
                      }, pressed && styles.pressed]}>
                      <Text style={[styles.frequencyLabel, { color: selected ? accent : isNight ? darkTheme.text : colors.ink }]}>
                        {value} dias
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
          {validGoal && <Text style={[styles.goalSummary, isNight && styles.darkMutedText]}>
            {annual ? `Concluir ${goalValue} ${goalValue === 1 ? 'livro' : 'livros'} em ${year}.`
              : `${'Ler'} ${goalValue} ${goalValue === 1 ? goalOption.singular : goalOption.plural} por dia, ${days} dias por semana.`}
          </Text>}
        </View>
      </FormScrollView>
      <View style={{ paddingBottom: Math.max(bottom, 12) }}>
          <View style={styles.goalActions}>
            <PrimaryButton label="Salvar meta" isNight={isNight} disabled={!validGoal || (!annual && !habitGoalsEnabled)} onPress={() => saveGoal(goalValue)} />
          </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  quantityStepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 12, alignSelf: 'stretch' },
  annualNumber: { flexShrink: 1, minWidth: 0, width: 116, paddingHorizontal: 0 },
  yearNavigation: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 10,
    padding: 6, borderRadius: radii.large, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth },
  yearValue: { color: colors.ink, fontSize: 18, fontWeight: '600', fontVariant: ['tabular-nums'] },
  frequencyRow: { flexDirection: 'row', gap: 8 },
  frequencyStack: { flexDirection: 'column' },
  frequencyButton: { flexGrow: 1, minHeight: 44, padding: 8, justifyContent: 'center', borderRadius: radii.medium, borderWidth: StyleSheet.hairlineWidth },
  frequencyLabel: { textAlign: 'center', fontSize: 14, fontWeight: '600' },
  goalField: { gap: 14, padding: 20, paddingBottom: 24 },
  goalSelector: { padding: 4, gap: 2, borderRadius: radii.large, borderCurve: 'continuous', borderWidth: StyleSheet.hairlineWidth },
  goalSegment: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radii.medium },
  goalSegmentLabel: { flex: 1, color: colors.muted, fontSize: 15, fontWeight: '600' },
  goalRange: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 8 },
  goalLimit: { color: colors.muted, fontSize: 12, fontVariant: ['tabular-nums'] },
  goalQuantity: { alignItems: 'center', gap: 8 },
  goalNumber: { minWidth: 90, minHeight: 68, paddingHorizontal: 10, backgroundColor: 'transparent', fontFamily: typography.editorial, fontSize: 42, fontVariant: ['tabular-nums'] },
  goalSlider: { height: 48, paddingHorizontal: 12, justifyContent: 'center' },
  goalTrack: { height: 4, borderRadius: 2, justifyContent: 'center' },
  goalFill: { height: 4, borderRadius: 2 },
  goalThumb: { position: 'absolute', marginLeft: -11, width: 22, height: 22, borderRadius: 11 },
  goalLabel: { color: colors.ink, fontSize: 15, fontWeight: '600' },
  goalSummary: { color: colors.muted, fontSize: 14, lineHeight: 21, textAlign: 'center', marginTop: 6 },
  goalActions: { paddingHorizontal: 20, paddingTop: 8, gap: 4 },
  darkTitle: { color: darkTheme.text },
  darkMutedText: { color: darkTheme.textMuted },
  pressed: controls.buttonPressed,
});
