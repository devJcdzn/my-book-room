import { extractDominantCoverColor } from '@/src/services/cover-color';
import { AlphaType, ColorType, matchFont, Skia } from '@shopify/react-native-skia';
import { TextureLoader } from 'expo-three';
import * as THREE from 'three';

import { resolveBookTexture } from '@/src/services/book-textures';
import { supabase } from '@/src/services/supabase';
import { useLibraryStore } from '@/src/store/library-store';
import { bookThickness, type BookArtwork } from '@/src/types/book-artwork';

export type TexturedBook = { coverColor: string; dominantCoverColor?: string; artwork?: BookArtwork; totalPages?: number; title?: string; author?: string; coverUrl?: string };

type Entry = { count: number; texture?: THREE.Texture; promise: Promise<THREE.Texture | undefined> };
export type BookTexturePool = Map<string, Entry>;

function acquireTexture(pool: BookTexturePool, key: string, resolve: () => Promise<string | undefined>) {
  const existing = pool.get(key);
  if (existing) { existing.count++; return { key, entry: existing }; }
  const entry: Entry = { count: 1, promise: Promise.resolve(undefined) };
  pool.set(key, entry);
  entry.promise = resolve()
    .then(uri => uri ? new TextureLoader().loadAsync(uri) : undefined)
    .then(texture => {
      if (!texture) return undefined;
      if (!entry.count) { texture.dispose(); return undefined; }
      (texture as unknown as THREE.Texture & { encoding: number }).encoding = (THREE as typeof THREE & { sRGBEncoding: number }).sRGBEncoding;
      entry.texture = texture;
      return texture;
    }).catch(() => undefined);
  return { key, entry };
}

function spineLabel(book: TexturedBook) {
  if (!book.title) return undefined;
  const width = 72;
  const height = 480;
  const surface = Skia.Surface.Make(width, height);
  if (!surface) return undefined;
  const canvas = surface.getCanvas();
  const paint = Skia.Paint();
  canvas.clear(Skia.Color(book.coverColor));
  const color = new THREE.Color(book.coverColor);
  paint.setColor(Skia.Color(color.r * 0.21 + color.g * 0.72 + color.b * 0.07 > 0.32 ? '#32251F' : '#FAF5EE'));
  canvas.translate(width, 0);
  canvas.rotate(90, 0, 0);
  const title = matchFont({ fontSize: 27, fontWeight: '600' });
  const author = matchFont({ fontSize: 17 });
  const draw = (value: string, y: number, font: typeof title) => {
    let text = value.trim();
    while (text.length > 1 && font.measureText(text).width > height - 28) text = text.slice(0, -2).trimEnd() + '…';
    canvas.drawText(text, 14, y, paint, font);
  };
  draw(book.title, book.author ? 31 : 45, title);
  if (book.author) draw(book.author, 57, author);
  const image = surface.makeImageSnapshot();
  const pixels = image.readPixels(0, 0, { width, height, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Opaque });
  image.dispose();
  surface.dispose();
  if (!(pixels instanceof Uint8Array)) return undefined;
  const texture = new THREE.DataTexture(new Uint8Array(pixels), width, height);
  texture.flipY = true;
  texture.needsUpdate = true;
  (texture as unknown as THREE.Texture & { encoding: number }).encoding = (THREE as typeof THREE & { sRGBEncoding: number }).sRGBEncoding;
  return texture;
}

export function createTexturedBook(book: TexturedBook, pool: BookTexturePool, onChange: () => void) {
  const depth = 0.35;
  const width = (book.artwork?.aspect ?? 0.7) * depth;
  const height = depth * bookThickness(book.totalPages);
  const board = Math.min(depth * 0.85 / 210, height * 0.18);
  const overhang = depth * 2.6 / 210;
  const blockHeight = height - 2 * board;
  const geometry = new THREE.BoxGeometry(width - overhang, blockHeight, depth - 2 * overhang);
  const uv = geometry.getAttribute('uv');
  // The portrait spine and fore edge run along the depth of the resting book.
  for (let index = 0; index < 8; index++) {
    const u = uv.getX(index);
    const v = uv.getY(index);
    uv.setXY(index, index < 4 ? 1 - v : v, index < 4 ? u : 1 - u);
  }
  // Map the portrait cut across the width of the two short page edges.
  for (let index = 16; index < 24; index++) {
    uv.setXY(index, uv.getY(index), index < 20 ? uv.getX(index) : 1 - uv.getX(index));
  }
  const baseColor = book.dominantCoverColor ?? book.coverColor;
  const pageColor = '#FFFDF7';
  const materials = [pageColor, baseColor, baseColor, baseColor, pageColor, pageColor]
    .map(color => new THREE.MeshStandardMaterial({ color, roughness: 0.9 }));
  // U runs across the thickness on all three exposed page edges.
  const pagePixels = new Uint8Array(256 * 4);
  for (let index = 0; index < 256; index++) {
    const shade = index % 16 === 0 ? 222 : index % 8 === 0 ? 237 : 255;
    pagePixels.set([shade, shade, shade, 255], index * 4);
  }
  const pageLines = new THREE.DataTexture(pagePixels, 256, 1);
  pageLines.generateMipmaps = true;
  pageLines.minFilter = THREE.LinearMipmapLinearFilter;
  pageLines.magFilter = THREE.LinearFilter;
  pageLines.needsUpdate = true;
  for (const index of [0, 4, 5]) materials[index].map = pageLines;
  const rim = new THREE.MeshStandardMaterial({ color: baseColor, roughness: 0.92 });
  const paper = new THREE.MeshStandardMaterial({ color: pageColor, roughness: 1 });
  const mesh = new THREE.Group();
  const block = new THREE.Mesh(geometry, [materials[0], paper, paper, paper, materials[4], materials[5]]);
  block.position.x = overhang / 2;
  mesh.add(block);

  const coverGeometry = new THREE.BoxGeometry(width, board, depth);
  const coverUv = coverGeometry.getAttribute('uv');
  // Orient the back artwork as seen from outside the closed book.
  for (let index = 12; index < 16; index++) {
    coverUv.setXY(index, 1 - coverUv.getX(index), 1 - coverUv.getY(index));
  }
  const front = new THREE.Mesh(coverGeometry, [rim, rim, materials[2], rim, rim, rim]);
  const back = new THREE.Mesh(coverGeometry, [rim, rim, rim, materials[3], rim, rim]);
  front.position.y = (height - board) / 2;
  back.position.y = -front.position.y;
  mesh.add(front, back);

  const spineGeometry = new THREE.BoxGeometry(overhang, blockHeight, depth);
  const spineUv = spineGeometry.getAttribute('uv');
  for (let index = 4; index < 8; index++) spineUv.setXY(index, uv.getX(index), uv.getY(index));
  const spine = new THREE.Mesh(spineGeometry, [rim, materials[1], rim, rim, rim, rim]);
  spine.position.x = (overhang - width) / 2;
  mesh.add(spine);
  mesh.position.y = height / 2;
  const acquired: { key: string; entry: Entry }[] = [];
  let disposed = false;
  let label: THREE.Texture | undefined;
  const applyFallbackColor = (color: string) => {
    for (const material of [materials[1], materials[2], materials[3]]) {
      if (!material.map || material.map === label) material.color.set(color);
    }
    rim.color.set(color).multiplyScalar(0.8);
    if (!book.artwork?.faces.spine) {
      label?.dispose();
      try { label = spineLabel({ ...book, coverColor: color }); } catch { label = undefined; }
      materials[1].map = label ?? null;
      if (label) materials[1].color.set('#FFFFFF');
      materials[1].needsUpdate = true;
    }
  };
  applyFallbackColor(baseColor);
  const scope = useLibraryStore.persist.getOptions().name?.split('user:')[1] ?? 'guest';
  const coverPhoto = book.artwork?.faces.cover;
  const coverSource = coverPhoto ? resolveBookTexture(supabase, scope, coverPhoto) : Promise.resolve(book.coverUrl);
  if (coverPhoto || book.coverUrl) {
    void coverSource.then(extractDominantCoverColor).then(color => {
      if (!color || disposed) return;
      applyFallbackColor(color);
      onChange();
    }).catch(() => undefined);
  }
  {
    for (const [face, index] of [['edge', 0], ['spine', 1], ['cover', 2], ['back', 3]] as const) {
      const photo = book.artwork?.faces[face];
      const catalog = face === 'cover' && book.coverUrl?.startsWith('https://') ? book.coverUrl : undefined;
      const texture = photo
        ? acquireTexture(pool, `${scope}:${photo.version}`, () => face === 'cover' ? coverSource : resolveBookTexture(supabase, scope, photo))
        : catalog ? acquireTexture(pool, catalog, async () => catalog) : undefined;
      if (!texture) continue;
      acquired.push(texture);
      void texture.entry.promise.then(map => {
        if (!map || disposed) return;
        for (const materialIndex of face === 'edge' ? [0, 4, 5] : [index]) {
          const material = materials[materialIndex];
          material.map = map;
          material.color.set('#FFFFFF');
          material.needsUpdate = true;
        }
        onChange();
      });
    }
  }
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    geometry.dispose();
    coverGeometry.dispose();
    spineGeometry.dispose();
    rim.dispose();
    paper.dispose();
    pageLines.dispose();
    label?.dispose();
    for (const material of materials) material.dispose();
    for (const { key, entry } of acquired) {
      if (--entry.count > 0) continue;
      pool.delete(key);
      entry.texture?.dispose();
    }
  };
  return { mesh, dispose };
}
