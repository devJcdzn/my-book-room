export const bookRatingCategories = [
  { id: 'characters', label: 'Personagens', icon: 'people' },
  { id: 'pace', label: 'Ritmo', icon: 'flash' },
  { id: 'world', label: 'Ambientação', icon: 'planet' },
  { id: 'emotion', label: 'Emoção', icon: 'heart' },
  { id: 'tension', label: 'Tensão', icon: 'flame' },
] as const;

export type BookCategoryRatings = Partial<Record<typeof bookRatingCategories[number]['id'], number>>;

export function normalizeBookRating(value: unknown): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return undefined;
  return Math.min(5, Math.max(0.5, Math.round(value * 2) / 2));
}

export function isBookRating(value: unknown): value is number {
  return typeof value === 'number'
    && Number.isFinite(value)
    && value >= 0.5
    && value <= 5
    && Number.isInteger(value * 2);
}

export function normalizeBookCategoryRatings(value: unknown): BookCategoryRatings | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const ratings = value as BookCategoryRatings;
  const entries = bookRatingCategories.flatMap(({ id }) => {
    const rating = ratings[id];
    return isBookRating(rating)
      ? [[id, rating] as const] : [];
  });
  return entries.length ? Object.fromEntries(entries) : undefined;
}

export function ratingAtPosition(x: number, width: number) {
  if (width <= 0) return undefined;
  return Math.max(1, Math.min(10, Math.floor(x * 10 / width) + 1)) / 2;
}
