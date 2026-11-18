import { PrimaryButton } from '@/src/components/primary-button';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native';
import { useLibraryStore } from '@/src/store/library-store';
import { colors, controls, darkTheme, radii, typography } from '@/src/theme';
import { displayReadingDate, localDateKey } from '@/src/utils/reading-days';
import { annualProgress, goalUnits, habitProgress, habitGoalsEnabled, routineProgress } from '@/src/utils/reading-goal';

export function ReadingGoalSummary({ night, compact = false }: { night: boolean; compact?: boolean }) {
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
  const { annualGoal, habitGoal } = profile;
  const annual = annualGoal ? annualProgress(books, annualGoal.year) : 0;
  const habit = habitGoal && (habitGoalsEnabled || !compact)
    ? routineProgress(habitGoal, profile.habitHistory ?? [], sessions, today) : undefined;
  const open = (mode: 'annual' | 'habit', cycle?: 'new') =>
    router.push({ pathname: '/reading-goal', params: { mode, ...(cycle ? { cycle } : {}) } });
  const progress = (value: number, target: number, label: string) => (
    <View accessible accessibilityRole="progressbar" accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: target, now: Math.min(value, target) }}
      style={[styles.track, { backgroundColor: tint }]}>
      <View style={{ height: 6, backgroundColor: accent, width: `${Math.min(1, value / target) * 100}%` }} />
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
        <Ionicons name="flag-outline" color={accent} size={18} />
        <View style={styles.compactMetrics}>
          {annualGoal && <View style={styles.compactMetric}>
            <Text style={[styles.compactLabel, { color: ink }]}>{annualLabel}</Text>
            {progress(annual, annualGoal.target, 'Meta anual')}
          </View>}
          {habit && habitGoal && <View style={styles.compactMetric}>
            <Text style={[styles.compactLabel, { color: ink }]}>{habitLabel}</Text>
            {progress(habit.week, habitGoal.days, 'Meta semanal')}
          </View>}
          {!description && <Text style={[styles.compactLabel, { color: ink }]}>Configurar metas</Text>}
        </View>
        <Ionicons name="chevron-forward" color={accent} size={15} />
      </Pressable>
    );
  }
  const annualEnded = annualGoal && annualGoal.year < Number(today.slice(0, 4));
  const habitDays = habit?.reached ?? [...new Set((profile.habitHistory ?? []).flatMap(cycle =>
    habitProgress(cycle, sessions.filter(session => session.readingDate < cycle.endedOn), today).reached,
  ))].sort();
  const border = night ? darkTheme.border : colors.lineSubtle;
  const panel = [styles.card, { backgroundColor: surface }];
  const heading = (title: string, onEdit?: () => void, editLabel?: string) => (
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={[styles.title, styles.copy, { color: ink }]}>{title}</Text>
      {onEdit && <Pressable accessibilityRole="button" accessibilityLabel={editLabel}
        style={({ pressed }) => [controls.iconButton, { backgroundColor: tint }, pressed && controls.buttonPressed]}
        onPress={onEdit}>
        <Ionicons name="create-outline" size={19} color={accent} />
      </Pressable>}
    </View>
  );
  const setup = (label: string, onPress: () => void, primary = false) => (
    <PrimaryButton label={label} onPress={onPress} isNight={night} tone={primary ? 'primary' : 'secondary'} />
  );
  return (
    <>
      <View style={panel}>
        {heading('Rotina de leitura', habitGoal && habitGoalsEnabled ? () => open('habit') : undefined, 'Editar rotina de leitura')}
        {habitGoal && habit ? <>
          <Text style={[styles.description, { color: muted }]}>
            {habitGoal.target} {goalUnits[habitGoal.unit][habitGoal.target === 1 ? 0 : 1]} por dia, {habitGoal.days} dias por semana
          </Text>
          <View style={styles.metric}>
            <Text style={[styles.value, { color: ink }]}>{habit.week}<Text style={[styles.target, { color: muted }]}> / {habitGoal.days}</Text></Text>
            <Text style={{ color: muted }}>Dias nesta semana</Text>
          </View>
          <View style={styles.week}>
            {['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'].map((label, index) => {
              const day = new Date(habit.monday);
              day.setDate(day.getDate() + index);
              const reached = habitDays.includes(localDateKey(day));
              return <View key={label} accessible accessibilityLabel={`${label}, ${reached ? 'meta atingida' : 'meta ainda não atingida'}`}
                style={[styles.day, { backgroundColor: reached ? tint : night ? darkTheme.bg : colors.softFill }]}>
                <Text style={[styles.caption, { color: reached ? accent : muted }]}>{label}</Text>
                {reached && <Ionicons name="checkmark" color={accent} size={13} />}
              </View>;
            })}
          </View>
          <Text style={{ color: accent }}>{habit.week >= habitGoal.days ? 'Meta semanal alcançada'
            : habitGoal.days - habit.week === 1 ? 'Falta 1 dia para a meta semanal' : `Faltam ${habitGoal.days - habit.week} dias para a meta semanal`}</Text>
          <View style={[styles.daily, { borderColor: border }]}>
            <Text accessibilityRole="header" style={[styles.label, { color: ink }]}>Meta de hoje</Text>
            <Text style={{ color: ink }}>{habit.value} de {habitGoal.target} {goalUnits[habitGoal.unit][habitGoal.target === 1 ? 0 : 1]}</Text>
            {progress(habit.value, habitGoal.target, 'Meta de hoje')}
            <Text style={{ color: muted }}>{habit.value >= habitGoal.target ? 'Meta diária alcançada'
              : `${habitGoal.target - habit.value === 1 ? 'Falta' : 'Faltam'} ${habitGoal.target - habit.value} ${goalUnits[habitGoal.unit][habitGoal.target - habit.value === 1 ? 0 : 1]}`}</Text>
          </View>
        </> : <>
          <Text style={[styles.description, { color: muted }]}>
            Defina quanto quer ler por dia, em minutos ou páginas. Você escolhe em quais dias ler.
          </Text>
          <View style={[styles.daily, { borderColor: border }]}>
            <Text style={[styles.label, { color: ink }]}>Exemplo · 20 minutos por dia</Text>
            {progress(2, 5, 'Exemplo de progresso semanal')}
            <Text style={[styles.caption, { color: accent }]}>2 de 5 dias com a meta atingida</Text>
            <Text style={[styles.description, { color: muted }]}>O Nookly soma suas sessões do dia e registra quando você atinge a meta.</Text>
          </View>
          {habitGoalsEnabled
            ? setup('Criar rotina de leitura', () => open('habit'), true)
            : <Text style={{ color: muted }}>Disponível com Nookly Plus</Text>}
        </>}
      </View>
      <View style={panel}>
        {heading('Meta anual', annualGoal && !annualEnded ? () => open('annual') : undefined, 'Editar meta anual')}
        {annualGoal ? <>
          <View style={styles.metric}>
            <Text style={[styles.value, { color: ink }]}>{annual}<Text style={[styles.target, { color: muted }]}> / {annualGoal.target}</Text></Text>
            <Text style={{ color: muted }}>{annual === 1 ? 'Livro concluído' : 'Livros concluídos'} em {annualGoal.year}</Text>
          </View>
          {progress(annual, annualGoal.target, 'Meta anual')}
          <Text style={[styles.caption, { color: accent }]}>{annual >= annualGoal.target ? 'Meta anual alcançada' : annualGoal.target - annual === 1 ? 'Falta 1 livro para a meta' : `Faltam ${annualGoal.target - annual} livros para a meta`}</Text>
          {annualEnded && setup('Configurar novo ano', () => open('annual', 'new'))}
        </> : <>
          <Text style={[styles.description, { color: muted }]}>Escolha quantos livros quer concluir no ano. Cada livro concluído atualiza seu progresso.</Text>
          {setup('Definir meta anual', () => open('annual'))}
        </>}
      </View>
      {((profile.annualHistory?.length ?? 0) > 0 || habitDays.length > 0) && (
        <View style={panel}>
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: historyOpen }}
            onPress={() => setHistoryOpen(value => !value)} style={({ pressed }) => [styles.heading, styles.action, pressed && controls.buttonPressed]}>
            <Text style={[styles.title, styles.copy, { color: ink }]}>Histórico das metas</Text>
            <Ionicons name={historyOpen ? 'chevron-up' : 'chevron-down'} size={18} color={accent} />
          </Pressable>
          {historyOpen && <>
            {profile.annualHistory?.map(goal => <Text key={goal.year} style={{ color: ink }}>
              {goal.year} · {annualProgress(books, goal.year)} de {goal.target} livros
            </Text>)}
            {[...habitDays].reverse().map(day => <Text key={day} style={{ color: muted }}>{displayReadingDate(day)} · Meta diária alcançada</Text>)}
          </>}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  description: { fontSize: 15, lineHeight: 21 },
  card: { gap: 10, padding: 18, borderRadius: radii.large, borderCurve: 'continuous' },
  compact: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 5 },
  compactMetrics: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  compactMetric: { flexGrow: 1, flexBasis: 88, gap: 4 },
  compactLabel: { fontSize: 13, fontWeight: '600', fontVariant: ['tabular-nums'] },
  copy: { flex: 1 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  title: { fontFamily: typography.editorial, fontSize: 22 },
  metric: { gap: 2 },
  value: { fontFamily: typography.editorial, fontSize: 36, letterSpacing: -0.6 },
  target: { fontFamily: typography.ui, fontSize: 18, letterSpacing: 0 },
  caption: { fontSize: 12, fontWeight: '600' },
  week: { flexDirection: 'row', flexWrap: 'wrap', gap: 4 },
  daily: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 12, marginTop: 3, gap: 8 },
  label: { fontSize: 15, fontWeight: '600' },
  track: { height: 6, borderRadius: 3, overflow: 'hidden' },
  action: { minHeight: 44, justifyContent: 'center' },
  day: { flexGrow: 1, flexBasis: 35, minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: radii.medium },
});
