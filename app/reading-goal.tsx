import { useAppTheme } from '@/src/app-theme';
import { useCollectionPurchases } from '@/src/services/collection-access';
import { hasPlusAccess } from '@/src/config/features';
import { GoalSlider } from '@/src/components/goal-slider';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { PrimaryButton } from '@/src/components/primary-button';
import { SegmentedTabs } from '@/src/components/segmented-tabs';
import { PaperSurface } from '@/src/components/paper-surface';
import { tactileReliefStyle } from '@/src/components/tactile-card';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Keyboard, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AppTextInput } from '@/src/components/app-text-input';
import { FormScrollView } from '@/src/components/form-scroll-view';
import { ScreenHeader } from '@/src/components/screen-header';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import { localDateKey } from '@/src/utils/reading-days';
import { annualProgress, type HabitUnit, type AnnualGoal, type HabitGoal } from '@/src/utils/reading-goal';

const GOAL_OPTIONS = {
  minutes: { label: 'Minutos', singular: 'minuto', plural: 'minutos', max: 120, presets: [15, 20, 30, 45, 60] },
  pages: { label: 'Páginas', singular: 'página', plural: 'páginas', max: 200, presets: [10, 15, 20, 30, 50] },
  sessions: { label: 'Sessões', singular: 'sessão', plural: 'sessões', max: 12, presets: [1, 2, 3] },
  annual: { label: 'Livros no ano', singular: 'livro', plural: 'livros', max: 999, presets: [6, 12, 24, 36, 52] },
} as const;
type DailyGoalUnit = Exclude<HabitUnit, 'sessions'> | 'annual';
const FREQUENCY_OPTIONS = [
  { days: 3 as const, label: '3 dias', note: 'Leve' },
  { days: 5 as const, label: '5 dias', note: 'Constante' },
  { days: 7 as const, label: '7 dias', note: 'Diário' },
];
const HABIT_UNIT_TABS = [
  { id: 'minutes' as const, label: 'Minutos', icon: 'time-outline' as const },
  { id: 'pages' as const, label: 'Páginas', icon: 'book-outline' as const },
];

export default function ReadingGoalScreen() {
  const { colors, darkTheme, isNight } = useAppTheme();
  const habitGoalsEnabled = useCollectionPurchases(state => hasPlusAccess(state.plus));
  const profile = useLibraryStore(state => state.profile);
  const books = useLibraryStore(state => state.books);
  const { mode, cycle } = useLocalSearchParams<{ mode?: string; cycle?: string }>();
  const annual = mode !== 'habit';
  const saved = annual ? profile.annualGoal : profile.habitGoal;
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
    buttonBg = softSurface,
    size = 48,
    radius = 16,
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
        styles.stepSquircle,
        { width: size, height: size, borderRadius: radius, backgroundColor: buttonBg },
        tactileReliefStyle(isNight, { borderColor: border, compact: true }),
        disabled && controls.buttonDisabled,
        pressed && styles.pressed,
      ]}
    >
      <Ionicons name={icon} size={20} color={accent} />
    </Pressable>
  );

  const unitLabel = (goalValue || 1) === 1 ? goalOption.singular : goalOption.plural;
  const paceSummary = annual
    ? validGoal
      ? goalValue >= 12
        ? `~${(goalValue / 12).toFixed(goalValue % 12 === 0 ? 0 : 1)} ${goalValue / 12 === 1 ? 'livro' : 'livros'} por mês`
        : `${goalValue} ${unitLabel} em ${year}`
      : `Informe a quantidade para ${year}`
    : validGoal
      ? `${goalValue * days} ${goalOption.plural} por semana`
      : 'Informe sua meta diária';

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
              styles.headerActionButton,
              { backgroundColor: surface },
              tactileReliefStyle(isNight, { borderColor: border, compact: true }),
              pressed && styles.pressed,
            ]}
            onPress={confirmRemove}
          >
            <Ionicons name="trash-outline" size={20} color={danger} />
          </Pressable>
        ) : undefined}
      />

      <FormScrollView style={{ flex: 1 }} contentContainerStyle={styles.scrollContent}>
        {!annual && (
          <SegmentedTabs
            items={HABIT_UNIT_TABS}
            selected={goalUnit === 'pages' ? 'pages' : 'minutes'}
            onSelect={unit => {
              setGoalUnit(unit);
              setGoalDraft(String(savedGoalUnit === unit ? Math.max(1, savedGoalValue) : unit === 'minutes' ? 20 : 10));
            }}
            isNight={isNight}
          />
        )}

        <PaperSurface isNight={isNight} backgroundColor={surface} borderColor={border} style={styles.sectionCard}>
          <View style={styles.cardHeader}>
            <View style={[styles.iconBadge, { backgroundColor: selection }]}>
              <Ionicons name={annual ? 'book-outline' : (goalUnit === 'pages' ? 'book-outline' : 'time-outline')} size={18} color={accent} accessible={false} />
            </View>
            <View style={styles.headerCopy}>
              <Text accessibilityRole="header" style={[styles.cardTitle, { color: ink }]}>
                {annual ? 'Livros a concluir' : 'Meta diária'}
              </Text>
              <Text style={[styles.cardSubtitle, { color: muted }]}>
                {annual ? `Objetivo para ${year}` : `Em ${goalOption.plural} por dia`}
              </Text>
            </View>
            {annual && completedThisYear > 0 && (
              <View style={[styles.completionPill, { backgroundColor: selection }]}>
                <Text style={[styles.progressHint, { color: accent }]}>
                  {completedThisYear} {completedThisYear === 1 ? 'lido' : 'lidos'}
                </Text>
              </View>
            )}
          </View>

          <View style={[styles.divider, { backgroundColor: divider }]} />

          <View style={styles.quantityStepper}>
            {stepButton(
              annual ? 'Diminuir quantidade de livros' : 'Diminuir quantidade diária',
              sliderValue <= 1,
              () => setGoalDraft(String(sliderValue - 1)),
              'remove',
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
              <Text style={[styles.paceSubtitle, { color: muted }]}>{paceSummary}</Text>
            </View>
            {stepButton(
              annual ? 'Aumentar quantidade de livros' : 'Aumentar quantidade diária',
              sliderValue >= goalLimit,
              () => setGoalDraft(String(sliderValue + 1)),
              'add',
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

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.presetStrip}
          >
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
                    },
                    tactileReliefStyle(isNight, { borderColor: active ? accent : border, compact: true }),
                    pressed && styles.pressed,
                  ]}
                >
                  <Text style={[styles.presetText, { color: active ? accent : muted }, active && styles.presetTextActive]}>
                    {preset} {annual ? 'livros' : goalUnit === 'minutes' ? 'min' : 'pág'}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {!validGoal && goalDraft !== '' && (
            <Text accessibilityLiveRegion="polite" style={[styles.errorText, { color: danger }]}>
              Informe uma quantidade entre 1 e {goalLimit}.
            </Text>
          )}
        </PaperSurface>

        <PaperSurface isNight={isNight} backgroundColor={surface} borderColor={border} style={styles.sectionCard}>
          {annual ? (
            <View style={styles.inlineRow}>
              <View style={styles.inlineCopy}>
                <Text accessibilityRole="header" style={[styles.cardTitle, { color: ink }]}>Ano da meta</Text>
                <Text style={[styles.inlineHint, { color: muted }]}>Ciclo de leitura</Text>
              </View>
              <View style={styles.yearStepper}>
                {stepButton(
                  'Ano anterior',
                  year <= minimumYear,
                  () => setYear(value => Math.max(minimumYear, value - 1)),
                  'chevron-back',
                  softSurface,
                  40,
                  13,
                )}
                <Text accessibilityLiveRegion="polite" style={[styles.yearValue, { color: ink }]}>{year}</Text>
                {stepButton(
                  'Próximo ano',
                  year >= 9999,
                  () => setYear(value => Math.min(9999, value + 1)),
                  'chevron-forward',
                  softSurface,
                  40,
                  13,
                )}
              </View>
            </View>
          ) : (
            <>
              <View style={styles.inlineCopy}>
                <Text accessibilityRole="header" style={[styles.cardTitle, { color: ink }]}>Frequência semanal</Text>
                <Text style={[styles.inlineHint, { color: muted }]}>Dias com meta na semana</Text>
              </View>
              <View style={[styles.frequencyRow, fontScale > 1.25 && styles.frequencyStack]}>
                {FREQUENCY_OPTIONS.map(option => {
                  const selected = days === option.days;
                  return (
                    <Pressable
                      key={option.days}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      onPress={() => {
                        haptic();
                        setDays(option.days);
                      }}
                      style={({ pressed }) => [
                        styles.frequencyOption,
                        {
                          backgroundColor: selected ? selection : softSurface,
                        },
                        tactileReliefStyle(isNight, { borderColor: selected ? accent : border, compact: true }),
                        pressed && styles.pressed,
                      ]}
                    >
                      <Text style={[styles.frequencyValue, { color: selected ? accent : ink }]}>{option.label}</Text>
                      <Text style={[styles.frequencyNote, { color: selected ? accent : muted }]}>{option.note}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </>
          )}
        </PaperSurface>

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
    paddingTop: 6,
    paddingBottom: 24,
  },
  headerActionButton: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionCard: {
    gap: 16,
    padding: 20,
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
    lineHeight: 18,
  },
  completionPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  progressHint: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  divider: {
    height: StyleSheet.hairlineWidth,
  },
  stepSquircle: {
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  quantityStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 6,
  },
  numberWrap: {
    flex: 1,
    alignItems: 'center',
    gap: 3,
  },
  goalNumber: {
    minWidth: 112,
    minHeight: 62,
    height: 62,
    paddingHorizontal: 8,
    paddingVertical: 0,
    backgroundColor: 'transparent',
    fontFamily: typography.editorial,
    fontSize: 54,
    lineHeight: 60,
    fontVariant: ['tabular-nums'],
  },
  unitSubtitle: {
    fontSize: 14,
    fontWeight: '600',
  },
  paceSubtitle: {
    fontSize: 12,
    lineHeight: 16,
    fontVariant: ['tabular-nums'],
  },
  sliderWrap: {
    marginTop: -2,
  },
  presetStrip: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 2,
  },
  presetChip: {
    height: 36,
    paddingHorizontal: 14,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  presetText: {
    fontSize: 13,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  presetTextActive: {
    fontWeight: '700',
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
    fontSize: 13,
    lineHeight: 18,
  },
  yearStepper: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  yearValue: {
    minWidth: 56,
    textAlign: 'center',
    fontFamily: typography.editorial,
    fontSize: 22,
    fontVariant: ['tabular-nums'],
  },
  frequencyRow: {
    flexDirection: 'row',
    gap: 10,
  },
  frequencyStack: {
    flexDirection: 'column',
  },
  frequencyOption: {
    flex: 1,
    minHeight: 58,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 15,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  frequencyValue: {
    fontSize: 15,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
  frequencyNote: {
    fontSize: 12,
    fontWeight: '500',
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
