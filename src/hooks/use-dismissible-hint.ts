import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

export function useDismissibleHint(storageKey: string) {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    let active = true;
    void AsyncStorage.getItem(storageKey)
      .then((value) => {
        if (active && !value) setVisible(true);
      })
      .catch(() => {
        if (active) setVisible(true);
      });
    return () => {
      active = false;
    };
  }, [storageKey]);

  const dismiss = useCallback(() => {
    setVisible(false);
    void AsyncStorage.setItem(storageKey, '1').catch(() => undefined);
  }, [storageKey]);

  return { visible, dismiss };
}
