import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { ReduceMotion, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { colors, darkTheme } from '@/src/theme';
import type { Book } from '@/src/types/book';
import { bookRatingCategories } from '@/src/utils/book-rating';

export function RatingChoices({ value, label, icon = 'star', onChange, isNight, large = false }: {
  value?: number;
  label: string;
  icon?: 'star' | typeof bookRatingCategories[number]['icon'];
  onChange: (value: number) => void;
  isNight: boolean;
  large?: boolean;
}) {
  const choices = (
    <View style={[styles.row, icon !== 'star' && styles.categoryChoices]}>
      {[1, 2, 3, 4, 5].map(step => (
        <RatingChoice key={step} label={`${label}, ${step} de 5`} selected={step === value}
          filled={step <= (value ?? 0)} icon={icon} isNight={isNight} large={large} onPress={() => onChange(step)} />
      ))}
    </View>
  );
  if (icon === 'star') return choices;
  return (
    <View style={styles.category}>
      <Text style={[styles.categoryLabel, { color: isNight ? darkTheme.text : colors.ink }]}>{label}</Text>
      {choices}
    </View>
  );
}

function RatingChoice({ label, selected, filled, icon, isNight, large, onPress }: {
  label: string; selected: boolean; filled: boolean;
  icon: NonNullable<Parameters<typeof RatingChoices>[0]['icon']>;
  isNight: boolean; large: boolean; onPress: () => void;
}) {
  const scale = useSharedValue(1);
  const motion = useAnimatedStyle(() => ({ transform: [{ scale: scale.get() }] }));
  const categoryColor = icon === 'star' ? undefined : categoryColors[icon][isNight ? 1 : 0];
  const color = filled ? (isNight ? darkTheme.selectionText : colors.sageDark) : (isNight ? darkTheme.textMuted : colors.muted);
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ selected }}
      onPressIn={() => { scale.set(withSpring(0.88, spring)); }}
      onPressOut={() => { scale.set(withSpring(1, spring)); }}
      onPress={onPress} style={styles.touch}>
      <Animated.View style={[motion, categoryColor && styles.glyphBadge,
        categoryColor && { backgroundColor: filled ? categoryColor : 'transparent' }]}>
        <Ionicons name={filled ? icon : `${icon}-outline`} size={icon === 'star' ? (large ? 34 : 22) : 19} color={categoryColor ? (filled ? (isNight ? darkTheme.actionText : colors.white) : (isNight ? '#C5BCB2' : colors.muted)) : color} accessible={false} />
      </Animated.View>
    </Pressable>
  );
}

export function RatingStars({ rating, color }: { rating: number; color: string }) {
  return (
    <View accessible accessibilityLabel={`${rating} de 5 estrelas`} style={styles.stars}>
      {[1, 2, 3, 4, 5].map(value => (
        <Ionicons key={value} accessible={false} name={value <= rating ? 'star' : 'star-outline'} size={14} color={color} />
      ))}
    </View>
  );
}

export function BookRatingBreakdown({ book, isNight }: { book: Pick<Book, 'categoryRatings'>; isNight: boolean }) {
  const color = isNight ? darkTheme.textMuted : colors.muted;
  return bookRatingCategories.map(({ id, label, icon }) => {
    const value = book.categoryRatings?.[id];
    return value ? (
      <View key={id} style={styles.detail}>
        <Ionicons name={icon} size={18} color={color} />
        <Text style={{ color, flex: 1 }}>{label}</Text>
        <Text style={{ color }}>{value}/5</Text>
      </View>
    ) : null;
  });
}

const categoryColors = {
  people: ['#596D51', '#BDD3AE'],
  flash: ['#805B2C', '#F1CA89'],
  planet: ['#486B79', '#A9D4E3'],
  heart: ['#8C5167', '#EAB2C6'],
  flame: ['#97563A', '#F4B496'],
} as const;

const spring = { damping: 20, stiffness: 450, reduceMotion: ReduceMotion.System };

const styles = StyleSheet.create({
  stars: { flexDirection: 'row', gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center' },
  category: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  categoryLabel: { flex: 1, fontSize: 14, fontWeight: '500' },
  categoryChoices: { width: '60%' },
  glyphBadge: { width: 27, height: 27, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  touch: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  detail: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 5 },
});
