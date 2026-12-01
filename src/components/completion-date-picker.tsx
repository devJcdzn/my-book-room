import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, controls, darkTheme } from '@/src/theme';
import { localDateKey } from '@/src/utils/reading-days';

const weekdays = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const fullDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' });
const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });

export function CompletionDatePicker({ date, onChange, isNight }: {
  date: string;
  onChange: (date: string) => void;
  isNight: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [yearPage, setYearPage] = useState<number>();
  const [month, setMonth] = useState(new Date());
  const now = new Date();
  const today = localDateKey(now);
  const selected = date ? new Date(`${date}T12:00:00`) : undefined;
  const year = month.getFullYear();
  const currentYear = now.getFullYear();
  const yearPageSize = 12;
  const monthIndex = month.getMonth();
  const offset = (new Date(year, monthIndex, 1).getDay() + 6) % 7;
  const dayCount = new Date(year, monthIndex + 1, 0).getDate();
  const text = isNight ? darkTheme.text : colors.ink;
  const muted = isNight ? darkTheme.textMuted : colors.muted;
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const selectedFill = isNight ? darkTheme.selection : colors.sageSoft;

  const monthArrow = (direction: -1 | 1) => {
    const target = new Date(year, monthIndex + direction, 1);
    const choosingYear = yearPage !== undefined;
    const nextPage = (yearPage ?? currentYear) + direction * yearPageSize;
    const disabled = choosingYear ? nextPage > currentYear || (direction < 0 && nextPage < 1000) : localDateKey(target) > today;
    const label = choosingYear
      ? direction < 0 ? 'Anos anteriores' : 'Próximos anos'
      : direction < 0 ? 'Mês anterior' : 'Próximo mês';
    return (
      <Pressable accessibilityRole="button" disabled={disabled}
        accessibilityLabel={label}
        onPress={() => choosingYear ? setYearPage(nextPage) : setMonth(target)}
        style={({ pressed }) => [styles.arrow, disabled && controls.buttonDisabled, pressed && controls.buttonPressed]}>
        <Ionicons name={direction < 0 ? 'chevron-back' : 'chevron-forward'} size={19} color={accent} />
      </Pressable>
    );
  };

  return (
    <View
      style={[
        styles.card,
        { backgroundColor: isNight ? darkTheme.surfaceElevated : colors.softFill },
      ]}
    >
      <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
        accessibilityLabel={`Data da conclusão, ${selected ? fullDate.format(selected) : 'não informada'}`}
        onPress={() => {
          Keyboard.dismiss();
          if (!expanded) setMonth(selected ?? now);
          setYearPage(undefined);
          setExpanded(!expanded);
        }}
        style={({ pressed }) => [styles.trigger, pressed && controls.buttonPressed]}>
        <Ionicons name="calendar-outline" size={18} color={muted} />
        <Text style={[styles.triggerTitle, { color: text }]}>Data da conclusão</Text>
        <Text style={[styles.dateText, { color: muted }]}>
          {date === today ? 'Hoje' : selected ? fullDate.format(selected) : 'Selecionar'}
        </Text>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={muted} />
      </Pressable>
      {expanded && <View style={styles.calendar}>
        <View style={styles.month}>
          {monthArrow(-1)}
          <Pressable accessibilityRole="button" accessibilityState={{ expanded: yearPage !== undefined }}
            accessibilityLabel={yearPage === undefined ? `${monthName.format(month)}. Escolher ano` : 'Voltar aos dias'}
            onPress={() => setYearPage(yearPage === undefined
              ? currentYear - Math.floor((currentYear - year) / yearPageSize) * yearPageSize
              : undefined)}
            style={({ pressed }) => [styles.periodButton, pressed && controls.buttonPressed]}>
            <Text style={[styles.monthLabel, { color: text }]}>
              {yearPage === undefined ? monthName.format(month) : 'Escolher ano'}
            </Text>
            <Ionicons name={yearPage === undefined ? 'chevron-down' : 'chevron-up'} size={14} color={accent} />
          </Pressable>
          {monthArrow(1)}
        </View>
        {yearPage !== undefined ? <View style={styles.grid}>
          {Array.from({ length: yearPageSize }, (_, index) => yearPage - index)
            .filter(option => option >= 1000)
            .map(option => (
              <Pressable key={option} accessibilityRole="button" accessibilityLabel={String(option)}
                accessibilityState={{ selected: option === year }}
                onPress={() => {
                  const nextMonth = option === currentYear ? Math.min(monthIndex, now.getMonth()) : monthIndex;
                  setMonth(new Date(option, nextMonth, 1));
                  setYearPage(undefined);
                }}
                style={({ pressed }) => [styles.yearCell, option === year && { backgroundColor: selectedFill },
                  pressed && controls.buttonPressed]}>
                <Text style={{ color: option === year ? accent : text, fontWeight: option === year ? '700' : '500' }}>{option}</Text>
              </Pressable>
            ))}
        </View> : <View style={styles.grid}>
          {weekdays.map(day => <Text key={day} style={[styles.column, styles.weekday, { color: muted }]}>{day}</Text>)}
          {Array.from({ length: offset }, (_, index) => <View key={`blank-${index}`} style={styles.column} />)}
          {Array.from({ length: dayCount }, (_, index) => {
            const day = new Date(year, monthIndex, index + 1);
            const key = localDateKey(day);
            const disabled = key > today;
            const active = key === date;
            return (
              <Pressable key={key} accessibilityRole="button" accessibilityLabel={fullDate.format(day)}
                accessibilityState={{ selected: active, disabled }} disabled={disabled}
                onPress={() => { onChange(key); setExpanded(false); }}
                style={({ pressed }) => [styles.column, styles.day, pressed && controls.buttonPressed]}>
                <View style={[styles.dayCircle, active && { backgroundColor: selectedFill },
                  key === today && !active && { borderWidth: StyleSheet.hairlineWidth, borderColor: accent }]}>
                  <Text style={{ color: active ? accent : text, opacity: disabled ? 0.35 : 1, fontWeight: active ? '700' : '500' }}>
                    {index + 1}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>}
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 16,
    borderCurve: 'continuous',
  },
  trigger: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 10,
  },
  triggerTitle: {
    flex: 1,
    fontSize: 14,
    fontWeight: '500',
  },
  dateText: {
    fontSize: 13.5,
  },
  calendar: { paddingHorizontal: 6, paddingBottom: 10 },
  month: { flexDirection: 'row', alignItems: 'center' },
  periodButton: { flex: 1, minHeight: 44, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  yearCell: { width: '33.333%', minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  monthLabel: { flexShrink: 1, textAlign: 'center', fontWeight: '600', textTransform: 'capitalize' },
  arrow: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  column: { width: '14.285%' },
  weekday: { textAlign: 'center', fontSize: 12, paddingVertical: 4 },
  day: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  dayCircle: { minWidth: 30, minHeight: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
});
