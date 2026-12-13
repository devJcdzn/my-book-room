import { useCollectionPurchases } from '@/src/services/collection-access';
import { hasPlusAccess } from '@/src/config/features';
import { GoalSlider } from '@/src/components/goal-slider';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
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
import { annualProgress, type HabitUnit, type AnnualGoal, type HabitGoal } from '@/src/utils/reading-goal';

const GOAL_OPTIONS = {
  minutes: { label: 'Minutos', singular: 'minuto', plural: 'minutos', max: 120, presets: [15, 20, 30, 45, 60] },
  pages: { label: 'Páginas', singular: 'página', plural: 'páginas', max: 200, presets: [10, 15, 20, 30, 50] },
  sessions: { label: 'Sessões', singular: 'sessão', plural: 'sessões', max: 12, presets: [1, 2, 3] },
  annual: { label: 'Livros no ano', singular: 'livro', plural: 'livros', max: 999, presets: [6, 12, 24, 36, 52] },
} as const;
type DailyGoalUnit = Exclude<HabitUnit, 'sessions'> | 'annual';
const goalIcons = { minutes: 'time-outline', pages: 'book-outline', sessions: 'timer-outline', annual: 'calendar-outline' } as const;

export default function ReadingGoalScreen() {
  const habitGoalsEnabled = useCollectionPurchases(state => hasPlusAccess(state.plus));
  const profile = useLibraryStore(state => state.profile);
  const books = useLibraryStore(state => state.books);
  const { mode, cycle } = useLocalSearchParams<{ mode?: string; cycle?: string }>();
  const annual = mode !== 'habit';
  const saved = annual ? profile.annualGoal : profile.habitGoal;
  const isNight = resolveAmbience(useLibraryStore(state => state.ambienceMode)) === 'night';
  const { fontScale } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();

  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const selection = isNight ? darkTheme.selection : colors.sageSoft;
  const surface = isNight ? darkTheme.surface : colors.paper;
  const softSurface = isNight ? darkTheme.surfaceElevated : colors.softFill;
  const border = isNight ? darkTheme.border : colors.lineSubtle;
  const divider = isNight ? darkTheme.borderSubtle : colors.line;
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const danger = isNight ? darkTheme.danger : colors.danger;

  const haptic = () => {
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
  };

  const goBack = () => {
    Keyboard.dismiss();
    if (router.canGoBack()) router.back();
    else router.replace('/reading-insights');
  };
  const [goalDraft, setGoalDraft] = useState(String(saved?.target ?? (annual ? 1 : 20)));
  const [goalUnit, setGoalUnit] = useState<DailyGoalUnit>(annual ? 'annual' : profile.habitGoal?.unit === 'pages' ? 'pages' : 'minutes');
  const goalOption = GOAL_OPTIONS[goalUnit];
  const savedGoalValue = saved?.target ?? 0;
  const savedGoalUnit = saved?.type === 'annual' ? 'annual' : saved?.unit;
  const currentYear = new Date().getFullYear();
  const minimumYear = Math.min(currentYear, saved?.type === 'annual' ? saved.year : currentYear);
  const [year, setYear] = useState(saved?.type === 'annual' && cycle !== 'new' ? saved.year : currentYear);
  const [days, setDays] = useState<3 | 5 | 7>(saved?.type === 'habit' ? saved.days : 5);
  const goalLimit = Math.max(goalOption.max, savedGoalUnit === goalUnit ? savedGoalValue : 0);
  const goalValue = Number(goalDraft);
  const validGoal = Number.isInteger(goalValue) && goalValue >= 1 && goalValue <= goalLimit;
  const sliderValue = Math.min(goalLimit, Math.max(1, goalValue));
  const completedThisYear = annual ? annualProgress(books, year) : 0;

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
      if (!hasPlusAccess(useCollectionPurchases.getState().plus) || goalUnit === 'annual') return;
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

  const confirmRemove = () =>
    Alert.alert('Remover meta?', 'Sua meta de leitura será desativada.', [
      { text: 'Cancelar', style: 'cancel' },
      { text: 'Remover', style: 'destructive', onPress: () => saveGoal(undefined) },
    ]);

  const stepButton = (
    label: string,
    disabled: boolean,
    onPress: () => void,
    icon: 'remove' | 'add' | 'chevron-back' | 'chevron-forward',
    buttonBg = surface,
    size = 44,
  ) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        haptic();
        onPress();
      }}
      style={({ pressed }) => [
        controls.iconButton,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: buttonBg },
        disabled && controls.buttonDisabled,
        pressed && styles.pressed,
      ]}
    >
      <Ionicons name={icon} size={20} color={accent} />
    </Pressable>
  );

  const unitLabel = (goalValue || 1) === 1 ? goalOption.singular : goalOption.plural;
  const summaryText = annual
    ? `Concluir ${validGoal ? goalValue : '—'} ${unitLabel} em ${year}`
    : `Ler ${validGoal ? goalValue : '—'} ${unitLabel} por dia · ${days} dias/sem`;

  return (
    <KeyboardAvoidingView
      enabled={Platform.OS === 'ios'}
      behavior="padding"
      style={{ flex: 1, backgroundColor: isNight ? darkTheme.bg : colors.cream }}
    >
      <Stack.Screen options={{ headerShown: false }} />
      <ScreenHeader
        title={annual ? 'Meta anual' : 'Rotina de leitura'}
        isNight={isNight}
        onBack={goBack}
        right={saved && cycle !== 'new' ? (
          <Pressable
            accessibilityLabel="Remover meta"
            accessibilityRole="button"
            style={({ pressed }) => [
              controls.iconButton,
              { backgroundColor: surface, borderWidth: StyleSheet.hairlineWidth, borderColor: divider },
              pressed && styles.pressed,
            ]}
            onPress={confirmRemove}
          >
            <Ionicons name="trash-outline" size={20} color={danger} />
          </Pressable>
        ) : undefined}
      />

      <FormScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollContent}>
        <View style={[styles.mainCard, { backgroundColor: surface, borderColor: border }]}>
          <View style={styles.cardHeader}>
            <View style={[styles.iconBadge, { backgroundColor: selection }]}>
              <Ionicons name={annual ? 'calendar-outline' : 'time-outline'} size={19} color={accent} accessible={false} />
            </View>
            <View style={styles.headerCopy}>
              <Text accessibilityRole="header" style={[styles.cardTitle, { color: ink }]}>
                {annual ? 'Seu objetivo anual' : 'Sua rotina semanal'}
              </Text>
              <Text style={[styles.cardSubtitle, { color: accent }]}>{summaryText}</Text>
            </View>
          </View>

          {!annual && (
            <>
              <View style={[styles.divider, { backgroundColor: divider }]} />
              <View style={styles.sectionBlock}>
                <Text style={[styles.sectionLabel, { color: ink }]}>Como você quer medir sua leitura?</Text>
                <View style={[styles.segmentedTrack, { backgroundColor: softSurface }, fontScale > 1.25 && styles.frequencyStack]}>
                  {(['minutes', 'pages'] as const).map(unit => {
                    const selected = goalUnit === unit;
                    return (
                      <Pressable
                        key={unit}
                        accessibilityRole="button"
                        accessibilityState={{ selected }}
                        onPress={() => {
                          if (selected) return;
                          haptic();
                          setGoalUnit(unit);
                          setGoalDraft(String(savedGoalUnit === unit ? Math.max(1, savedGoalValue) : unit === 'minutes' ? 20 : 10));
                        }}
                        style={({ pressed }) => [
                          styles.segmentOption,
                          {
                            backgroundColor: selected ? surface : 'transparent',
                            borderColor: selected ? divider : 'transparent',
                          },
                          pressed && styles.pressed,
                        ]}
                      >
                        <Ionicons name={goalIcons[unit]} size={17} color={selected ? accent : muted} />
                        <Text style={[styles.segmentLabel, { color: selected ? ink : muted }, selected && styles.segmentLabelSelected]}>
                          {GOAL_OPTIONS[unit].label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            </>
          )}

          <View style={[styles.divider, { backgroundColor: divider }]} />

          <View style={styles.sectionBlock}>
            <View style={styles.labelRow}>
              <Text style={[styles.sectionLabel, { color: ink }]}>
                {annual ? 'Livros a concluir' : 'Quantidade por dia'}
              </Text>
              {annual && completedThisYear > 0 && (
                <Text style={[styles.progressHint, { color: accent }]}>
                  {completedThisYear} {completedThisYear === 1 ? 'concluído' : 'concluídos'} em {year}
                </Text>
              )}
            </View>

            <View style={[styles.heroQuantity, { backgroundColor: selection }]}>
              <View style={styles.quantityStepper}>
                {stepButton(
                  annual ? 'Diminuir quantidade de livros' : 'Diminuir quantidade diária',
                  sliderValue <= 1,
                  () => setGoalDraft(String(sliderValue - 1)),
                  'remove',
                  surface,
                )}
                <View style={styles.numberWrap}>
                  <AppTextInput
                    accessibilityLabel={annual ? 'Livros a concluir' : 'Quantidade por dia'}
                    placeholder="1"
                    keyboardType="number-pad"
                    keyboardAppearance={isNight ? 'dark' : 'light'}
                    selectionColor={accent}
                    value={goalDraft}
                    maxLength={4}
                    selectTextOnFocus
                    textAlign="center"
                    onChangeText={value => setGoalDraft(value.replace(/[^0-9]/g, ''))}
                    style={[styles.goalNumber, { color: ink }]}
                  />
                  <Text style={[styles.unitSubtitle, { color: accent }]}>
                    {unitLabel}{annual ? ` em ${year}` : ' por dia'}
                  </Text>
                </View>
                {stepButton(
                  annual ? 'Aumentar quantidade de livros' : 'Aumentar quantidade diária',
                  sliderValue >= goalLimit,
                  () => setGoalDraft(String(sliderValue + 1)),
                  'add',
                  surface,
                )}
              </View>

              {!annual && (
                <View style={styles.sliderWrap}>
                  <GoalSlider
                    value={sliderValue}
                    maximum={goalLimit}
                    isNight={isNight}
                    onChange={value => setGoalDraft(String(value))}
                  />
                </View>
              )}
            </View>

            <View style={styles.presetRow}>
              {goalOption.presets.map(preset => {
                const active = validGoal && goalValue === preset;
                return (
                  <Pressable
                    key={preset}
                    accessibilityRole="button"
                    accessibilityLabel={`${preset} ${goalOption.plural}`}
                    accessibilityState={{ selected: active }}
                    onPress={() => {
                      haptic();
                      setGoalDraft(String(preset));
                    }}
                    style={({ pressed }) => [
                      styles.presetChip,
                      {
                        backgroundColor: active ? selection : softSurface,
                        borderColor: active ? accent : 'transparent',
                      },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={[styles.presetText, { color: active ? accent : muted }, active && styles.presetTextActive]}>
                      {preset} {annual ? 'livros' : goalUnit === 'minutes' ? 'min' : 'pág'}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {!validGoal && goalDraft !== '' && (
              <Text accessibilityLiveRegion="polite" style={[styles.errorText, { color: danger }]}>
                Informe uma quantidade entre 1 e {goalLimit}.
              </Text>
            )}
          </View>

          <View style={[styles.divider, { backgroundColor: divider }]} />

          {annual ? (
            <View style={styles.inlineRow}>
              <View style={styles.inlineCopy}>
                <Text style={[styles.sectionLabel, { color: ink }]}>Ano da meta</Text>
                <Text style={[styles.inlineHint, { color: muted }]}>Ciclo de leitura</Text>
              </View>
              <View style={[styles.yearStepper, { backgroundColor: softSurface }]}>
                {stepButton(
                  'Ano anterior',
                  year <= minimumYear,
                  () => setYear(value => Math.max(minimumYear, value - 1)),
                  'chevron-back',
                  surface,
                  36,
                )}
                <Text accessibilityLiveRegion="polite" style={[styles.yearValue, { color: ink }]}>{year}</Text>
                {stepButton(
                  'Próximo ano',
                  year >= 9999,
                  () => setYear(value => Math.min(9999, value + 1)),
                  'chevron-forward',
                  surface,
                  36,
                )}
              </View>
            </View>
          ) : (
            <View style={styles.sectionBlock}>
              <View style={styles.labelRow}>
                <Text style={[styles.sectionLabel, { color: ink }]}>Frequência semanal</Text>
                <Text style={[styles.inlineHint, { color: muted }]}>Dias com meta na semana</Text>
              </View>
              <View style={[styles.segmentedTrack, { backgroundColor: softSurface }, fontScale > 1.25 && styles.frequencyStack]}>
                {([3, 5, 7] as const).map(value => {
                  const selected = days === value;
                  return (
                    <Pressable
                      key={value}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => {
                        haptic();
                        setDays(value);
                      }}
                      style={({ pressed }) => [
                        styles.segmentOption,
                        {
                          backgroundColor: selected ? surface : 'transparent',
                          borderColor: selected ? divider : 'transparent',
                        },
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={[styles.segmentLabel, { color: selected ? ink : muted }, selected && styles.segmentLabelSelected]}>
                        {value} dias
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
          )}
        </View>

        <Text style={[styles.footnote, { color: muted }]}>
          {annual
            ? 'Cada livro concluído na sua biblioteca atualiza automaticamente o progresso do ano.'
            : 'As sessões do mesmo dia são somadas. Ao atingir a meta diária, o dia conta na sua semana.'}
        </Text>
      </FormScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(bottom, 12) }]}>
        <PrimaryButton
          label="Salvar meta"
          isNight={isNight}
          disabled={!validGoal || (!annual && !habitGoalsEnabled)}
          onPress={() => saveGoal(goalValue)}
        />
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    gap: 14,
    paddingHorizontal: 18,
    paddingTop: 4,
    paddingBottom: 24,
  },
  mainCard: {
    gap: 16,
    padding: 20,
    borderRadius: 26,
    borderCurve: 'continuous',
    borderWidth: 1,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCopy: {
    flex: 1,
    gap: 2,
  },
  cardTitle: {
    fontFamily: typography.editorial,
    fontSize: 21,
    lineHeight: 27,
  },
  cardSubtitle: {
    fontFamily: typography.ui,
    fontSize: 13,
    fontWeight: '600',
    lineHeight: 18,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  sectionBlock: {
    gap: 12,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  sectionLabel: {
    fontSize: 15,
    fontWeight: '600',
  },
  progressHint: {
    fontSize: 12,
    fontWeight: '600',
  },
  heroQuantity: {
    paddingVertical: 18,
    paddingHorizontal: 16,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
    gap: 8,
  },
  quantityStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  numberWrap: {
    flex: 1,
    alignItems: 'center',
    gap: 2,
  },
  goalNumber: {
    minWidth: 96,
    minHeight: 56,
    paddingHorizontal: 8,
    paddingVertical: 0,
    backgroundColor: 'transparent',
    fontFamily: typography.editorial,
    fontSize: 48,
    lineHeight: 56,
    fontVariant: ['tabular-nums'],
  },
  unitSubtitle: {
    fontSize: 13,
    fontWeight: '600',
  },
  sliderWrap: {
    marginTop: 4,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetChip: {
    flexGrow: 1,
    minHeight: 36,
    paddingHorizontal: 11,
    paddingVertical: 7,
    borderRadius: radii.full,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetText: {
    fontSize: 12,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  presetTextActive: {
    fontWeight: '700',
  },
  segmentedTrack: {
    flexDirection: 'row',
    padding: 4,
    borderRadius: 14,
    borderCurve: 'continuous',
    gap: 4,
  },
  frequencyStack: {
    flexDirection: 'column',
  },
  segmentOption: {
    flex: 1,
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 11,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },
  segmentLabel: {
    fontSize: 14,
    fontWeight: '500',
    textAlign: 'center',
  },
  segmentLabelSelected: {
    fontWeight: '600',
  },
  inlineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  inlineCopy: {
    flex: 1,
    gap: 2,
  },
  inlineHint: {
    fontSize: 12,
    lineHeight: 17,
  },
  yearStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 4,
    borderRadius: radii.full,
  },
  yearValue: {
    minWidth: 52,
    textAlign: 'center',
    fontFamily: typography.editorial,
    fontSize: 20,
    fontVariant: ['tabular-nums'],
  },
  errorText: {
    fontSize: 13,
    lineHeight: 18,
  },
  footnote: {
    fontSize: 13,
    lineHeight: 19,
    textAlign: 'center',
    paddingHorizontal: 12,
  },
  footer: {
    width: '100%',
    maxWidth: 600,
    alignSelf: 'center',
    paddingHorizontal: 18,
    paddingTop: 8,
  },
  pressed: controls.buttonPressed,
});
