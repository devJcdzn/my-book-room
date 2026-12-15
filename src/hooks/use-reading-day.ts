import { useState, useEffect } from 'react';
import { AppState } from 'react-native';
import { localDateKey } from '@/src/utils/reading-days';

export function useReadingDay() {
  const [today, setToday] = useState(() => localDateKey(new Date()));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      const now = new Date();
      setToday(localDateKey(now));
      timer = setTimeout(refresh, +new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1) - +now);
    };
    refresh();
    const listener = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    return () => { clearTimeout(timer); listener.remove(); };
  }, []);
  return today;
}
