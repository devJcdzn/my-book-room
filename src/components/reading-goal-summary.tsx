import { useAppTheme } from '@/src/app-theme';
import { BookCover } from '@/src/components/book-cover';
import { PrimaryButton } from '@/src/components/primary-button';
import { TactileCard, tactileReliefStyle } from '@/src/components/tactile-card';
import { useCollectionPurchases } from '@/src/services/collection-access';
import { hasPlusAccess } from '@/src/config/features';
import { useOpenPlus } from '@/src/components/plus-cta';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Canvas, Circle, Path, Skia } from '@shopify/react-native-skia';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { AppState, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLibraryStore } from '@/src/store/library-store';
import { controls, radii, typography } from '@/src/theme';
import { displayReadingDate, localDateKey } from '@/src/utils/reading-days';
import { annualCompletedBooks, annualProgress, goalUnits, habitProgress, routineProgress } from '@/src/utils/reading-goal';

function buildArcPath(cx: number, cy: number, radius: number, startDeg: number, sweepDeg: number) {
  const path = Skia.Path.Make();
  if (sweepDeg <= 0.5) return path;
  const rect = Skia.XYWHRect(cx - radius, cy - radius, radius * 2, radius * 2);
  path.addArc(rect, startDeg, sweepDeg);
  return path;
}

export function ReadingGoalRing({ night, size = 34 }: { night: boolean; size?: number }) {
  const { colors, darkTheme } = useAppTheme();
  const annualGoal = useLibraryStore(state => state.profile.annualGoal);
  const books = useLibraryStore(state => state.books);

  const annual = annualGoal ? annualProgress(books, annualGoal.year) : 0;
  const ratio = annualGoal ? Math.min(1, annual / Math.max(1, annualGoal.target)) : 0;
  const reached = Boolean(annualGoal && annual >= annualGoal.target);

  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const fillColor = reached ? (night ? '#E5B96F' : '#B67725') : accent;
  const trackColor = night ? 'rgba(246, 239, 229, 0.16)' : 'rgba(83, 97, 73, 0.18)';
  const centerColor = reached ? fillColor : (night ? darkTheme.textMuted : colors.muted);

  const strokeWidth = 2.7;
  const center = size / 2;
  const radius = center - strokeWidth / 2 - 1;

  const progressPath = useMemo(() => {
    if (ratio <= 0 || ratio >= 1) return null;
    const sweep = Math.min(352, Math.max(14, ratio * 360));
    return buildArcPath(center, center, radius, -90, sweep);
  }, [center, radius, ratio]);

  const description = annualGoal
    ? `${annual}/${annualGoal.target} ${annualGoal.target === 1 ? 'livro' : 'livros'} em ${annualGoal.year}`
    : null;

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={description ? `Meta anual: ${description}` : 'Configurar meta anual'}
      onPress={() => {
        if (Platform.OS === 'ios') void Haptics.selectionAsync();
        router.push('/reading-goals');
      }}
      hitSlop={4}
      style={({ pressed }) => [
        styles.ringButton,
        { width: size, height: size },
        pressed && controls.buttonPressed,
      ]}
    >
      <Canvas pointerEvents="none" style={{ width: size, height: size }}>
        <Circle
          cx={center}
          cy={center}
          r={radius}
          style="stroke"
          strokeWidth={strokeWidth}
          color={trackColor}
        />
        {reached ? (
          <Circle
            cx={center}
            cy={center}
            r={radius}
            style="stroke"
            strokeWidth={strokeWidth}
            color={fillColor}
          />
        ) : progressPath ? (
          <Path
            path={progressPath}
            style="stroke"
            strokeWidth={strokeWidth}
            strokeCap="round"
            color={fillColor}
          />
        ) : null}
      </Canvas>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.ringCenterIcon]}>
        <Ionicons
          name={reached ? 'trophy' : 'flag'}
          size={12}
          color={centerColor}
          accessible={false}
        />
      </View>
    </Pressable>
  );
}

const WEEK_LABELS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'] as const;

export function ReadingGoalSummary({ night, compact = false }: { night: boolean; compact?: boolean }) {
  const { colors, darkTheme } = useAppTheme();
  const openPlus = useOpenPlus('routine');
  const habitGoalsEnabled = useCollectionPurchases(state => hasPlusAccess(state.plus));
  const profile = useLibraryStore(state => state.profile);
  const books = useLibraryStore(state => state.books);
  const sessions = useLibraryStore(state => state.readingSessions);
  const [today, setToday] = useState(() => localDateKey(new Date()));
  const [historyOpen, setHistoryOpen] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      const now = new Date();
      setToday(localDateKey(now));
      timer = setTimeout(refresh, +new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - +now);
    };
    refresh();
    const listener = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => { clearTimeout(timer); listener.remove(); };
  }, []);

  const ink = night ? darkTheme.text : colors.ink;
  const muted = night ? darkTheme.textMuted : colors.muted;
  const accent = night ? darkTheme.selectionText : colors.sageDark;
  const tint = night ? darkTheme.selection : colors.sageSoft;
  const surface = night ? darkTheme.surface : colors.paper;
  const softSurface = night ? darkTheme.surfaceElevated : colors.softFill;
  const border = night ? darkTheme.border : colors.lineSubtle;
  const divider = night ? darkTheme.borderSubtle : colors.line;

  const { annualGoal, habitGoal } = profile;
  const annual = annualGoal ? annualProgress(books, annualGoal.year) : 0;
  const habit = habitGoal && habitGoalsEnabled
    ? routineProgress(habitGoal, profile.habitHistory ?? [], sessions, today) : undefined;
  const completedBooks = useMemo(
    () => (annualGoal ? annualCompletedBooks(books, annualGoal.year) : []),
    [annualGoal, books],
  );
  const annualRatio = annualGoal ? Math.min(1, annual / Math.max(1, annualGoal.target)) : 0;
  const annualRingSize = 92;
  const annualRingStroke = 7;
  const annualRingCenter = annualRingSize / 2;
  const annualRingRadius = annualRingCenter - annualRingStroke / 2 - 2;
  const annualArcPath = useMemo(() => {
    if (annualRatio <= 0 || annualRatio >= 1) return null;
    const sweep = Math.min(352, Math.max(12, annualRatio * 360));
    return buildArcPath(annualRingCenter, annualRingCenter, annualRingRadius, -90, sweep);
  }, [annualRatio, annualRingCenter, annualRingRadius]);
  const open = (mode: 'annual' | 'habit', cycle?: 'new') =>
    router.push({ pathname: '/reading-goal', params: { mode, ...(cycle ? { cycle } : {}) } });

  const progress = (value: number, target: number, label: string, trackColor = tint) => (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: target, now: Math.min(value, target) }}
      style={[styles.track, { backgroundColor: trackColor }]}>
      <View style={[styles.fill, { backgroundColor: accent, width: `${Math.min(1, value / target) * 100}%` }]} />
    </View>
  );

  if (compact) {
    const annualLabel = annualGoal && `${annual}/${annualGoal.target} ${annualGoal.target === 1 ? 'livro' : 'livros'}`;
    const habitLabel = habit && habitGoal && `${habit.week}/${habitGoal.days} dias`;
    const description = [
      annualLabel && `${annualLabel} em ${annualGoal?.year}`,
      habitLabel && `${habitLabel} nesta semana`,
    ].filter(Boolean).join(', ');
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={description ? `Minhas metas, ${description}` : 'Configurar metas'}
        onPress={() => router.push('/reading-goals')}
        style={({ pressed }) => [styles.compact, pressed && controls.buttonPressed]}>
        <Ionicons name={annualGoal && annual >= annualGoal.target ? 'trophy-outline' : 'flag-outline'} color={accent} size={16} />
        <View style={styles.compactMetrics}>
          {annualGoal && <View style={styles.compactMetric}>
            <Text style={[styles.compactLabel, { color: ink }]}>{annualLabel} em {annualGoal.year}</Text>
            {progress(annual, annualGoal.target, 'Meta anual')}
          </View>}
          {habit && habitGoal && <View style={styles.compactMetric}>
            <Text style={[styles.compactLabel, { color: ink }]}>{habitLabel} na semana</Text>
            {progress(habit.week, habitGoal.days, 'Meta semanal')}
          </View>}
          {!description && <Text style={[styles.compactLabel, { color: ink }]}>Configurar metas</Text>}
        </View>
        <Ionicons name="chevron-forward" color={accent} size={15} />
      </Pressable>
    );
  }

  const currentYear = Number(today.slice(0, 4));
  const currentMonth = Number(today.slice(5, 7)) || 1;
  const annualEnded = annualGoal && annualGoal.year < currentYear;
  const annualPercent = Math.round(annualRatio * 100);
  const annualReached = Boolean(annualGoal && annual >= annualGoal.target);
  const annualRemaining = annualGoal ? Math.max(0, annualGoal.target - annual) : 0;
  const remainingMonths = annualGoal && annualGoal.year === currentYear ? Math.max(1, 13 - currentMonth) : 12;
  const suggestedMonthlyPace = annualRemaining > 0 ? Math.max(1, Math.ceil(annualRemaining / remainingMonths)) : 0;
  const annualTrackColor = night ? 'rgba(246, 239, 229, 0.14)' : 'rgba(83, 97, 73, 0.14)';
  const annualFillColor = annualReached ? (night ? '#E5B96F' : '#B67725') : accent;

  const habitDays = !habitGoalsEnabled ? [] : habit?.reached ?? [...new Set((profile.habitHistory ?? []).flatMap(cycle =>
    habitProgress(cycle, sessions.filter(session => session.readingDate < cycle.endedOn), today).reached,
  ))].sort();

  const heading = (
    title: string,
    icon: keyof typeof Ionicons.glyphMap,
    subtitle?: string,
    onEdit?: () => void,
    editLabel?: string,
    badge?: string,
  ) => (
    <View style={styles.heading}>
      <View style={[styles.iconBadge, { backgroundColor: tint }]}>
        <Ionicons name={icon} size={19} color={accent} accessible={false} />
      </View>
      <View style={styles.headingCopy}>
        <Text accessibilityRole="header" style={[styles.title, { color: ink }]}>{title}</Text>
        {subtitle ? <Text style={[styles.subtitle, { color: muted }]}>{subtitle}</Text> : null}
      </View>
      {onEdit ? (
        <Pressable accessibilityRole="button" accessibilityLabel={editLabel}
          style={({ pressed }) => [
            styles.editButton,
            { backgroundColor: softSurface },
            tactileReliefStyle(night, { borderColor: border, compact: true }),
            pressed && controls.buttonPressed,
          ]}
          onPress={onEdit}>
          <Ionicons name="pencil-outline" size={17} color={accent} />
        </Pressable>
      ) : badge ? (
        <View style={[styles.badge, { backgroundColor: tint }]}>
          <Ionicons name="star" size={11} color={accent} accessible={false} />
          <Text style={[styles.badgeText, { color: accent }]}>{badge}</Text>
        </View>
      ) : null}
    </View>
  );

  const annualSubtitle = annualGoal
    ? annualReached
      ? `Meta de ${annualGoal.year} alcançada`
      : annualEnded
        ? `Ciclo de ${annualGoal.year} encerrado`
        : `${annualPercent}% concluído em ${annualGoal.year}`
    : undefined;

  const habitUnitLabel = habitGoal ? goalUnits[habitGoal.unit][habitGoal.target === 1 ? 0 : 1] : '';
  const habitSubtitle = habitGoal && habit
    ? `${habitGoal.target} ${habitUnitLabel} por dia · ${habitGoal.days} dias/sem`
    : undefined;
  const habitWeekRemaining = habitGoal && habit ? Math.max(0, habitGoal.days - habit.week) : 0;
  const habitDailyRemaining = habitGoal && habit ? Math.max(0, habitGoal.target - habit.value) : 0;
  const shownCovers = completedBooks.slice(0, 6);
  const overflowCovers = Math.max(0, completedBooks.length - shownCovers.length);

  return (
    <>
      <TactileCard isNight={night} backgroundColor={surface} borderColor={border} style={styles.card}>
        {heading(
          'Meta anual',
          'calendar-outline',
          annualSubtitle,
          annualGoal && !annualEnded ? () => open('annual') : undefined,
          'Editar meta anual',
        )}
        {annualGoal ? (
          <>
            <View style={styles.annualHeroRow}>
              <View style={styles.annualRingWrap}>
                <Canvas pointerEvents="none" style={{ width: annualRingSize, height: annualRingSize }}>
                  <Circle
                    cx={annualRingCenter}
                    cy={annualRingCenter}
                    r={annualRingRadius}
                    style="stroke"
                    strokeWidth={annualRingStroke}
                    color={annualTrackColor}
                  />
                  {annualReached ? (
                    <Circle
                      cx={annualRingCenter}
                      cy={annualRingCenter}
                      r={annualRingRadius}
                      style="stroke"
                      strokeWidth={annualRingStroke}
                      color={annualFillColor}
                    />
                  ) : annualArcPath ? (
                    <Path
                      path={annualArcPath}
                      style="stroke"
                      strokeWidth={annualRingStroke}
                      strokeCap="round"
                      color={annualFillColor}
                    />
                  ) : null}
                </Canvas>
                <View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.ringCenterIcon]}>
                  {annualReached ? (
                    <Ionicons name="trophy" size={24} color={annualFillColor} accessible={false} />
                  ) : (
                    <Text style={[styles.ringPercent, { color: ink }]}>{annualPercent}%</Text>
                  )}
                </View>
              </View>

              <View style={styles.annualHeroCopy}>
                <Text selectable style={[styles.annualValue, { color: ink }]}>
                  {annual}<Text style={[styles.annualTarget, { color: muted }]}> / {annualGoal.target}</Text>
                </Text>
                <Text style={[styles.heroCaption, { color: muted }]}>
                  {annual === 1 ? 'livro concluído' : 'livros concluídos'} em {annualGoal.year}
                </Text>
              </View>
            </View>

            <View style={[styles.metricsRow, { borderColor: divider }]}>
              <View style={styles.metricCell}>
                <Text style={[styles.metricLabel, { color: muted }]}>Restante</Text>
                <Text style={[styles.metricValue, { color: annualReached ? annualFillColor : ink }]}>
                  {annualReached
                    ? 'Meta batida'
                    : annualRemaining === 1 ? '1 livro' : `${annualRemaining} livros`}
                </Text>
              </View>
              <View style={[styles.metricDivider, { backgroundColor: divider }]} />
              <View style={styles.metricCell}>
                <Text style={[styles.metricLabel, { color: muted }]}>Ritmo sugerido</Text>
                <Text style={[styles.metricValue, { color: ink }]}>
                  {annualReached
                    ? 'Concluída'
                    : annualEnded
                      ? 'Encerrada'
                      : `${suggestedMonthlyPace} ${suggestedMonthlyPace === 1 ? 'livro' : 'livros'}/mês`}
                </Text>
              </View>
            </View>

            {shownCovers.length > 0 && (
              <View style={[styles.coversSection, { borderTopColor: divider }]}>
                <Text style={[styles.coversCaption, { color: muted }]}>
                  Lidos em {annualGoal.year}
                </Text>
                <View style={styles.coversRow}>
                  {shownCovers.map(book => (
                    <Pressable
                      key={book.id}
                      accessibilityRole="button"
                      accessibilityLabel={`Abrir ${book.title}`}
                      onPress={() => router.push({ pathname: '/book-progress', params: { bookId: book.id } })}
                      style={({ pressed }) => [styles.coverThumb, { borderColor: border }, pressed && controls.buttonPressed]}
                    >
                      <BookCover
                        instant
                        bookId={book.id}
                        color={book.coverColor}
                        coverUrl={book.coverUrl}
                        isbn={book.isbn}
                        artwork={book.artwork}
                        style={styles.coverThumbImage}
                      />
                    </Pressable>
                  ))}
                  {overflowCovers > 0 && (
                    <View style={[styles.coverOverflow, { backgroundColor: softSurface, borderColor: border }]}>
                      <Text style={[styles.coverOverflowText, { color: ink }]}>+{overflowCovers}</Text>
                    </View>
                  )}
                </View>
              </View>
            )}

            {annualEnded && (
              <PrimaryButton label="Configurar novo ano" onPress={() => open('annual', 'new')} isNight={night} tone="secondary" />
            )}
          </>
        ) : (
          <>
            <Text style={[styles.description, { color: muted }]}>
              Escolha quantos livros quer concluir no ano. Cada livro concluído atualiza seu progresso automaticamente.
            </Text>
            <PrimaryButton label="Definir meta anual" onPress={() => open('annual')} isNight={night} tone="secondary" />
          </>
        )}
      </TactileCard>

      <TactileCard isNight={night} backgroundColor={surface} borderColor={border} style={styles.card}>
        {heading(
          'Rotina de leitura',
          'time-outline',
          habitSubtitle,
          habitGoal && habitGoalsEnabled ? () => open('habit') : undefined,
          'Editar rotina de leitura',
          !habitGoalsEnabled ? 'Nookly+' : undefined,
        )}
        {habitGoal && habit ? (
          <>
            <View style={styles.weekHeroRow}>
              <View style={styles.heroCopy}>
                <Text selectable style={[styles.annualValue, { color: ink }]}>
                  {habit.week}<Text style={[styles.annualTarget, { color: muted }]}> / {habitGoal.days}</Text>
                </Text>
                <Text style={[styles.heroCaption, { color: muted }]}>dias na semana</Text>
              </View>
              <View style={[styles.statusPill, { backgroundColor: habit.week >= habitGoal.days ? tint : softSurface }]}>
                <Text style={[styles.statusPillText, { color: habit.week >= habitGoal.days ? accent : muted }]}>
                  {habit.week >= habitGoal.days
                    ? 'Semana completa'
                    : habitWeekRemaining === 1
                      ? 'Falta 1 dia'
                      : `Faltam ${habitWeekRemaining} dias`}
                </Text>
              </View>
            </View>

            <View style={styles.week}>
              {WEEK_LABELS.map((label, index) => {
                const day = new Date(habit.monday);
                day.setDate(day.getDate() + index);
                const key = localDateKey(day);
                const reached = habitDays.includes(key);
                const isToday = key === today;
                return (
                  <View
                    key={label}
                    accessible
                    accessibilityLabel={`${label}, ${reached ? 'meta atingida' : 'meta ainda não atingida'}`}
                    style={[
                      styles.dayPill,
                      {
                        backgroundColor: reached ? tint : softSurface,
                      },
                      tactileReliefStyle(night, {
                        borderColor: isToday ? accent : border,
                        compact: true,
                      }),
                    ]}
                  >
                    <Text style={[styles.dayLabel, { color: reached ? accent : isToday ? ink : muted }, isToday && styles.dayLabelToday]}>
                      {label}
                    </Text>
                    <View style={[
                      styles.dayIndicator,
                      {
                        backgroundColor: reached ? accent : 'transparent',
                        borderColor: reached ? accent : isToday ? accent : divider,
                      },
                    ]}>
                      {reached ? (
                        <Ionicons name="checkmark" color={night ? darkTheme.bg : colors.paper} size={13} accessible={false} />
                      ) : (
                        <View style={[styles.dayDot, { backgroundColor: isToday ? accent : muted }]} />
                      )}
                    </View>
                  </View>
                );
              })}
            </View>

            <View style={[styles.dailySection, { borderTopColor: divider }]}>
              <View style={styles.dailyHeader}>
                <Text accessibilityRole="header" style={[styles.label, { color: ink }]}>Meta de hoje</Text>
                <Text style={[styles.dailyCount, { color: ink }]}>
                  {habit.value} de {habitGoal.target} {habitUnitLabel}
                </Text>
              </View>
              {progress(habit.value, habitGoal.target, 'Meta de hoje', softSurface)}
              <Text style={[styles.dailyStatus, { color: habit.value >= habitGoal.target ? accent : muted }]}>
                {habit.value >= habitGoal.target
                  ? 'Meta diária alcançada'
                  : `${habitDailyRemaining === 1 ? 'Falta' : 'Faltam'} ${habitDailyRemaining} ${goalUnits[habitGoal.unit][habitDailyRemaining === 1 ? 0 : 1]} hoje`}
              </Text>
            </View>
          </>
        ) : (
          <>
            <Text style={[styles.description, { color: muted }]}>
              Defina quanto quer ler por dia, em minutos ou páginas, e escolha sua frequência semanal.
            </Text>
            <View style={styles.week}>
              {WEEK_LABELS.map((label, index) => {
                const active = index === 0 || index === 2 || index === 4;
                return (
                  <View
                    key={label}
                    accessible={false}
                    style={[
                      styles.dayPill,
                      { backgroundColor: active ? tint : softSurface },
                      tactileReliefStyle(night, { borderColor: border, compact: true }),
                    ]}
                  >
                    <Text style={[styles.dayLabel, { color: active ? accent : muted }]}>{label}</Text>
                    <View style={[
                      styles.dayIndicator,
                      {
                        backgroundColor: active ? accent : 'transparent',
                        borderColor: active ? accent : divider,
                      },
                    ]}>
                      {active ? (
                        <Ionicons name="checkmark" size={13} color={night ? darkTheme.bg : colors.paper} />
                      ) : (
                        <View style={[styles.dayDot, { backgroundColor: muted }]} />
                      )}
                    </View>
                  </View>
                );
              })}
            </View>
            {habitGoalsEnabled ? (
              <PrimaryButton label="Criar rotina de leitura" onPress={() => open('habit')} isNight={night} />
            ) : (
              <PrimaryButton label="Conhecer Nookly+" onPress={openPlus} isNight={night} tone="secondary" />
            )}
          </>
        )}
      </TactileCard>

      {((profile.annualHistory?.length ?? 0) > 0 || habitDays.length > 0) && (
        <TactileCard isNight={night} compact backgroundColor={surface} borderColor={border} style={styles.card}>
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ expanded: historyOpen }}
            onPress={() => setHistoryOpen(value => !value)}
            style={({ pressed }) => [styles.heading, styles.historyToggle, pressed && controls.buttonPressed]}
          >
            <View style={[styles.iconBadge, { backgroundColor: tint }]}>
              <Ionicons name="archive-outline" size={18} color={accent} accessible={false} />
            </View>
            <Text style={[styles.title, styles.copy, { color: ink }]}>Histórico das metas</Text>
            <Ionicons name={historyOpen ? 'chevron-up' : 'chevron-down'} size={18} color={accent} />
          </Pressable>
          {historyOpen && (
            <View style={[styles.historyList, { borderTopColor: divider }]}>
              {profile.annualHistory?.map(goal => (
                <View key={goal.year} style={styles.historyRow}>
                  <Ionicons name="calendar-outline" size={15} color={accent} accessible={false} />
                  <Text style={[styles.historyText, { color: ink }]}>
                    {goal.year} · {annualProgress(books, goal.year)} de {goal.target} livros
                  </Text>
                </View>
              ))}
              {[...habitDays].reverse().map(day => (
                <View key={day} style={styles.historyRow}>
                  <Ionicons name="checkmark-circle-outline" size={15} color={accent} accessible={false} />
                  <Text style={[styles.historyText, { color: muted }]}>
                    {displayReadingDate(day)} · Meta diária alcançada
                  </Text>
                </View>
              ))}
            </View>
          )}
        </TactileCard>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 16,
    padding: 20,
  },
  ringButton: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radii.full,
  },
  ringCenterIcon: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringPercent: {
    fontFamily: typography.editorial,
    fontSize: 21,
    lineHeight: 24,
    fontVariant: ['tabular-nums'],
  },
  compact: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 5 },
  compactMetrics: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  compactMetric: { flexGrow: 1, flexBasis: 88, gap: 4 },
  compactLabel: { fontSize: 12, fontWeight: '500', fontVariant: ['tabular-nums'] },
  copy: { flex: 1 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  headingCopy: { flex: 1, gap: 2 },
  iconBadge: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderCurve: 'continuous',
    alignItems: 'center',
    justifyContent: 'center',
  },
  editButton: {
    ...controls.iconButton,
    width: 40,
    height: 40,
    borderRadius: 13,
    borderCurve: 'continuous',
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  badgeText: { fontSize: 12, fontWeight: '600' },
  title: { fontFamily: typography.editorial, fontSize: 22, lineHeight: 28 },
  subtitle: { fontFamily: typography.ui, fontSize: 13, lineHeight: 18 },
  description: { fontSize: 14, lineHeight: 21 },
  annualHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 18,
    paddingVertical: 4,
  },
  annualRingWrap: {
    width: 92,
    height: 92,
    alignItems: 'center',
    justifyContent: 'center',
  },
  annualHeroCopy: {
    flex: 1,
    gap: 2,
  },
  annualValue: {
    fontFamily: typography.editorial,
    fontSize: 42,
    lineHeight: 46,
    letterSpacing: -0.9,
    fontVariant: ['tabular-nums'],
  },
  annualTarget: {
    fontFamily: typography.ui,
    fontSize: 19,
    fontWeight: '500',
    letterSpacing: 0,
  },
  heroCaption: {
    fontFamily: typography.ui,
    fontSize: 13,
    lineHeight: 18,
  },
  metricsRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
  },
  metricCell: {
    flex: 1,
    gap: 3,
  },
  metricDivider: {
    width: StyleSheet.hairlineWidth,
    marginHorizontal: 14,
  },
  metricLabel: {
    fontFamily: typography.ui,
    fontSize: 12,
    lineHeight: 16,
  },
  metricValue: {
    fontFamily: typography.ui,
    fontSize: 15,
    fontWeight: '600',
    lineHeight: 20,
    fontVariant: ['tabular-nums'],
  },
  coversSection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    gap: 10,
  },
  coversCaption: {
    fontFamily: typography.ui,
    fontSize: 12,
    lineHeight: 16,
  },
  coversRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  coverThumb: {
    width: 38,
    height: 54,
    borderRadius: 6,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  coverThumbImage: {
    width: '100%',
    height: '100%',
  },
  coverOverflow: {
    width: 38,
    height: 54,
    borderRadius: 6,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  coverOverflowText: {
    fontSize: 12,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  heroCopy: { flex: 1, gap: 2 },
  weekHeroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  statusPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  statusPillText: { fontSize: 12, fontWeight: '600' },
  week: { flexDirection: 'row', justifyContent: 'space-between', gap: 6 },
  dayPill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 4,
    borderRadius: 14,
    borderCurve: 'continuous',
  },
  dayLabel: { fontSize: 11, fontWeight: '600' },
  dayLabelToday: { fontWeight: '700' },
  dayIndicator: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDot: { width: 4, height: 4, borderRadius: 2, opacity: 0.45 },
  dailySection: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 14,
    gap: 8,
  },
  dailyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  label: { fontSize: 14, fontWeight: '600' },
  dailyCount: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  dailyStatus: { fontSize: 12, fontWeight: '500' },
  track: { height: 7, borderRadius: radii.full, overflow: 'hidden' },
  fill: { height: '100%', borderRadius: radii.full },
  historyToggle: { minHeight: 44 },
  historyList: {
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 12,
    gap: 8,
  },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  historyText: { flex: 1, fontSize: 13, lineHeight: 19, fontVariant: ['tabular-nums'] },
});
