import { Platform } from 'react-native';
import { supabase } from './supabase';

const latest = new Map<string, { stage: string; time: number }>();

// Best effort only. Never forward exceptions, tokens or library data.
export function reportSync(account: string | undefined, flow: 'backup' | 'push' | 'reminders' | 'community', stage: string) {
  if (!account || !supabase || Platform.OS !== 'android') return;
  const key = account + ':' + flow;
  const previous = latest.get(key);
  if (previous?.stage === stage && Date.now() - previous.time < 300000) return;
  const entry = { stage, time: Date.now() };
  latest.set(key, entry);
  const retry = () => { if (latest.get(key) === entry) latest.delete(key); };
  void supabase.rpc('report_android_sync', { account, flow_name: flow, stage_name: stage })
    .then(({ error }) => { if (error) retry(); }, retry);
}
