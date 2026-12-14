import { useEffect, useState } from 'react';
import { AppState } from 'react-native';
import { resolveSceneAmbience, type AmbienceMode } from '@/src/types/ambience';

export function useRoomPhase(mode: AmbienceMode) {
  const [automatic, setAutomatic] = useState(() => resolveSceneAmbience('auto'));
  useEffect(() => {
    if (mode !== 'auto') return;
    let timer: ReturnType<typeof setTimeout>;
    function update() {
      clearTimeout(timer);
      if (AppState.currentState === 'background') return;
      const now = new Date();
      setAutomatic(resolveSceneAmbience('auto', now));
      const next = new Date(now);
      next.setHours([6, 15, 18].find(hour => hour > now.getHours()) ?? 30, 0, 0, 0);
      timer = setTimeout(update, next.getTime() - now.getTime());
    }
    update();
    const subscription = AppState.addEventListener('change', update);
    return () => {
      clearTimeout(timer);
      subscription.remove();
    };
  }, [mode]);
  return mode === 'auto' ? automatic : mode;
}
