import { normalizeAvatar, type ProfileAvatar } from './profile-avatar';

export const bookFaces = ['cover', 'spine', 'edge', 'back'] as const;
export type BookFace = typeof bookFaces[number];
export type BookArtwork = {
  faces: Partial<Record<BookFace, ProfileAvatar>>;
  aspect?: number;
  thickness?: number;
};

export function normalizeBookArtwork(value: unknown): BookArtwork | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const artwork = value as Partial<BookArtwork>;
  const faces: BookArtwork['faces'] = {};
  for (const face of bookFaces) {
    const photo = normalizeAvatar(artwork.faces?.[face]);
    if (photo?.source === 'custom' && (photo.localUri || photo.storagePath)) faces[face] = photo;
  }
  const aspect = typeof artwork.aspect === 'number' && Number.isFinite(artwork.aspect)
    ? Math.max(0.35, Math.min(1.4, artwork.aspect)) : undefined;
  const thickness = typeof artwork.thickness === 'number' && Number.isFinite(artwork.thickness)
    ? Math.max(0.04, Math.min(0.45, artwork.thickness)) : undefined;
  return Object.keys(faces).length || thickness !== undefined ? { faces, aspect, thickness } : undefined;
}

export function normalizeAsin(value: unknown) {
  if (typeof value !== 'string') return undefined;
  const code = value.trim().toUpperCase();
  return /^[A-Z0-9]{10}$/.test(code) ? code : undefined;
}

// Spine width as a fraction of book height. Default to a 210 mm paperback.
export function editionThickness(dimensions?: string) {
  const match = typeof dimensions === 'string' && dimensions.trim().match(
    /^(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*[x×]\s*(\d+(?:[.,]\d+)?)\s*(?:mm|cm|inches|in|")?$/i,
  );
  if (!match) return;
  const [depth, width, height] = match.slice(1, 4).map(n => Number(n.replace(',', '.'))).sort((a, b) => a - b);
  if (depth <= 0 || depth >= width || width < height * 0.35 || depth > height * 0.45) return;
  return depth / height;
}

export const bookThickness = (pages?: number) => {
  const count = typeof pages === 'number' && Number.isFinite(pages) && pages > 0 ? pages : 240;
  return Math.min(0.45, (count * 0.05 + 1) / 210);
};

export const bookCoverPalette = [
  { color: '#6D7657', label: 'Sálvia' }, { color: '#2E4057', label: 'Azul escuro' },
  { color: '#4F7480', label: 'Azul petróleo' }, { color: '#6A4D61', label: 'Ameixa' },
  { color: '#C58A3C', label: 'Ocre' }, { color: '#B95F3B', label: 'Terracota' },
];

export const spineMeetsResolution = (width: number, height: number) =>
  height >= 1600 && width >= 150;
