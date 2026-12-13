import { useEffect, useState } from "react";
import {
  AMBIENCE_LABELS,
  resolveSceneAmbience,
  type AmbienceMode,
  type SceneAmbience,
} from "@/src/types/ambience";

export { AMBIENCE_LABELS, resolveSceneAmbience };

export const SCENE_AMBIENCE_LABEL: Record<SceneAmbience, string> = {
  day: AMBIENCE_LABELS.day,
  sunset: AMBIENCE_LABELS.sunset,
  night: AMBIENCE_LABELS.night,
};

export function normalizeWebAmbience(value: unknown): AmbienceMode {
  if (value === "dusk") return "sunset";
  return value === "day" || value === "sunset" || value === "night"
    ? value
    : "auto";
}

export function useResolvedAmbience(mode: AmbienceMode): SceneAmbience {
  const [resolved, setResolved] = useState<SceneAmbience>(() =>
    mode === "auto" ? "day" : resolveSceneAmbience(mode),
  );

  useEffect(() => {
    setResolved(resolveSceneAmbience(mode));
    if (mode !== "auto" || typeof window === "undefined") return;
    const timer = window.setInterval(() => {
      setResolved(resolveSceneAmbience("auto"));
    }, 30_000);
    return () => window.clearInterval(timer);
  }, [mode]);

  return resolved;
}
