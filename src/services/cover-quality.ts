import { File, FileMode } from 'expo-file-system';
import { Image } from 'expo-image';
import { Image as NativeImage, Platform } from 'react-native';
import { coverVariants, isGenericCover, type CoverSize } from '@/src/utils/cover-quality';

const loading = new Map<string, Promise<boolean>>();
const waiting: (() => void)[] = [];
const unavailable = new Map<string, number>();
let active = 0;

async function prepare(uri: string) {
  if (active >= 4) await new Promise<void>(resume => waiting.push(resume));
  else active++;
  try {
    let path = await Image.getCachePathAsync(uri);
    if (!path) {
      if (!await Image.prefetch(uri, 'disk')) return false;
      path = await Image.getCachePathAsync(uri);
    }
    if (!path) return false;
    if (uri.startsWith('https://books.')) {
      const file = new File(path.startsWith('file:') ? path : 'file://' + path).open(FileMode.ReadOnly);
      try {
        if (isGenericCover(file.readBytes(24))) return false;
      } finally {
        file.close();
      }
    }
    return true;
  } catch {
    return false;
  } finally {
    const next = waiting.shift();
    if (next) next();
    else active--;
  }
}

function available(uri: string) {
  if ((unavailable.get(uri) ?? 0) > Date.now()) return false;
  const pending = loading.get(uri);
  if (pending) return pending;
  const job = prepare(uri).then(ok => {
    loading.delete(uri);
    if (!ok) {
      if (unavailable.size >= 256) unavailable.delete(unavailable.keys().next().value!);
      unavailable.set(uri, Date.now() + 60000);
    }
    return ok;
  });
  loading.set(uri, job);
  return job;
}

export async function resolveCatalogCover(uri: string | undefined, size: CoverSize, cancelled?: () => boolean, mode: 'bounded' | 'background' = 'bounded') {
  if (!uri || Platform.OS === 'web') return uri;
  const candidates = coverVariants(uri, size);
  if (!candidates.length) return uri;
  // Shares and GL scenes must remain usable if a provider stops responding.
  let timeout: ReturnType<typeof setTimeout> | undefined;
  const deadline = mode === 'background' ? undefined : new Promise<false>(resolve => {
    timeout = setTimeout(() => resolve(false), 2500);
  });
  try {
    for (const candidate of candidates) {
      if (cancelled?.()) break;
      const ready = available(candidate);
      if (await (deadline ? Promise.race([ready, deadline]) : ready)) return candidate;
    }
    return uri;
  } finally {
    clearTimeout(timeout);
  }
}

export async function largerEditionCover(uri: string, width: number) {
  if (Platform.OS === 'web' || !await available(uri)) return;
  try {
    const path = await Image.getCachePathAsync(uri);
    if (!path) return;
    const size = await NativeImage.getSize(path.startsWith('file:') ? path : 'file://' + path);
    if (size.width > width && size.height > size.width) return uri;
  } catch {
    // Keep the visible cover if the cached file was evicted.
  }
}
