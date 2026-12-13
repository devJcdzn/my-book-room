import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { requireOptionalNativeModule } from 'expo';
import { create } from 'zustand';

import type { BookSearchResult } from '@/src/types/book';
import { bookFaces, type BookArtwork, type BookFace } from '@/src/types/book-artwork';
import { prepareAvatar } from '@/src/services/profile-avatar';
import { useLibraryStore } from '@/src/store/library-store';

import { BOOK_TEXTURES_BUCKET } from '@/src/services/book-textures';
export const faceLabels = { cover: 'Capa', back: 'Contracapa', spine: 'Lombada', edge: 'Corte das páginas' } as const;
export type ScanImage = { uri: string; width: number; height: number };
export type ScanDraft = {
  faces: Partial<Record<BookFace, ScanImage>>;
  isbn?: string;
  asin?: string;
  title?: string;
  author?: string;
  publisher?: string;
  catalog?: BookSearchResult;
};

export const useBookScan = create<{ draft?: ScanDraft }>(() => ({}));

export const nativeBookScanner = requireOptionalNativeModule<{
  supportsLiveCamera?(): boolean;
  inspect(uri: string): Promise<number[] | null>;
  rectify(uri: string, points: number[]): Promise<string>;
  recognize(uri: string): Promise<string[]>;
}>('BookScanner');

export async function normalizeScanImage(uri: string, rotation = 0): Promise<ScanImage> {
  const context = ImageManipulator.manipulate(uri);
  if (rotation) context.rotate(rotation);
  const image = await context.renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 1 });
  return { uri: saved.uri, width: image.width, height: image.height };
}

export async function cropScanImage(image: ScanImage, points: number[]): Promise<ScanImage> {
  const originX = Math.min(image.width - 1, Math.floor(points[0] * image.width));
  const originY = Math.min(image.height - 1, Math.floor(points[1] * image.height));
  const width = Math.max(1, Math.round(points[4] * image.width) - originX);
  const height = Math.max(1, Math.round(points[5] * image.height) - originY);
  const context = ImageManipulator.manipulate(image.uri);
  context.crop({ originX, originY, width, height });
  const cropped = await context.renderAsync();
  const saved = await cropped.saveAsync({ format: SaveFormat.PNG });
  return { uri: saved.uri, width: cropped.width, height: cropped.height };
}

export async function readScanImage(uri: string): Promise<ScanImage> {
  const image = await ImageManipulator.manipulate(uri).renderAsync();
  return { uri, width: image.width, height: image.height };
}

export async function persistBookScan(draft: ScanDraft, useCatalogCover: boolean, previous?: BookArtwork): Promise<BookArtwork | undefined> {
  const scope = useLibraryStore.persist.getOptions().name?.split('user:')[1] ?? 'guest';
  const faces = { ...previous?.faces };
  for (const face of bookFaces) {
    const image = draft.faces[face];
    if (image && !(face === 'cover' && useCatalogCover)) {
      faces[face] = await prepareAvatar(image.uri, scope, previous?.faces[face], BOOK_TEXTURES_BUCKET, 2000, 0.97);
    }
  }
  if (useCatalogCover) delete faces.cover;
  const cover = useCatalogCover ? undefined : draft.faces.cover;
  const spine = draft.faces.spine;
  const thickness = spine
    ? Math.max(0.04, Math.min(0.45, spine.width / spine.height))
    : previous?.thickness ?? draft.catalog?.thickness;
  return Object.keys(faces).length || thickness !== undefined
    ? { ...previous, faces, thickness, aspect: cover ? Math.max(0.35, Math.min(1.4, cover.width / cover.height)) : previous?.aspect }
    : undefined;
}
