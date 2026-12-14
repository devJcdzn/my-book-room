import { resolveCatalogCover } from '@/src/services/cover-quality';
import { extractCoverPalette } from '@/src/services/cover-color';
import { AlphaType, ColorType, matchFont, PaintStyle, Skia } from '@shopify/react-native-skia';
import { Image as ExpoImage } from 'expo-image';
import { loadGLTexture } from '@/src/components/three-gl';
import * as THREE from 'three';

import { resolveBookTexture } from '@/src/services/book-textures';
import { supabase } from '@/src/services/supabase';
import { useLibraryStore } from '@/src/store/library-store';
import { bookThickness, type BookArtwork } from '@/src/types/book-artwork';

export type TexturedBook = { coverColor: string; dominantCoverColor?: string; artwork?: BookArtwork; totalPages?: number; title?: string; author?: string; publisher?: string; isbn?: string; coverUrl?: string };

type Entry = { count: number; texture?: THREE.Texture; promise: Promise<THREE.Texture | undefined> };
export type BookTexturePool = Map<string, Entry>;

const MAX_DECODED_TEXTURE_EDGE = 1024;

// Three accepts ordinary ArrayBuffers. Only copy pixels if the backing buffer is shared.
function texturePixels(pixels: Uint8Array) {
  return pixels.buffer instanceof ArrayBuffer
    ? new Uint8Array(pixels.buffer, pixels.byteOffset, pixels.byteLength)
    : new Uint8Array(pixels);
}

function normalizeLocalFileUri(path: string) {
  if (path.startsWith('file://') || path.startsWith('http://') || path.startsWith('https://') || path.startsWith('data:')) {
    return path;
  }
  return path.startsWith('/') ? `file://${path}` : path;
}

async function resolveLocalCachedUri(rawUri: string): Promise<string> {
  if (rawUri.startsWith('file://') || rawUri.startsWith('/')) {
    return normalizeLocalFileUri(rawUri);
  }
  if (!rawUri.startsWith('http://') && !rawUri.startsWith('https://')) {
    return rawUri;
  }
  try {
    let cached = await ExpoImage.getCachePathAsync(rawUri);
    if (!cached) {
      await ExpoImage.prefetch(rawUri, 'disk').catch(() => false);
      cached = await ExpoImage.getCachePathAsync(rawUri);
    }
    if (cached) return normalizeLocalFileUri(cached);
  } catch {
    // Fall back to direct URI loading if expo-image cache lookup is unavailable.
  }
  return rawUri;
}

async function decodeTextureWithSkia(uri: string): Promise<THREE.Texture | undefined> {
  try {
    const data = await Skia.Data.fromURI(uri);
    if (!data) return undefined;
    let decoded: ReturnType<typeof Skia.Image.MakeImageFromEncoded>;
    try {
      decoded = Skia.Image.MakeImageFromEncoded(data);
    } finally {
      data.dispose();
    }
    if (!decoded) return undefined;
    try {
      const srcWidth = decoded.width();
      const srcHeight = decoded.height();
      if (srcWidth <= 0 || srcHeight <= 0) return undefined;
      const scale = Math.min(1, MAX_DECODED_TEXTURE_EDGE / Math.max(srcWidth, srcHeight));
      const width = Math.max(1, Math.round(srcWidth * scale));
      const height = Math.max(1, Math.round(srcHeight * scale));
      const surface = Skia.Surface.Make(width, height);
      if (!surface) return undefined;
      try {
        const canvas = surface.getCanvas();
        const paint = Skia.Paint();
        canvas.drawImageRect(
          decoded,
          Skia.XYWHRect(0, 0, srcWidth, srcHeight),
          Skia.XYWHRect(0, 0, width, height),
          paint,
        );
        const snapshot = surface.makeImageSnapshot();
        const pixels = snapshot.readPixels(0, 0, {
          width,
          height,
          colorType: ColorType.RGBA_8888,
          alphaType: AlphaType.Opaque,
        });
        snapshot.dispose();
        if (!(pixels instanceof Uint8Array)) return undefined;
        const texture = new THREE.DataTexture(texturePixels(pixels), width, height);
        texture.magFilter = THREE.LinearFilter;
        texture.minFilter = THREE.LinearFilter;
        texture.flipY = true;
        texture.needsUpdate = true;
        return texture;
      } finally {
        surface.dispose();
      }
    } finally {
      decoded.dispose();
    }
  } catch {
    return undefined;
  }
}

export async function loadTextureReliable(rawUri: string): Promise<THREE.Texture | undefined> {
  const localUri = await resolveLocalCachedUri(rawUri);
  // Prefer Skia decode for local/cached files (handles WebP, HEIC, JPEG, PNG and extensionless cache files consistently)
  const skiaTexture = await decodeTextureWithSkia(localUri);
  if (skiaTexture) return skiaTexture;
  if (localUri !== rawUri) {
    const remoteSkia = await decodeTextureWithSkia(rawUri);
    if (remoteSkia) return remoteSkia;
  }
  try {
    return await loadGLTexture(localUri);
  } catch {
    if (localUri !== rawUri) {
      try {
        return await loadGLTexture(rawUri);
      } catch {
        return undefined;
      }
    }
    return undefined;
  }
}

function acquireTexture(pool: BookTexturePool, key: string, resolve: () => Promise<string | undefined>, fallback?: string) {
  const existing = pool.get(key);
  if (existing) { existing.count++; return { key, entry: existing }; }
  const entry: Entry = { count: 1, promise: Promise.resolve(undefined) };
  pool.set(key, entry);
  entry.promise = resolve()
    .then(async uri => {
      const texture = uri && await loadTextureReliable(uri);
      if (texture) return texture;
      return fallback && fallback !== uri ? loadTextureReliable(fallback) : undefined;
    })
    .then(texture => {
      if (!texture) return undefined;
      if (!entry.count) { texture.dispose(); return undefined; }
      (texture as unknown as THREE.Texture & { encoding: number }).encoding = (THREE as typeof THREE & { sRGBEncoding: number }).sRGBEncoding;
      entry.texture = texture;
      return texture;
    }).catch(() => undefined);
  return { key, entry };
}

function bookLabel(book: TexturedBook, face: 'cover' | 'spine' | 'back' | 'edge', accent?: string) {
  if (!book.title) return undefined;
  const spine = face === 'spine' || face === 'edge';
  const height = spine ? 1536 : 960;
  const ratio = book.artwork?.thickness ?? bookThickness(book.totalPages);
  const width = spine ? Math.max(48, Math.round(height * ratio)) : 672;
  const surface = Skia.Surface.Make(width, height);
  if (!surface) return undefined;
  const canvas = surface.getCanvas();
  const paint = Skia.Paint();
  canvas.clear(Skia.Color(book.coverColor));
  const color = new THREE.Color(book.coverColor).convertSRGBToLinear();
  const light = color.r * 0.21 + color.g * 0.72 + color.b * 0.07 > 0.32;
  const ink = Skia.Color(light ? '#211C18' : '#FAF5EE');
  const foil = Skia.Color(accent ?? (light ? '#74502C' : '#E9C788'));
  const vivid = Math.max(color.r, color.g, color.b) - Math.min(color.r, color.g, color.b) > 0.5;
  const bold = book.title === book.title.toUpperCase() || book.title.length > 44 || (vivid && !!accent);
  const display = (fontSize: number) => bold
    ? matchFont({ fontSize, fontWeight: '700' })
    : matchFont({ fontFamily: 'Playfair Display', fontSize, fontStyle: light && accent ? 'italic' : 'normal' });
  const imprint = book.publisher?.trim();
  paint.setColor(ink);
  if (face === 'edge') {
    // Printed fore edge. Keep the other two edges as unprinted paper.
    canvas.clear(Skia.Color('#EFE2C8'));
    paint.setColor(light ? ink : Skia.Color(book.coverColor));
    paint.setAlphaf(0.8);
    canvas.save();
    canvas.scale(width / 100, 1);
    for (let y = 192; y < height; y += 288) {
      const leaf = Skia.PathBuilder.Make();
      for (const side of [-1, 1]) {
        const tip = 50 + 34 * side;
        leaf.moveTo(50, y + 24);
        leaf.quadTo(tip, y + 6, tip, y - 44);
        leaf.quadTo(50, y - 22, 50, y + 24);
      }
      canvas.drawPath(leaf.detach(), paint);
      canvas.drawCircle(50, y - 46, 7, paint);
    }
    canvas.restore();
    for (let x = 0; x < width; x++) {
      paint.setAlphaf(0.09 + Math.sin(x * 2.3) * 0.07 + 0.5 * (2 * x / width - 1) ** 6);
      canvas.drawRect(Skia.XYWHRect(x, 0, 1, height), paint);
    }
  } else if (!spine) {
    // A clothbound edition when no photograph is available.
    const centered = (value: string, y: number, font: ReturnType<typeof matchFont>) => {
      let text = value.slice(0, 120);
      while (text.length > 1 && font.measureText(text).width > width - 140) text = text.slice(0, -2).trimEnd() + '…';
      canvas.drawText(text, (width - font.measureText(text).width) / 2, y, paint, font);
    };
    paint.setAlphaf(0.55);
    for (const inset of [42, 50]) {
      for (const x of [inset, width - inset]) canvas.drawLine(x, inset, x, height - inset, paint);
      for (const y of [inset, height - inset]) canvas.drawLine(inset, y, width - inset, y, paint);
    }
    paint.setAlphaf(1);
    if (face === 'back') {
      // A foil rosette and an edition mark, without inventing a blurb.
      paint.setStyle(PaintStyle.Stroke);
      paint.setStrokeWidth(2);
      paint.setColor(foil);
      canvas.save();
      canvas.translate(width / 2, 418);
      for (let i = 0; i < 16; i++) {
        canvas.rotate(22.5, 0, 0);
        canvas.drawCircle(0, -114, 76, paint);
      }
      canvas.restore();
      paint.setStyle(PaintStyle.Fill);
      paint.setColor(ink);
      centered(book.title, 698, display(36));
      if (book.author) centered(book.author, 745, matchFont({ fontSize: 26 }));
      if (imprint) centered(imprint, 822, matchFont({ fontSize: 25, fontWeight: '600' }));
      if (book.isbn) centered('ISBN ' + book.isbn, 862, matchFont({ fontSize: 21 }));
    } else {
      const font = display(book.title.length > 32 ? 49 : 64);
      const lines = [''];
      for (const word of book.title.trim().split(/\s+/)) {
        const last = lines.length - 1;
        const line = (lines[last] + ' ' + word).trim();
        if (lines[last] && font.measureText(line).width > width - 140) lines.push(word);
        else lines[last] = line;
      }
      if (lines.length > 6) lines[5] += '…';
      const count = Math.min(lines.length, 6);
      lines.slice(0, count).forEach((line, i) => centered(line, 430 + (i - (count - 1) / 2) * 78, font));
      if (book.author) centered(book.author, 808, matchFont({ fontSize: 32 }));
    }
    const ornament = Skia.PathBuilder.Make();
    ornament.moveTo(336, 136);
    ornament.quadTo(339, 162, 362, 166);
    ornament.quadTo(339, 170, 336, 196);
    ornament.quadTo(333, 170, 310, 166);
    ornament.quadTo(333, 162, 336, 136);
    canvas.drawPath(ornament.detach(), paint);
  } else {
    canvas.translate(width, 0);
    canvas.rotate(90, 0, 0);
    paint.setColor(foil);
    for (const x of [48, 63, height - 63, height - 48]) {
      canvas.drawRect(Skia.XYWHRect(x, 0, x % 2 ? 3 : 8, width), paint);
    }
    paint.setColor(ink);
    const line = (text: string, center: number, max: number, size: number, title = false) => {
      const font = title ? display(size) : matchFont({ fontSize: size, fontWeight: '600' });
      const length = font.measureText(text).width;
      if (length > max) font.setSize(Math.max(26, size * max * 0.96 / length));
      let value = text.slice(0, 110);
      while (value.length > 1 && font.measureText(value).width > max * 1.22) value = value.slice(0, -2).trimEnd() + '…';
      const { ascent, descent } = font.getMetrics();
      const measured = font.measureText(value).width;
      canvas.save();
      canvas.translate(center, (width - ascent - descent) / 2);
      canvas.scale(Math.min(1, max / measured), 1);
      canvas.drawText(value, -measured / 2, 0, paint, font);
      canvas.restore();
    };
    const author = book.author && book.author !== 'Autor desconhecido' ? book.author : undefined;
    const start = author ? 476 : 94;
    const end = imprint ? 1100 : height - 94;
    if (author) line(author, 262, 346, Math.min(44, width * 0.53));
    line(book.title, (start + end) / 2, end - start, Math.min(88, width * 0.68), true);
    if (imprint) line(imprint, 1290, 304, Math.min(36, width * 0.48));
    // A curved binding catches light along one fold.
    for (let i = 0; i < width; i++) {
      const t = i / width;
      paint.setColor(Skia.Color(t < 0.3 ? '#FFFFFF' : '#000000'));
      paint.setAlphaf(t < 0.3 ? 0.17 * Math.exp(-((t - 0.14) ** 2) / 0.006) : 0.34 * t ** 5);
      canvas.drawRect(Skia.XYWHRect(0, i, height, 1), paint);
    }
  }
  const image = surface.makeImageSnapshot();
  const pixels = image.readPixels(0, 0, { width, height, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Opaque });
  image.dispose();
  surface.dispose();
  if (!(pixels instanceof Uint8Array)) return undefined;
  const texture = new THREE.DataTexture(texturePixels(pixels), width, height);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.flipY = true;
  texture.needsUpdate = true;
  (texture as unknown as THREE.Texture & { encoding: number }).encoding = (THREE as typeof THREE & { sRGBEncoding: number }).sRGBEncoding;
  return texture;
}

export function createTexturedBook(book: TexturedBook, pool: BookTexturePool, onChange: () => void, preview = false,
  onPalette?: (base: string, accent?: string) => void) {
  const depth = 0.35;
  const width = (book.artwork?.aspect ?? 0.7) * depth;
  const thickness = book.artwork?.thickness;
  const height = depth * (thickness ?? bookThickness(book.totalPages));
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
  const pageColor = preview ? '#E7D9BE' : '#FFFDF7';
  const finish = (color: string, roughness: number) => preview
    ? new THREE.MeshLambertMaterial({ color })
    : new THREE.MeshStandardMaterial({ color, roughness });
  const materials = [pageColor, baseColor, baseColor, baseColor, pageColor, pageColor]
    .map(color => finish(color, 0.9));
  // U runs across the thickness on all three exposed page edges.
  const pagePixels = new Uint8Array(256 * 4);
  for (let index = 0; index < 256; index++) {
    const shade = index % 16 === 0 ? 222 : index % 8 === 0 ? 237 : 255;
    const grain = Math.sin(index * 17.3) * 12 + Math.sin(index * 0.73) * 7;
    const tone = preview ? 232 + grain - (index % 23 === 0 ? 47 : 0) - 74 * (index / 128 - 1) ** 6 : shade;
    pagePixels.set([tone, tone, tone, 255], index * 4);
  }
  const pageLines = new THREE.DataTexture(pagePixels, 256, 1);
  pageLines.generateMipmaps = true;
  pageLines.minFilter = THREE.LinearMipmapLinearFilter;
  pageLines.magFilter = THREE.LinearFilter;
  pageLines.needsUpdate = true;
  for (const index of [0, 4, 5]) materials[index].map = pageLines;
  const rim = finish(baseColor, 0.92);
  const paper = finish(pageColor, 1);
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
  const generated = new Map<number, THREE.Texture>();
  const catalogCoverUrl = book.coverUrl && /^(?:https?:\/\/|file:\/\/|\/)/i.test(book.coverUrl) ? book.coverUrl : undefined;
  const pendingPhotoFaces = new Set<'edge' | 'spine' | 'cover' | 'back'>();
  for (const face of ['edge', 'spine', 'cover', 'back'] as const) {
    if (book.artwork?.faces[face] || (face === 'cover' && catalogCoverUrl)) {
      pendingPhotoFaces.add(face);
    }
  }
  let bindingColor = baseColor;
  let bindingAccent: string | undefined;

  const applyBinding = (color: string, accent?: string) => {
    bindingColor = color;
    bindingAccent = accent;
    rim.color.set(color).multiplyScalar(0.8);
    if (preview) rim.color.convertSRGBToLinear();
    for (const [face, index] of [['spine', 1], ['cover', 2], ['back', 3], ['edge', 0]] as const) {
      const material = materials[index];
      if (material.map && material.map !== pageLines && material.map !== generated.get(index)) continue;
      if (face === 'edge' && !preview) continue;
      if (pendingPhotoFaces.has(face)) {
        material.color.set(color);
        continue;
      }
      if (!preview && book.artwork?.faces[face]) continue;
      material.color.set(color);
      if (!preview && face !== 'spine') continue;
      if (face === 'cover' && material.map) {
        material.color.set('#FFFFFF');
        continue;
      }
      const texture = bookLabel({ ...book, coverColor: color }, face, accent);
      if (!texture) continue;
      generated.get(index)?.dispose();
      generated.set(index, texture);
      material.map = texture;
      material.color.set('#FFFFFF');
      material.needsUpdate = true;
    }
    for (const index of [0, 4, 5]) {
      if (preview && materials[index].map === pageLines) {
        materials[index].color.set(pageColor).lerp(new THREE.Color(accent ?? color), 0.14);
      }
    }
  };
  applyBinding(baseColor);
  const scope = useLibraryStore.persist.getOptions().name?.split('user:')[1] ?? 'guest';
  const coverPhoto = book.artwork?.faces.cover;
  const catalogSource = () => resolveCatalogCover(catalogCoverUrl, preview ? 'detail' : 'thumbnail', () => disposed);
  const coverSource = coverPhoto
    ? resolveBookTexture(supabase, scope, coverPhoto).catch(() => undefined).then(uri => uri ?? catalogSource())
    : catalogSource();
  if (coverPhoto || catalogCoverUrl) {
    void coverSource.then(extractCoverPalette).then(palette => {
      if (!palette || disposed) return;
      onPalette?.(palette.base, palette.accent);
      applyBinding(palette.base, palette.accent);
      onChange();
    }).catch(() => undefined);
  }
  const faceLoadPromises: Promise<void>[] = [];
  {
    for (const [face, index] of [['edge', 0], ['spine', 1], ['cover', 2], ['back', 3]] as const) {
      const photo = book.artwork?.faces[face];
      const catalog = face === 'cover' ? catalogCoverUrl : undefined;
      const texture = photo
        ? acquireTexture(pool, `${scope}:${photo.version}`, () => face === 'cover' ? coverSource.then(uri => uri ?? catalog) : resolveBookTexture(supabase, scope, photo), catalog)
        : catalog ? acquireTexture(pool, catalog, () => coverSource, catalog) : undefined;
      if (!texture) continue;
      acquired.push(texture);
      const facePromise = texture.entry.promise.then(map => {
        if (disposed) return;
        pendingPhotoFaces.delete(face);
        if (!map) {
          // Only generate fallback binding on this face if the actual image truly failed to load
          applyBinding(bindingColor, bindingAccent);
          onChange();
          return;
        }
        for (const materialIndex of face === 'edge' ? [0, 4, 5] : [index]) {
          const material = materials[materialIndex];
          generated.get(materialIndex)?.dispose();
          generated.delete(materialIndex);
          material.map = map;
          material.color.set('#FFFFFF');
          material.needsUpdate = true;
        }
        onChange();
      });
      faceLoadPromises.push(facePromise);
    }
  }
  const ready = Promise.all(faceLoadPromises).then(() => undefined);
  const dispose = () => {
    if (disposed) return;
    disposed = true;
    geometry.dispose();
    coverGeometry.dispose();
    spineGeometry.dispose();
    rim.dispose();
    paper.dispose();
    pageLines.dispose();
    for (const texture of generated.values()) texture.dispose();
    for (const material of materials) material.dispose();
    for (const { key, entry } of acquired) {
      if (--entry.count > 0) continue;
      pool.delete(key);
      entry.texture?.dispose();
    }
  };
  return { mesh, dispose, ready };
}
