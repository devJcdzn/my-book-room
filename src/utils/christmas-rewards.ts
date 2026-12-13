export const CHRISTMAS_CAMPAIGN_ID = 'natal-2026';
export const CHRISTMAS_STICKERS = [
  { id: 'natal-2026/book', label: 'Livro com laço' },
  { id: 'natal-2026/star', label: 'Estrela de Natal' },
  { id: 'natal-2026/bell', label: 'Sino com laço' },
  { id: 'natal-2026/holly', label: 'Ramo natalino' },
  { id: 'natal-2026/cocoa', label: 'Chocolate quente' },
  { id: 'natal-2026/candy-cane', label: 'Bengala doce' },
  { id: 'natal-2026/santa-hat', label: 'Gorro de Natal' },
  { id: 'natal-2026/stocking', label: 'Meia de Natal' },
];
export const CHRISTMAS_LIBRARY_PROPS = ['christmas-candy-cane', 'christmas-santa-hat', 'christmas-stocking'] as const;
export const hasChristmasGift = (records: readonly { packId: string; targetType?: string; date?: string }[]) =>
  records.some(record => record?.targetType === 'seasonal' && record.packId === CHRISTMAS_CAMPAIGN_ID && typeof record.date === 'string' && Number.isFinite(Date.parse(record.date)));
export const christmasRedemption = (date: string) => ({
  id: 'seasonal:' + CHRISTMAS_CAMPAIGN_ID,
  packId: CHRISTMAS_CAMPAIGN_ID,
  targetType: 'seasonal' as const,
  date,
  creditIds: [] as string[],
});

/** Merge the server's immutable claim before normalization, so applied items survive restores. */
export function withChristmasClaim<T extends { stickerRedemptions?: unknown }>(snapshot: T, date?: string): T {
  if (!date) return snapshot;
  const records = Array.isArray(snapshot.stickerRedemptions) ? snapshot.stickerRedemptions : [];
  return { ...snapshot, stickerRedemptions: [
    ...records.filter(record => record?.targetType !== 'seasonal' || record?.packId !== CHRISTMAS_CAMPAIGN_ID),
    christmasRedemption(date),
  ] };
}

export const christmasInvitationKey = (userId?: string) => `nookly:christmas-invitation:2026:${userId ?? 'guest'}`;

export function shouldOfferChristmasGift(input: { ready: boolean; handled: boolean; claimed: boolean; onboarding: string; pathname: string }) {
  return input.ready && !input.handled && !input.claimed
    && ['completed', 'skipped'].includes(input.onboarding)
    && !['/account', '/onboarding', '/onboarding-reward', '/auth/callback', '/open-link', '/subscription', '/book-reward'].includes(input.pathname);
}
