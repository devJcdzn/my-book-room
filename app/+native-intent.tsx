import { receiveDeepLink } from '@/src/services/deep-links';

export async function redirectSystemPath({ path, initial }: { path: string; initial: boolean }) {
  try { return await receiveDeepLink(path, initial); }
  catch { return '/'; }
}
