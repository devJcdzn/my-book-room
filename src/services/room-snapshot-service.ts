import type { SceneAmbience } from '@/src/types/ambience';

export const ROOM_STORY_FRAME_COUNT = 96;

export type SnapshotOptions = {
  ambience?: SceneAmbience;
  fresh?: boolean;
  widget?: boolean;
  portrait?: boolean;
  animation?: {
    signal: AbortSignal;
    appendFrame: (uri: string, frame: number) => Promise<void>;
  };
};

type SnapshotFn = (options?: SnapshotOptions) => Promise<string | null>;

let activeSnapshotFn: SnapshotFn | null = null;
let lastCapturedUri: string | null = null;
const cachedAmbienceUris: Partial<Record<SceneAmbience, string | null>> = {};

export const registerRoomSnapshotHandler = (fn: SnapshotFn | null) => {
  activeSnapshotFn = fn;
  return () => {
    if (activeSnapshotFn === fn) activeSnapshotFn = null;
  };
};

export const setLastCapturedRoomUri = (uri: string | null, ambience?: SceneAmbience) => {
  lastCapturedUri = uri;
  if (ambience) {
    cachedAmbienceUris[ambience] = uri;
  }
};

export const getLastCapturedRoomUri = (ambience?: SceneAmbience) => {
  if (ambience) {
    return cachedAmbienceUris[ambience] ?? null;
  }
  return lastCapturedUri;
};

export const clearRoomSnapshotCache = () => {
  lastCapturedUri = null;
  cachedAmbienceUris.day = null;
  cachedAmbienceUris.night = null;
  cachedAmbienceUris.sunset = null;
};

const performCapture = async (options?: SnapshotOptions): Promise<string | null> => {
  if (options?.animation || options?.widget || options?.portrait) return activeSnapshotFn?.(options) ?? null;
  if (!options?.fresh && options?.ambience && cachedAmbienceUris[options.ambience]) {
    return cachedAmbienceUris[options.ambience]!;
  }

  if (activeSnapshotFn) {
    try {
      const uri = await activeSnapshotFn(options);
      if (uri) {
        lastCapturedUri = uri;
        if (options?.ambience) {
          cachedAmbienceUris[options.ambience] = uri;
        }
        return uri;
      }
    } catch (err) {
      console.warn('Erro ao capturar imagem do quarto:', err);
    }
  }

  if (options?.fresh) {
    return options?.ambience
      ? (cachedAmbienceUris[options.ambience] ?? lastCapturedUri)
      : lastCapturedUri;
  }
  return options?.ambience
    ? (cachedAmbienceUris[options.ambience] ?? lastCapturedUri)
    : lastCapturedUri;
};


// Serialize captures so temporary theme/framing overrides never overlap.
let captureQueue: Promise<unknown> = Promise.resolve();
export const captureRoomSnapshot = (options?: SnapshotOptions): Promise<string | null> => {
  const capture = captureQueue.then(() => performCapture(options));
  captureQueue = capture.catch(() => null);
  return capture;
};
