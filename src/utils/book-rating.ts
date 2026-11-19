export const bookRatingCategories = [
  { id: 'characters', label: 'Personagens', icon: 'people' },
  { id: 'pace', label: 'Ritmo', icon: 'flash' },
  { id: 'world', label: 'Ambientação', icon: 'planet' },
  { id: 'emotion', label: 'Emoção', icon: 'heart' },
  { id: 'tension', label: 'Tensão', icon: 'flame' },
] as const;

export type BookCategoryRatings = Partial<Record<typeof bookRatingCategories[number]['id'], number>>;

export function normalizeBookCategoryRatings(value: unknown): BookCategoryRatings | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const ratings = value as BookCategoryRatings;
  const entries = bookRatingCategories.flatMap(({ id }) => {
    const rating = ratings[id];
    return typeof rating === 'number' && Number.isInteger(rating) && rating >= 1 && rating <= 5
      ? [[id, rating] as const] : [];
  });
  return entries.length ? Object.fromEntries(entries) : undefined;
}
