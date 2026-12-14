import { useAppTheme } from '@/src/app-theme';
import { PrimaryButton } from '@/src/components/primary-button';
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
import { annualProgress, goalUnits, habitProgress, routineProgress } from '@/src/utils/reading-goal';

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

  const annualEnded = annualGoal && annualGoal.year < Number(today.slice(0, 4));
  const habitDays = !habitGoalsEnabled ? [] : habit?.reached ?? [...new Set((profile.habitHistory ?? []).flatMap(cycle =>
    habitProgress(cycle, sessions.filter(session => session.readingDate < cycle.endedOn), today).reached,
  ))].sort();
  const panel = [styles.card, { backgroundColor: surface, borderColor: border }];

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
          style={({ pressed }) => [styles.editButton, { backgroundColor: softSurface }, pressed && controls.buttonPressed]}
          onPress={onEdit}>
          <Ionicons name="pencil-outline" size={18} color={accent} />
        </Pressable>
      ) : badge ? (
        <View style={[styles.badge, { backgroundColor: tint }]}>
          <Ionicons name="sparkles" size={11} color={accent} accessible={false} />
          <Text style={[styles.badgeText, { color: accent }]}>{badge}</Text>
        </View>
      ) : null}
    </View>
  );

  const annualRemaining = annualGoal ? Math.max(0, annualGoal.target - annual) : 0;
  const annualSubtitle = annualGoal
    ? annual >= annualGoal.target
      ? 'Meta anual alcançada'
      : annualRemaining === 1 ? 'Falta 1 livro para a meta' : `Faltam ${annualRemaining} livros para a meta`
    : undefined;

  const habitUnitLabel = habitGoal ? goalUnits[habitGoal.unit][habitGoal.target === 1 ? 0 : 1] : '';
  const habitSubtitle = habitGoal && habit
    ? `${habitGoal.target} ${habitUnitLabel} por dia · ${habitGoal.days} dias/sem`
    : undefined;
  const habitWeekRemaining = habitGoal && habit ? Math.max(0, habitGoal.days - habit.week) : 0;
  const habitDailyRemaining = habitGoal && habit ? Math.max(0, habitGoal.target - habit.value) : 0;

  return (
    <>
      <View style={panel}>
        {heading(
          'Meta anual',
          'calendar-outline',
          annualSubtitle,
          annualGoal && !annualEnded ? () => open('annual') : undefined,
          'Editar meta anual',
        )}
        {annualGoal ? (
          <>
            <View style={[styles.heroPanel, { backgroundColor: tint }]}>
              <View style={[styles.heroIcon, { backgroundColor: surface }]}>
                <Ionicons name="book-outline" size={20} color={accent} accessible={false} />
              </View>
              <View style={styles.heroCopy}>
                <Text style={[styles.heroLabel, { color: muted }]}>
                  {annual === 1 ? 'Livro concluído' : 'Livros concluídos'} em {annualGoal.year}
                </Text>
                <Text selectable style={[styles.value, { color: ink }]}>
                  {annual}<Text style={[styles.target, { color: muted }]}> / {annualGoal.target}</Text>
                </Text>
              </View>
            </View>
            {progress(annual, annualGoal.target, 'Meta anual', softSurface)}
            {annualEnded && (
              <PrimaryButton label="Configurar novo ano" onPress={() => open('annual', 'new')} isNight={night} tone="secondary" />
            )}
          </>
        ) : (
          <>
            <Text style={[styles.description, { color: muted }]}>
              Escolha quantos livros quer concluir no ano. Cada livro concluído atualiza seu progresso.
            </Text>
            <PrimaryButton label="Definir meta anual" onPress={() => open('annual')} isNight={night} tone="secondary" />
          </>
        )}
      </View>

      <View style={panel}>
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
            <View style={[styles.heroPanel, { backgroundColor: tint }]}>
              <View style={[styles.heroCopy, styles.weekHeroRow]}>
                <View style={styles.heroCopy}>
                  <Text style={[styles.heroLabel, { color: muted }]}>Dias nesta semana</Text>
                  <Text selectable style={[styles.value, { color: ink }]}>
                    {habit.week}<Text style={[styles.target, { color: muted }]}> / {habitGoal.days}</Text>
                  </Text>
                </View>
                <View style={[styles.statusPill, { backgroundColor: surface }]}>
                  <Text style={[styles.statusPillText, { color: accent }]}>
                    {habit.week >= habitGoal.days
                      ? 'Meta semanal alcançada'
                      : habitWeekRemaining === 1
                        ? 'Falta 1 dia para a meta semanal'
                        : `Faltam ${habitWeekRemaining} dias para a meta semanal`}
                  </Text>
                </View>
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
                    style={styles.dayCol}
                  >
                    <Text style={[styles.dayLabel, { color: isToday ? ink : muted }, isToday && styles.dayLabelToday]}>
                      {label}
                    </Text>
                    <View style={[
                      styles.dayCircle,
                      {
                        backgroundColor: reached ? tint : softSurface,
                        borderColor: isToday ? accent : 'transparent',
                      },
                    ]}>
                      {reached ? (
                        <Ionicons name="checkmark" color={accent} size={15} accessible={false} />
                      ) : (
                        <View style={[styles.dayDot, { backgroundColor: isToday ? accent : muted }]} />
                      )}
                    </View>
                  </View>
                );
              })}
            </View>

            <View style={[styles.dailyCard, { backgroundColor: softSurface }]}>
              <View style={styles.dailyHeader}>
                <Text accessibilityRole="header" style={[styles.label, { color: ink }]}>Meta de hoje</Text>
                <Text style={[styles.dailyCount, { color: ink }]}>
                  {habit.value} de {habitGoal.target} {habitUnitLabel}
                </Text>
              </View>
              {progress(habit.value, habitGoal.target, 'Meta de hoje', tint)}
              <Text style={[styles.dailyStatus, { color: habit.value >= habitGoal.target ? accent : muted }]}>
                {habit.value >= habitGoal.target
                  ? 'Meta diária alcançada'
                  : `${habitDailyRemaining === 1 ? 'Falta' : 'Faltam'} ${habitDailyRemaining} ${goalUnits[habitGoal.unit][habitDailyRemaining === 1 ? 0 : 1]}`}
              </Text>
            </View>
          </>
        ) : (
          <>
            <Text style={[styles.description, { color: muted }]}>
              Defina quanto quer ler por dia, em minutos ou páginas, e escolha sua frequência semanal.
            </Text>
            <View style={[styles.previewStrip, { backgroundColor: softSurface }]}>
              {WEEK_LABELS.map((label, index) => {
                const active = index === 0 || index === 2 || index === 4;
                return (
                  <View key={label} accessible={false} style={styles.dayCol}>
                    <Text style={[styles.dayLabel, { color: active ? accent : muted }]}>{label}</Text>
                    <View style={[styles.previewCircle, { backgroundColor: active ? tint : surface }]}>
                      {active ? (
                        <Ionicons name="checkmark" size={13} color={accent} />
                      ) : (
                        <View style={[styles.dayDot, { backgroundColor: divider }]} />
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
      </View>

      {((profile.annualHistory?.length ?? 0) > 0 || habitDays.length > 0) && (
        <View style={panel}>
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
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  card: {
    gap: 14,
    padding: 20,
    borderRadius: 26,
    borderCurve: 'continuous',
    borderWidth: 1,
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
    borderRadius: 20,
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
  heroPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
  },
  heroIcon: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCopy: { flex: 1, gap: 2 },
  weekHeroRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10 },
  heroLabel: { fontFamily: typography.ui, fontSize: 13, fontWeight: '600' },
  value: {
    fontFamily: typography.editorial,
    fontSize: 34,
    lineHeight: 42,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  target: { fontFamily: typography.ui, fontSize: 17, fontWeight: '500', letterSpacing: 0 },
  statusPill: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: radii.full,
  },
  statusPillText: { fontSize: 12, fontWeight: '600' },
  week: { flexDirection: 'row', justifyContent: 'space-between', gap: 6, paddingVertical: 2 },
  dayCol: { flex: 1, alignItems: 'center', gap: 6 },
  dayLabel: { fontSize: 11, fontWeight: '500' },
  dayLabelToday: { fontWeight: '700' },
  dayCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayDot: { width: 4, height: 4, borderRadius: 2, opacity: 0.45 },
  previewStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
  },
  previewCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dailyCard: {
    padding: 14,
    borderRadius: radii.medium,
    borderCurve: 'continuous',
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
  track: { height: 6, borderRadius: radii.full, overflow: 'hidden' },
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
