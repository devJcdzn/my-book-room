import type { SupabaseClient } from '@supabase/supabase-js';
import { isLibraryStorageScope, useLibraryStore } from '@/src/store/library-store';
import { withChristmasClaim } from '@/src/utils/christmas-rewards';
import { normalizeRedemptions } from '@/src/utils/sticker-rewards';
import { supabase } from './supabase';

export async function fetchChristmasClaim(client: SupabaseClient, userId: string): Promise<string | undefined> {
  const { data, error } = await client.from('user_seasonal_claims').select('claimed_at')
    .eq('user_id', userId).eq('campaign_id', 'natal-2026').maybeSingle();
  // The prepared OTA can run against the old schema before its migration is deployed.
  if (error && ['42P01', 'PGRST205'].includes(error.code)) return undefined;
  if (error) throw error;
  return data?.claimed_at;
}

export async function claimChristmasGift(userId: string, client: SupabaseClient | undefined = supabase): Promise<void> {
  if (!client || !isLibraryStorageScope(`user:${userId}`)) throw new Error('Entre na sua conta para resgatar o presente.');
  const { data, error } = await client.rpc('claim_christmas_gift');
  if (error) throw new Error('Não foi possível resgatar agora. Confira sua conexão e tente novamente.');
  const date = Array.isArray(data) ? data[0]?.claimed_at : data?.claimed_at;
  if (typeof date !== 'string' || !Number.isFinite(Date.parse(date))) throw new Error('O resgate não retornou uma confirmação válida.');
  const { data: session } = await client.auth.getSession();
  if (session.session?.user.id !== userId || !isLibraryStorageScope(`user:${userId}`)) return;
  useLibraryStore.setState(state => ({ stickerRedemptions: normalizeRedemptions(
    withChristmasClaim(state, date).stickerRedemptions, state.stickerRewards,
  ) }));
}
