import { useAppTheme, makeThemeStyles } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useAdaptiveCover, useBookCoverUri } from '@/src/components/use-book-cover-uri';
import { useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { radii, typography } from '@/src/theme';
import type { Book, ReadingSession } from '@/src/types/book';

const weekdays = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];

export function ReadingCoverCalendar({ days, books, byDay, completedByDay, today, night, onSelect }: {
  days: string[];
  books: readonly Book[];
  byDay: ReadonlyMap<string, ReadingSession[]>;
  today: string;
  night: boolean;
  completedByDay: ReadonlyMap<string, readonly { book: Book }[]>;
  onSelect: (day: string) => void;
}) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  if (!days.length) return null;
  const library = new Map(books.map(book => [book.id, book]));
  const muted = night ? darkTheme.textMuted : colors.muted;
  const first = new Date(`${days[0]}T12:00:00`);
  const slots = [...Array<string | null>((first.getDay() + 6) % 7).fill(null), ...days];
  while (slots.length % 7) slots.push(null);
  return (
    <View style={styles.month}>
      <View style={styles.row}>{weekdays.map((label, index) => <Text key={index} style={[styles.weekday, { color: muted }]}>{label}</Text>)}</View>
      {Array.from({ length: slots.length / 7 }, (_, index) => (
        <View key={index} style={styles.row}>
          {slots.slice(index * 7, index * 7 + 7).map((day, slot) => day ? (
            <CoverDay key={day} day={day} library={library} sessions={byDay.get(day) ?? []} completed={completedByDay.get(day) ?? []} night={night}
              today={today} onPress={() => onSelect(day)} />
          ) : <View key={`empty-${slot}`} style={styles.slot} />)}
        </View>
      ))}
    </View>
  );
}

function CoverDay({ day, sessions, completed, library, night, today, onPress }: {
  library: ReadonlyMap<string, Book>;
  day: string; sessions: ReadingSession[]; completed: readonly { book: Book }[]; night: boolean; today: string; onPress: () => void;
}) {
  const { colors, darkTheme } = useAppTheme();
  const styles = useStyles();
  const completedIds = new Set(completed.map(({ book }) => book.id));
  const books = [...new Map<string, Pick<ReadingSession, 'bookId' | 'bookTitle' | 'coverUrl' | 'coverColor'>>([
    ...completed.map(({ book }) => [book.id, { bookId: book.id, bookTitle: book.title, coverUrl: book.coverUrl, coverColor: book.coverColor }] as const),
    ...sessions.filter(session => !completedIds.has(session.bookId)).map(session => [session.bookId, session] as const),
  ]).values()];
  const covers = books.slice(0, 3);
  const ink = night ? darkTheme.textMuted : colors.muted;
  const number = Number(day.slice(-2));
  const future = day > today;
  return (
    <Pressable accessibilityRole="button" disabled={future} onPress={onPress}
      accessibilityLabel={`${day.split('-').reverse().join('/')}. ${books.map(book => `${book.bookTitle}${completedIds.has(book.bookId) ? ', concluído' : ''}`).join(', ') || 'Sem atividade'}`}
      style={({ pressed }) => [styles.slot, styles.day, {
        backgroundColor: covers.length || day === today ? (night ? darkTheme.inputBg : colors.softFill) : 'transparent',
        borderColor: day === today ? (night ? darkTheme.selectionText : colors.sageDark) : 'transparent',
        opacity: future ? 0.45 : pressed ? 0.75 : 1,
      }]}>
      {covers.length ? (
        <View style={[styles.covers, covers.length > 1 && styles.diagonal]}>
          {covers.map(book => (
            <View key={book.bookId} style={[styles.slice, { backgroundColor: book.coverColor }]}>
              <CalendarCover title={book.bookTitle} book={library.get(book.bookId)} fallback={book.coverUrl} skew={covers.length > 1} />
              {completedIds.has(book.bookId) && (
                <View style={[styles.check, covers.length > 1 && styles.checkStraight]}>
                  <Ionicons name="checkmark" color={colors.paper} size={10} accessible={false} />
                </View>
              )}
            </View>
          ))}
        </View>
      ) : <Text style={{ color: ink, fontSize: 12 }}>{number}</Text>}
      {covers.length > 0 && (
        <View style={styles.dayBadgeWrap}>
          <Text allowFontScaling={false} numberOfLines={1} style={styles.dayBadge}>{number}</Text>
        </View>
      )}
      {books.length > 3 && (
        <View style={styles.moreWrap}>
          <Text allowFontScaling={false} numberOfLines={1} style={styles.more}>+{books.length - 3}</Text>
        </View>
      )}
    </Pressable>
  );
}

function CalendarCover({ title, book, fallback, skew }: { title: string; book?: Book; fallback?: string; skew: boolean }) {
  const styles = useStyles();
  const official = book?.coverUrl ?? fallback;
  const preferred = useAdaptiveCover(useBookCoverUri({ artwork: book?.artwork, coverUrl: official }), 'thumbnail');
  const [failed, setFailed] = useState<string>();
  const uri = preferred && preferred !== failed ? preferred : official === failed ? undefined : official;
  return uri ? <Image source={uri} contentFit="cover" recyclingKey={uri}
    onError={() => setFailed(uri)} style={[StyleSheet.absoluteFill, skew && styles.counterSkew]} /> : (
      <View style={[styles.jacket, skew && styles.counterSkew]}>
        <Text allowFontScaling={false} numberOfLines={2} style={styles.label}>{title}</Text>
      </View>
    );
}

const useStyles = makeThemeStyles(({ colors }) => StyleSheet.create({
  jacket: { flex: 1, justifyContent: 'center', paddingHorizontal: 4, paddingBottom: 5, borderLeftWidth: 2, borderLeftColor: '#0002' },
  label: { fontFamily: typography.editorial, textAlign: 'center', fontSize: 7, lineHeight: 8, color: colors.ink, backgroundColor: colors.paper, borderRadius: 1 },
  month: { gap: 3 },
  row: { flexDirection: 'row', gap: 3 },
  weekday: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600', marginBottom: 3 },
  slot: { flex: 1, minWidth: 0, aspectRatio: 0.92 },
  day: { alignItems: 'center', justifyContent: 'center', borderRadius: radii.small, borderWidth: 1, overflow: 'hidden' },
  covers: { ...StyleSheet.absoluteFill, flexDirection: 'row' },
  diagonal: { left: '-16%', right: '-16%', transform: [{ skewX: '-14deg' }] },
  slice: { flex: 1, overflow: 'hidden' },
  counterSkew: { left: -9, right: -9, transform: [{ skewX: '14deg' }] },
  dayBadgeWrap: { position: 'absolute', left: 2, bottom: 2, backgroundColor: '#24211FCC', borderRadius: 5, paddingHorizontal: 4, paddingVertical: 1, overflow: 'hidden' },
  dayBadge: { color: '#fff', fontSize: 9, fontWeight: '600', fontVariant: ['tabular-nums'] },
  check: { position: 'absolute', top: 2, alignSelf: 'center', width: 13, height: 13, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.sageDark },
  checkStraight: { transform: [{ skewX: '14deg' }] },
  moreWrap: { position: 'absolute', right: 2, bottom: 2, backgroundColor: '#24211FCC', borderRadius: 5, paddingHorizontal: 4, paddingVertical: 1, overflow: 'hidden' },
  more: { color: '#fff', fontSize: 9, fontWeight: '600', fontVariant: ['tabular-nums'] },
}));
