import { useAppTheme } from '@/src/app-theme';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import type { Book } from '@/src/types/book';
import { bookRatingCategories, ratingAtPosition } from '@/src/utils/book-rating';

export function BookRatingInput({ value, label = 'Avaliação geral', size = 38, onChange, onDragging, isNight }: {
  value?: number;
  label?: string;
  size?: number;
  onDragging?: (active: boolean) => void;
  onChange: (value: number | undefined) => void;
  isNight: boolean;
}) {
  const { colors, darkTheme } = useAppTheme();
  const [width, setWidth] = useState(0);
  const accent = isNight ? darkTheme.selectionText : colors.sageDark;
  const update = (x: number) => {
    const next = ratingAtPosition(x, width);
    if (next && next !== value) {
      onChange(next);
    }
  };
  const drag = Gesture.Pan().activeOffsetX([-5, 5]).failOffsetY([-9, 9]).runOnJS(true)
    .onStart(() => onDragging?.(true))
    .onFinalize(() => onDragging?.(false))
    .onUpdate(event => update(event.x))
    .onEnd(event => { if (width) onChange(ratingAtPosition(event.x, width)); });
  const tap = Gesture.Tap().maxDistance(10).runOnJS(true)
    .onEnd((event, success) => { if (success) update(event.x); });

  return (
    <GestureDetector gesture={Gesture.Race(drag, tap)}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ min: 0, max: 5, now: value ?? 0,
          text: value ? `${formatRating(value)} de 5 estrelas` : 'Sem avaliação' }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          const next = (value ?? 0) + (nativeEvent.actionName === 'increment' ? 0.5 : -0.5);
          const clamped = Math.max(0, Math.min(5, next));
          const nextValue = clamped || undefined;
          if (nextValue !== value) onChange(nextValue);
        }}
        onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}
        style={styles.ratingInput}
      >
        {[1, 2, 3, 4, 5].map((star) => {
          const fill = Math.max(0, Math.min(1, (value ?? 0) - star + 1));
          return (
            <View key={star} pointerEvents="none" style={styles.ratingSlot}>
              <StarGlyph fill={fill >= 1 ? 1 : fill >= 0.5 ? 0.5 : 0} size={size} color={accent} />
            </View>
          );
        })}
      </View>
    </GestureDetector>
  );
}

export function RatingStars({ rating, color, size = 14 }: { rating: number; color: string; size?: number }) {
  return (
    <View accessible accessibilityLabel={`${formatRating(rating)} de 5 estrelas`} style={styles.stars}>
      {[1, 2, 3, 4, 5].map(value => {
        const fill = Math.max(0, Math.min(1, rating - value + 1));
        return <StarGlyph key={value} fill={fill >= 1 ? 1 : fill >= 0.5 ? 0.5 : 0} size={size} color={color} />;
      })}
    </View>
  );
}

export const formatRating = (rating: number) => String(rating).replace('.', ',');

function StarGlyph({ fill, size, color }: { fill: 0 | 0.5 | 1; size: number; color: string }) {
  const name = fill === 1 ? 'star' : fill === 0.5 ? 'star-half' : 'star-outline';
  return <Ionicons name={name} size={size} color={color} accessible={false} />;
}

export function BookRatingBreakdown({ book, isNight }: { book: Pick<Book, 'categoryRatings'>; isNight: boolean }) {
  const { colors, darkTheme } = useAppTheme();
  const color = isNight ? darkTheme.textMuted : colors.muted;
  return bookRatingCategories.map(({ id, label, icon }) => {
    const value = book.categoryRatings?.[id];
    return value ? (
      <View key={id} style={styles.detail}>
        <Ionicons name={icon} size={18} color={color} />
        <Text style={{ color, flex: 1 }}>{label}</Text>
        <Text style={{ color }}>{formatRating(value)}/5</Text>
      </View>
    ) : null;
  });
}

const styles = StyleSheet.create({
  stars: { flexDirection: 'row', gap: 2 },
  ratingInput: { width: '100%', minHeight: 48, flexDirection: 'row', alignItems: 'center' },
  ratingSlot: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  detail: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 },
});
