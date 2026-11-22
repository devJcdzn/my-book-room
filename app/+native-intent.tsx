import { receiveDeepLink } from '@/src/services/deep-links';

export async function redirectSystemPath({ path }: { path: string; initial: boolean }) {
  try { return await receiveDeepLink(path); }
  catch { return '/'; }
}
