import { captureRoomSnapshot } from './room-snapshot-service';

export type HomeWidgetsNative = {
  activateWidgets(scope: string): void;
  updateWidgets(scope: string, data: string): void;
  setWidgetImage(scope: string, key: string, uri: string, identity: string): Promise<void>;
};
let bridge: HomeWidgetsNative | null | undefined;
export function homeWidgetsNative() {
  if (bridge === undefined) {
    if (process.env.EXPO_OS !== 'ios' && process.env.EXPO_OS !== 'android') return bridge = null;
    // Older development clients do not contain the widget bridge.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { requireOptionalNativeModule } = require('expo') as typeof import('expo');
    const module = requireOptionalNativeModule<Partial<HomeWidgetsNative>>('ReadingSession');
    bridge = module?.activateWidgets && module.updateWidgets && module.setWidgetImage ? module as HomeWidgetsNative : null;
  }
  return bridge;
}
let activeScope = '';
let switching = false;
let roomIdentity = '';
export function beginHomeWidgetScope(scope: string) { switching = false; activateHomeWidgets(scope); switching = true; }
export function finishHomeWidgetScope() { switching = false; }
export function canPublishHomeWidgets(scope: string) { return !switching && scope === activeScope; }
export function setHomeWidgetRoomIdentity(identity: string) { roomIdentity = identity; }
let roomTimer: ReturnType<typeof setTimeout> | undefined;
export function activateHomeWidgets(scope: string) {
  if (switching || scope === activeScope) return;
  clearTimeout(roomTimer);
  try {
    homeWidgetsNative()?.activateWidgets(scope);
    activeScope = scope;
  } catch { activeScope = ''; /* Retry on the next foreground; widgets never block account changes. */ }
}
export function homeWidgetScope() { return activeScope; }
export function refreshRoomWidget() {
  if (!homeWidgetsNative() || !activeScope) return;
  clearTimeout(roomTimer);
  const scope = activeScope;
  const identity = roomIdentity;
  roomTimer = setTimeout(() => {
    void captureRoomSnapshot({ fresh: true, widget: true }).then(async uri => {
      if (!uri) return;
      try {
        if (canPublishHomeWidgets(scope) && identity === roomIdentity) await homeWidgetsNative()?.setWidgetImage(scope, 'room', uri, identity);
      } finally {
        const { File } = await import('expo-file-system');
        try { new File(uri).delete(); } catch { /* Temporary capture cleanup. */ }
      }
    }).catch(() => { /* Keep the last valid room image. */ });
  }, 1000);
}
