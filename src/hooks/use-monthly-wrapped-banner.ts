import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

import {
  formatWrappedMonthLabel,
  getAvailableWrappedMonths,
  getCurrentMonthKey,
  getPreviousMonthKey,
} from '@/src/services/monthly-wrapped';
import { useLibraryStore } from '@/src/store/library-store';

type WrappedPersistedState = {
  seenMonth?: string;
  dialogHandledMonth?: string;
  bannerDismissedMonth?: string;
};

const STATE_STORAGE_PREFIX = 'nookly:wrapped:state:';
const LEGACY_SEEN_PREFIX = 'nookly:wrapped:seen:';
const listeners = new Set<() => void>();
const memoryState = new Map<string, WrappedPersistedState>();

function notifyListeners() {
  for (const listener of listeners) listener();
}

function getCurrentScope() {
  return useLibraryStore.persist.getOptions().name ?? 'nookly:guest';
}

function parsePersistedState(raw: string | null): WrappedPersistedState | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as WrappedPersistedState;
    if (!parsed || typeof parsed !== 'object') return null;
    return {
      seenMonth: typeof parsed.seenMonth === 'string' ? parsed.seenMonth : undefined,
      dialogHandledMonth:
        typeof parsed.dialogHandledMonth === 'string' ? parsed.dialogHandledMonth : undefined,
      bannerDismissedMonth:
        typeof parsed.bannerDismissedMonth === 'string' ? parsed.bannerDismissedMonth : undefined,
    };
  } catch {
    return null;
  }
}

async function updatePersistedState(
  patch: (current: WrappedPersistedState) => WrappedPersistedState,
) {
  const scope = getCurrentScope();
  const stateKey = `${STATE_STORAGE_PREFIX}${scope}`;
  const current = memoryState.get(stateKey) ?? {};
  const next = patch(current);
  memoryState.set(stateKey, next);
  notifyListeners();
  try {
    await AsyncStorage.setItem(stateKey, JSON.stringify(next));
  } catch {
    // Keep in-memory state if AsyncStorage is unavailable.
  }
}

export async function markMonthlyWrappedSeen(monthKey: string) {
  await updatePersistedState((current) => ({
    ...current,
    seenMonth: monthKey,
    dialogHandledMonth: monthKey,
  }));
}

export async function markMonthlyWrappedDialogHandled(monthKey: string) {
  await updatePersistedState((current) => ({
    ...current,
    dialogHandledMonth: monthKey,
  }));
}

export async function markMonthlyWrappedBannerDismissed(monthKey: string) {
  await updatePersistedState((current) => ({
    ...current,
    bannerDismissedMonth: monthKey,
  }));
}

export function useMonthlyWrappedAvailability() {
  const books = useLibraryStore((state) => state.books);
  const sessions = useLibraryStore((state) => state.readingSessions);
  const readingDays = useLibraryStore((state) => state.readingDays);
  const legacyReadingDays = useLibraryStore((state) => state.legacyReadingDays);
  const readingHistoryVersion = useLibraryStore((state) => state.readingHistoryVersion);
  const scope = getCurrentScope();
  const stateKey = `${STATE_STORAGE_PREFIX}${scope}`;
  const legacyKey = `${LEGACY_SEEN_PREFIX}${scope}`;

  const [nowMonthKey, setNowMonthKey] = useState(() => getCurrentMonthKey());
  const [loadedKey, setLoadedKey] = useState<string>('');
  const [persisted, setPersisted] = useState<WrappedPersistedState>(
    () => memoryState.get(stateKey) ?? {},
  );

  // Refresh month boundary when returning to foreground (handles day 30/31 -> day 1 rollover)
  useEffect(() => {
    const refreshMonth = () => {
      const current = getCurrentMonthKey();
      setNowMonthKey((prev) => (prev === current ? prev : current));
    };
    refreshMonth();
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') refreshMonth();
    });
    return () => sub.remove();
  }, []);

  useEffect(() => {
    let active = true;
    const sync = () => {
      if (!active) return;
      if (memoryState.has(stateKey)) {
        setPersisted(memoryState.get(stateKey) ?? {});
        setLoadedKey(stateKey);
      }
    };
    listeners.add(sync);

    void Promise.all([AsyncStorage.getItem(stateKey), AsyncStorage.getItem(legacyKey)])
      .then(([rawState, legacySeen]) => {
        if (!active) return;
        const fromStorage = parsePersistedState(rawState);
        const fromMemory = memoryState.get(stateKey);
        const base: WrappedPersistedState = fromStorage ?? (legacySeen
          ? { seenMonth: legacySeen, dialogHandledMonth: legacySeen }
          : {});
        const merged: WrappedPersistedState = {
          ...base,
          ...fromMemory,
        };
        memoryState.set(stateKey, merged);
        setPersisted(merged);
        setLoadedKey(stateKey);
      })
      .catch(() => {
        if (active) setLoadedKey(stateKey);
      });

    return () => {
      active = false;
      listeners.delete(sync);
    };
  }, [stateKey, legacyKey]);

  const referenceDate = useMemo(() => new Date(`${nowMonthKey}-15T12:00:00`), [nowMonthKey]);

  const availableMonths = useMemo(
    () =>
      getAvailableWrappedMonths(
        {
          books,
          sessions,
          readingDays,
          legacyReadingDays,
          readingHistoryVersion,
        },
        referenceDate,
      ),
    [books, sessions, readingDays, legacyReadingDays, readingHistoryVersion, referenceDate],
  );

  const previousMonthKey = useMemo(() => getPreviousMonthKey(referenceDate), [referenceDate]);
  const hasPreviousMonthWrapped = availableMonths.includes(previousMonthKey);
  const latestMonth = availableMonths[0] ?? null;
  const previousMonthLabel = useMemo(
    () => formatWrappedMonthLabel(previousMonthKey),
    [previousMonthKey],
  );

  const isLoaded = loadedKey === stateKey;
  const seenMonth = persisted.seenMonth ?? null;
  const dialogHandledMonth = persisted.dialogHandledMonth ?? null;
  const bannerDismissedMonth = persisted.bannerDismissedMonth ?? null;

  const showLaunchDialog =
    isLoaded &&
    hasPreviousMonthWrapped &&
    seenMonth !== previousMonthKey &&
    dialogHandledMonth !== previousMonthKey;

  const showBanner =
    isLoaded &&
    hasPreviousMonthWrapped &&
    seenMonth !== previousMonthKey &&
    bannerDismissedMonth !== previousMonthKey;

  const markSeen = useCallback(
    (monthKey = previousMonthKey) => {
      void markMonthlyWrappedSeen(monthKey);
    },
    [previousMonthKey],
  );

  const dismissLaunchDialog = useCallback(() => {
    void markMonthlyWrappedDialogHandled(previousMonthKey);
  }, [previousMonthKey]);

  const dismissBanner = useCallback(() => {
    void markMonthlyWrappedBannerDismissed(previousMonthKey);
  }, [previousMonthKey]);

  return {
    availableMonths,
    latestMonth,
    previousMonthKey,
    previousMonthLabel,
    hasPreviousMonthWrapped,
    isLoaded,
    seenMonth,
    dialogHandledMonth,
    showLaunchDialog,
    showBanner,
    markSeen,
    dismissLaunchDialog,
    dismissBanner,
  };
}
