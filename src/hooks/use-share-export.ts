import { useEffect, useRef, useState } from 'react';
import { showAlert } from '@/src/components/app-dialog';
import { releaseCapture } from 'react-native-view-shot';
import { captureShareImage, shareToInstagramOrSystem } from '@/src/services/share-room';

type ShareOptions = Omit<Parameters<typeof shareToInstagramOrSystem>[0], 'imageUri'>;

// Capture first; wait for the native modal dismissal before presenting the share menu.
export function useShareExport(errorMessage: string, onClose: () => void) {
  const [busy, setBusy] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [error, setError] = useState('');
  const locked = useRef(false);
  const mounted = useRef(true);
  const pending = useRef<{ uri: string; options: ShareOptions } | null>(null);
  const release = (uri: string) => { try { releaseCapture(uri); } catch {} };

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (pending.current) release(pending.current.uri);
      pending.current = null;
    };
  }, []);

  const share = async (capture: () => Promise<string>, options: ShareOptions = {}) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setError('');
    try {
      const uri = await captureShareImage(capture);
      if (!mounted.current) { release(uri); return; }
      pending.current = { uri, options };
      setHidden(true);
    } catch {
      locked.current = false;
      if (mounted.current) { setError(errorMessage); setBusy(false); }
    }
  };

  const onDismiss = async () => {
    const item = pending.current;
    pending.current = null;
    if (!item) return;
    // UIKit may omit the completion callback when cancelling a nested activity.
    // The preview must not remain locked while waiting for that native callback.
    locked.current = false;
    setBusy(false);
    setHidden(false);
    onClose();
    try {
      if (!await shareToInstagramOrSystem({ imageUri: item.uri, ...item.options })) showAlert('Não foi possível compartilhar', errorMessage);
    } finally {
      release(item.uri);
    }
  };

  return { busy, hidden, error, setError, share, onDismiss };
}
