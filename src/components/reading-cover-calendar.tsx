import Ionicons from '@expo/vector-icons/Ionicons';
import { useBookCoverUri } from '@/src/components/use-book-cover-uri';
import { useState } from 'react';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { colors, darkTheme, radii } from '@/src/theme';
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
        backgroundColor: night ? darkTheme.inputBg : colors.softFill,
        borderColor: day === today ? (night ? darkTheme.selectionText : colors.sageDark) : 'transparent',
        opacity: future ? 0.45 : pressed ? 0.75 : 1,
      }]}>
      {covers.length ? (
        <View style={[styles.covers, covers.length > 1 && styles.diagonal]}>
          {covers.map(book => (
            <View key={book.bookId} style={[styles.slice, { backgroundColor: book.coverColor }]}>
              <CalendarCover book={library.get(book.bookId)} fallback={book.coverUrl} skew={covers.length > 1} />
              {completedIds.has(book.bookId) && (
                <View style={[styles.check, covers.length > 1 && styles.checkStraight]}>
                  <Ionicons name="checkmark" color={colors.paper} size={10} accessible={false} />
                </View>
              )}
            </View>
          ))}
        </View>
      ) : <Text style={{ color: ink, fontSize: 12 }}>{number}</Text>}
      {covers.length > 0 && <Text style={styles.dayBadge}>{number}</Text>}
      {books.length > 3 && <Text style={styles.more}>+{books.length - 3}</Text>}
    </Pressable>
  );
}

function CalendarCover({ book, fallback, skew }: { book?: Book; fallback?: string; skew: boolean }) {
  const official = book?.coverUrl ?? fallback;
  const preferred = useBookCoverUri({ artwork: book?.artwork, coverUrl: official });
  const [failed, setFailed] = useState<string>();
  const uri = preferred && preferred !== failed ? preferred : official === failed ? undefined : official;
  return uri ? <Image source={uri} contentFit="cover" recyclingKey={uri}
    onError={() => setFailed(uri)} style={[StyleSheet.absoluteFill, skew && styles.counterSkew]} /> : null;
}

const styles = StyleSheet.create({
  month: { gap: 3 },
  row: { flexDirection: 'row', gap: 3 },
  weekday: { flex: 1, textAlign: 'center', fontSize: 11, fontWeight: '600', marginBottom: 3 },
  slot: { flex: 1, minWidth: 0, aspectRatio: 0.92 },
  day: { alignItems: 'center', justifyContent: 'center', borderRadius: radii.small, borderWidth: 1, overflow: 'hidden' },
  covers: { ...StyleSheet.absoluteFill, flexDirection: 'row' },
  diagonal: { left: '-16%', right: '-16%', transform: [{ skewX: '-14deg' }] },
  slice: { flex: 1, overflow: 'hidden' },
  counterSkew: { left: -9, right: -9, transform: [{ skewX: '14deg' }] },
  dayBadge: { position: 'absolute', left: 2, bottom: 2, color: '#fff', backgroundColor: '#24211FCC', borderRadius: 5, paddingHorizontal: 3, fontSize: 9 },
  check: { position: 'absolute', top: 2, alignSelf: 'center', width: 13, height: 13, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.sageDark },
  checkStraight: { transform: [{ skewX: '14deg' }] },
  more: { position: 'absolute', right: 2, bottom: 2, color: '#fff', backgroundColor: '#24211FCC', borderRadius: 5, paddingHorizontal: 3, fontSize: 9 },
});
