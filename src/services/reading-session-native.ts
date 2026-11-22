import type { ReadingTimer } from '@/src/types/book';

export type TimerAction = 'start' | 'pause' | 'resume' | 'review' | 'return' | 'clear';
export type NativeTimerState = { scope: string; revision: number; timer: ReadingTimer | null; pendingReview: boolean };
export type ReadingSessionNative = {
  activate(scope: string, legacy: string): string;
  read(scope: string): string;
  command(scope: string, revision: number, id: string, action: TimerAction, payload: string): string;
  acknowledgeReview(scope: string, id: string): void;
  setCover(scope: string, id: string, uri: string): Promise<void>;
  requestControls(): void;
  addListener(event: 'onChange', listener: () => void): { remove(): void };
};
let native: ReadingSessionNative | null | undefined;
export function readingSessionNative(): ReadingSessionNative | null {
  if (native !== undefined) return native;
  if (process.env.EXPO_OS !== 'ios' && process.env.EXPO_OS !== 'android') return native = null;
  // Older development clients and web retain the existing timestamp-based timer.
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { requireOptionalNativeModule } = require('expo') as typeof import('expo');
  return native = requireOptionalNativeModule<ReadingSessionNative>('ReadingSession');
}

export function readNativeTimer(scope: string, legacy?: ReadingTimer): NativeTimerState | null {
  const module = readingSessionNative();
  return module ? JSON.parse(module.activate(scope, JSON.stringify(legacy ?? null))) as NativeTimerState : null;
}

export function commitNativeTimer(scope: string, current: ReadingTimer | undefined, next: ReadingTimer | undefined, action: TimerAction) {
  const module = readingSessionNative();
  if (!module) return next;
  const before = readNativeTimer(scope, current)!;
  const result = JSON.parse(module.command(scope, before.revision, current?.id ?? next?.id ?? '', action, JSON.stringify(next ?? null))) as NativeTimerState;
  return result.timer ?? undefined;
}
