import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { useAppTheme } from '@/src/app-theme';
import { planWeek, type ReadingPlan } from '@/src/utils/reading-plan';

const asDate = (key: string) => new Date(key + 'T12:00:00');
const row = { flexDirection: 'row', alignItems: 'center', gap: 6 } as const;

export function ReadingTimeline({ plan, today, remaining, currentPage, compact = false }: {
  plan: ReadingPlan;
  today: string;
  remaining: number;
  currentPage?: number;
  compact?: boolean;
}) {
  const { colors, darkTheme, isNight } = useAppTheme();
  const ink = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const tint = isNight ? darkTheme.selection : colors.sageSoft;
  const line = isNight ? darkTheme.border : colors.line;
  const arrow = { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' } as const;
  const [focusedDate, setFocusedDate] = useState('');
  const [weekIndex, setWeekIndex] = useState(0);
  const lastWeek = Math.floor((Date.parse(plan.deadline) - Date.parse(today)) / 604800000);
  const visibleWeek = Math.max(0, Math.min(weekIndex, lastWeek));
  const timeline = planWeek(plan, today, remaining, visibleWeek, currentPage);
  if (!timeline.length) return null;
  const focused = timeline.find(day => day.date === focusedDate);
  const move = (index: number) => {
    setFocusedDate('');
    setWeekIndex(index);
  };
  return (
    <View style={{ gap: compact ? 0 : 6 }}>
      <View style={row}>
        <Pressable accessibilityRole="button" accessibilityLabel="Semana anterior" disabled={!visibleWeek}
          style={arrow} onPress={() => move(visibleWeek - 1)}>
          <Ionicons name="chevron-back" size={20} color={visibleWeek ? accent : line} />
        </Pressable>
        <Text accessibilityLiveRegion="polite" style={{ color: ink, fontSize: compact ? 13 : 15, fontWeight: '600', textAlign: 'center', flex: 1 }}>
          {focused ? asDate(focused.date).toLocaleDateString('pt-BR', { day: 'numeric', month: 'short' }) : 'Semana ' + (visibleWeek + 1)} · até a pág. {focused?.page ?? timeline[6].page}
        </Text>
        <Pressable accessibilityRole="button" accessibilityLabel="Próxima semana" disabled={visibleWeek >= lastWeek}
          style={arrow} onPress={() => move(visibleWeek + 1)}>
          <Ionicons name="chevron-forward" size={20} color={visibleWeek < lastWeek ? accent : line} />
        </Pressable>
      </View>
      <View style={[row, { gap: 3 }]}>
        {timeline.map(day => (
          <Pressable key={day.date} accessibilityRole="button" accessibilityState={{ selected: day === focused }}
            disabled={day.date > plan.deadline} onPress={() => setFocusedDate(day === focused ? '' : day.date)}
            accessibilityLabel={asDate(day.date).toLocaleDateString('pt-BR') + ', página ' + day.page}
            style={{ opacity: day.date > plan.deadline ? 0.35 : 1, flex: 1, alignItems: 'center', gap: compact ? 3 : 5, minHeight: 44, justifyContent: 'center', paddingVertical: compact ? 0 : 7, borderRadius: 10, backgroundColor: day === focused ? tint : undefined }}>
            <Text style={{ color: muted, fontSize: 12 }} adjustsFontSizeToFit numberOfLines={1}>{day.date === today && compact ? 'Hoje' : day.date.slice(8) + '/' + day.date.slice(5, 7)}</Text>
            <View style={{ height: compact ? 3 : 5, borderRadius: 4, width: '100%', backgroundColor: day.pages ? accent : line }} />
            <Text style={{ fontSize: compact ? 12 : 13, color: day.pages ? ink : muted }} numberOfLines={1} adjustsFontSizeToFit>{day.pages ? '+' + day.pages : '·'}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}
