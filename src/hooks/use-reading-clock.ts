import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

// This clock only repaints the visible UI. Native/system timestamps own elapsed time.
export function useReadingClock(running: boolean) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    const update = (state: string) => {
      clearInterval(interval);
      interval = undefined;
      if (state !== 'active') return;
      setNow(Date.now());
      if (running) interval = setInterval(() => setNow(Date.now()), 1000);
    };
    const subscription = AppState.addEventListener('change', update);
    update(AppState.currentState);
    return () => { clearInterval(interval); subscription.remove(); };
  }, [running]);
  return now;
}
