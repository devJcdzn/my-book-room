import { fetchChristmasClaim } from './christmas-gift';
import { withChristmasClaim } from '@/src/utils/christmas-rewards';
import { cloudBookTextures } from '@/src/utils/book-texture-state';
import { cloudAvatar } from '@/src/types/profile-avatar';
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  normalizePersistedState,
  type PersistedLibraryState,
} from '@/src/store/library-store';

export type CloudLibrarySnapshot = Omit<PersistedLibraryState, 'pictureFramePhotoUri' | 'legacyRoomLayoutBackup'>;

export type RemoteLibraryBackup = {
  snapshot: CloudLibrarySnapshot;
  revision: number;
  updatedAt: string;
  requiresStickerCreditSync?: boolean;
};

export const createCloudLibrarySnapshot = (
  snapshot: PersistedLibraryState,
  pauseTimer = true,
): CloudLibrarySnapshot => {
  const { pictureFramePhotoUri: _localPhoto, legacyRoomLayoutBackup: _localRoomLayout, ...cloudSnapshot } = snapshot;
  const timer = cloudSnapshot.activeReadingTimer;
  const activeReadingTimer = pauseTimer && timer?.phase === 'running' ? {
    ...timer, phase: 'paused' as const,
    elapsedMs: timer.elapsedMs + Math.max(0, Date.now() - Date.parse(timer.segmentStartedAt!)),
    segmentStartedAt: undefined,
  } : timer;
  return {
    ...cloudSnapshot,
    books: cloudSnapshot.books.map(cloudBookTextures),
    activeReadingTimer,
    profile: { ...cloudSnapshot.profile, avatar: cloudAvatar(cloudSnapshot.profile.avatar), banner: cloudAvatar(cloudSnapshot.profile.banner) },
    roomLayout: cloudSnapshot.roomLayout ? {
      ...cloudSnapshot.roomLayout,
      legacyPhoto: cloudAvatar(cloudSnapshot.roomLayout.legacyPhoto),
      pieces: cloudSnapshot.roomLayout.pieces.map(({ photoUri: _photo, ...piece }) => ({ ...piece, photo: cloudAvatar(piece.photo) })),
    } : undefined,
  };
};

// A save can reach the server before the device records its revision.
// Compare the actual cloud fields, never just the local 32-bit hash.
export function matchesLibraryBackup(local: PersistedLibraryState, remote: CloudLibrarySnapshot) {
  // Postgres jsonb can reorder object keys. Array order still matters.
  const serialize = (snapshot: CloudLibrarySnapshot) => JSON.stringify(snapshot, (_, value) =>
    value && typeof value === 'object' && !Array.isArray(value)
      ? Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]))
      : value);
  return serialize(createCloudLibrarySnapshot(local, false)) === serialize(remote);
}

export const normalizeCloudLibrarySnapshot = (
  value: unknown,
  localPhotoUri: string | null,
): PersistedLibraryState => normalizePersistedState({
  ...(value && typeof value === 'object' ? value : {}),
  pictureFramePhotoUri: localPhotoUri,
});

export const fetchLibraryBackup = async (
  client: SupabaseClient,
  userId: string,
): Promise<RemoteLibraryBackup | null> => {
  const { data, error } = await client
    .from('user_library_backups')
    .select('snapshot, revision, updated_at')
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  const christmasClaim = await fetchChristmasClaim(client, userId);
  if (!data) return null;

  const rawSnapshot = data.snapshot && typeof data.snapshot === 'object'
    ? data.snapshot as { stickerCreditVersion?: unknown; roomLayout?: { version?: number } }
    : {};
  return {
    snapshot: createCloudLibrarySnapshot(normalizePersistedState(withChristmasClaim(data.snapshot, christmasClaim))),
    revision: Number(data.revision),
    updatedAt: String(data.updated_at),
    requiresStickerCreditSync: typeof rawSnapshot.stickerCreditVersion !== 'number' || rawSnapshot.stickerCreditVersion < 1 || (rawSnapshot.roomLayout?.version ?? 0) < 3,
  };
};

export const saveLibraryBackup = async (
  client: SupabaseClient,
  userId: string,
  snapshot: PersistedLibraryState,
  expectedRevision: number | null,
): Promise<RemoteLibraryBackup> => {
  const christmasClaim = await fetchChristmasClaim(client, userId);
  const { data, error } = await client.rpc('save_user_library_backup', {
    p_expected_revision: expectedRevision,
    p_snapshot: createCloudLibrarySnapshot(withChristmasClaim(snapshot, christmasClaim)),
  });

  if (error) throw error;
  const row = Array.isArray(data) ? data[0] : data;
  if (!row) throw new Error('O backup não retornou uma revisão válida.');

  return {
    snapshot: createCloudLibrarySnapshot(normalizePersistedState(row.snapshot)),
    revision: Number(row.revision),
    updatedAt: String(row.updated_at),
  };
};
