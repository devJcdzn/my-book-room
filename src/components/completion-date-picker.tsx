import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { controls, typography } from '@/src/theme';
import { localDateKey } from '@/src/utils/reading-days';

const weekdays = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const fullDate = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' });
const monthName = new Intl.DateTimeFormat('pt-BR', { month: 'long', year: 'numeric' });

export function CompletionDatePicker({ date, onChange, isNight }: {
  date: string;
  onChange: (date: string) => void;
  isNight: boolean;
}) {
  const { colors, darkTheme } = useAppTheme();
  const [yearPage, setYearPage] = useState<number>();
  const [month, setMonth] = useState(() => date ? new Date(`${date}T12:00:00`) : new Date());
  const now = new Date();
  const today = localDateKey(now);
  const yesterday = localDateKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const heading = monthName.format(month);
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
    <View style={styles.calendar}>
      <View style={styles.shortcuts}>
        {[today, yesterday].map(key => (
          <Pressable key={key} accessibilityRole="button" accessibilityState={{ selected: date === key }}
            onPress={() => onChange(key)}
            style={({ pressed }) => [styles.shortcut, date === key && { backgroundColor: selectedFill }, pressed && controls.buttonPressed]}>
            <Text style={{ color: accent, fontWeight: '600' }}>{key === today ? 'Hoje' : 'Ontem'}</Text>
          </Pressable>
        ))}
      </View>
      <View style={styles.month}>
        {monthArrow(-1)}
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: yearPage !== undefined }}
          accessibilityLabel={yearPage === undefined ? `${monthName.format(month)}. Escolher ano` : 'Voltar aos dias'}
          onPress={() => setYearPage(yearPage === undefined
            ? currentYear - Math.floor((currentYear - year) / yearPageSize) * yearPageSize
            : undefined)}
          style={({ pressed }) => [styles.periodButton, pressed && controls.buttonPressed]}>
          <Text style={[styles.monthLabel, { color: text }]}>
            {yearPage === undefined ? heading.charAt(0).toUpperCase() + heading.slice(1) : 'Escolher ano'}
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
              onPress={() => onChange(key)}
              style={({ pressed }) => [styles.column, styles.day, pressed && controls.buttonPressed]}>
              <View style={[styles.dayCircle, active && { backgroundColor: accent },
                key === today && !active && { borderWidth: StyleSheet.hairlineWidth, borderColor: accent }]}>
                <Text style={{ color: active ? (isNight ? darkTheme.bg : colors.paper) : text, opacity: disabled ? 0.35 : 1, fontWeight: active ? '700' : '500' }}>
                  {index + 1}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>}
    </View>
  );
}

const styles = StyleSheet.create({
  calendar: { paddingBottom: 12 },
  shortcuts: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginBottom: 8 },
  shortcut: { minHeight: 44, paddingHorizontal: 22, borderRadius: 22, justifyContent: 'center' },
  month: { flexDirection: 'row', alignItems: 'center' },
  periodButton: { flex: 1, minHeight: 44, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  yearCell: { width: '33.333%', minHeight: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  monthLabel: { flexShrink: 1, textAlign: 'center', fontSize: 19, fontFamily: typography.editorial },
  arrow: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  column: { width: '14.285%' },
  weekday: { textAlign: 'center', fontSize: 12, paddingVertical: 4 },
  day: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  dayCircle: { minWidth: 36, minHeight: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
