import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

// This clock only repaints the visible UI. Native/system timestamps own elapsed time.
export function useReadingClock(running: boolean) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    let interval: ReturnType<typeof setInterval> | undefined;
    const update = () => {
      clearInterval(interval);
      interval = undefined;
      if (running && AppState.currentState === 'active') interval = setInterval(() => setNow(Date.now()), 1000);
    };
    update();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') setNow(Date.now());
      update();
    });
    return () => { clearInterval(interval); subscription.remove(); };
  }, [running]);
  return now;
}
