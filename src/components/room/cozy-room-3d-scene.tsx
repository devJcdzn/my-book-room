import { DECOR_ASSETS } from './room-decor-assets';
import { freeShelfSpans, roomSupportSurfaces, supportedRect, worldRoomPiece } from '@/src/types/room-supports';
import { applyWallFinish } from './wall-finish-material';
import { resolveCatalogCover } from '@/src/services/cover-quality';
import { resolveBookTexture } from '@/src/services/book-textures';
import { useLibraryStore } from '@/src/store/library-store';
import { createTexturedBook, loadTextureReliable, type BookTexturePool } from '@/src/components/textured-book-model';
import { bookThickness, type BookArtwork } from '@/src/types/book-artwork';
import type { SceneAmbience } from '@/src/types/ambience';
/* eslint-disable @typescript-eslint/no-require-imports */
import { COLLECTION_ASSETS } from '@/src/components/room/room-collection-assets';
import { Asset } from 'expo-asset';
import { AlphaType, ColorType, Skia, type SkImage } from '@shopify/react-native-skia';
import { File, Paths } from 'expo-file-system';
import { GLView, type ExpoWebGLRenderingContext } from 'expo-gl';
import { Renderer } from '@/src/components/three-gl';
import React, { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { AppState, Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import * as THREE from 'three';
import { parseRoomModel } from '@/src/components/room/parse-room-model';

import { getWallPalette, getFloorPalette } from '@/src/types/room-customization';
import { cacheAvatar } from '@/src/services/profile-avatar';
import { ROOM_PHOTOS_BUCKET } from '@/src/services/room-photos';
import { supabase } from '@/src/services/supabase';
import { DESK_BOOK_OFFSETS, ROOM_DESK_SCALE, roomDeskHeight, roomFurnitureScale, roomPlantScale, getRugVariant, pieceBounds, roomFloorLift, roomWallHeight, type RoomLayout, type RoomPiece } from '@/src/types/room-layout';

const HEIGHT_UNIT = Math.sqrt(2 / 3);
const SRGB_ENCODING = (THREE as typeof THREE & { sRGBEncoding: number }).sRGBEncoding;
const MODEL_ASSETS = {
  desk: require('@/output/room-3d-prototype/glb/mesa.glb'),
  seat: require('@/output/room-3d-prototype/glb/cadeira.glb'),
  ...COLLECTION_ASSETS,
  ...DECOR_ASSETS,
  bookcase: require('@/output/room-3d-prototype/glb/estante.glb'),
  book: require('@/output/room-3d-prototype/glb/livro.glb'),
  openBook: require('@/output/room-3d-prototype/glb/livro-aberto.glb'),
  lamp: require('@/output/room-3d-prototype/glb/luminaria.glb'),
  pillow: require('@/output/room-3d-prototype/glb/almofada.glb'),
  plant: require('@/output/room-3d-prototype/glb/planta.glb'),
  frame: require('@/output/room-3d-prototype/glb/quadro.glb'),
  poster: require('@/output/room-collections/poster.glb'),
  rug: require('@/output/room-3d-prototype/glb/tapete.glb'),
  floor: require('@/output/room-3d-prototype/glb/piso.glb'),
  leftWall: require('@/output/room-3d-prototype/glb/parede-esquerda.glb'),
  backWall: require('@/output/room-3d-prototype/glb/parede-direita.glb'),
} as const;

type ModelKey = keyof typeof MODEL_ASSETS;
type RoomBook = { id: string; status: string; currentPage?: number; coverColor: string; coverUrl?: string; artwork?: BookArtwork; totalPages?: number; title?: string; author?: string; publisher?: string };
export type RoomHit = { pieceId: string; category: RoomPiece['category']; bookId?: string };
export type CozyRoom3DHandle = { orbit: () => void; celebrateReading: () => void; snapshot: (framing: Pick<Props, 'width' | 'height' | 'tile' | 'originY' | 'isLampOn'>, ambience?: SceneAmbience) => SkImage; hitTest: (x: number, y: number, width: number, height: number) => RoomHit | null };

export type RoomModelCache = Map<number, Promise<THREE.Group>>;

type Props = {
  modelCache: RoomModelCache;
  visiting?: boolean;
  layout: RoomLayout;
  books: RoomBook[];
  deskBookIds: string[];
  referenceBookId?: string;
  timerBookId?: string;
  width: number;
  height: number;
  originY: number;
  tile: number;
  orbitAngle: React.RefObject<number>;
  isNight: boolean;
  isSunset: boolean;
  isLampOn: boolean;
  isActive: boolean;
  reduceMotion: boolean;
  wallPaletteId: string;
  floorPaletteId: string;
  rugPaletteId: string;
  bookcasePaletteId: string;
  windowStyleId: string;
  photoUris?: Record<string, string>;
  onReady: () => void;
  onError: () => void;
  style?: StyleProp<ViewStyle>;
};

type TextureEntry = { texture?: THREE.Texture; listeners: Set<(texture: THREE.Texture) => void> };
type Runtime = {
  gl: ExpoWebGLRenderingContext;
  renderer: Renderer;
  scene: THREE.Scene;
  camera: THREE.OrthographicCamera;
  cameraRotation?: number;
  cameraTarget: THREE.Vector3;
  modelSources: Map<ModelKey, THREE.Group>;
  shell: THREE.Group;
  pieces: THREE.Group;
  roots: Map<string, THREE.Group>;
  framePlanes: Map<string, THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>>;
  books: Map<string, THREE.Group>;
  bookTextures: BookTexturePool;
  pendingFrame?: number;
  textures: Map<string, TextureEntry>;
  textureCopies: Set<THREE.Texture>;
  raycaster: THREE.Raycaster;
  pointer: THREE.Vector2;
  fillLight: THREE.HemisphereLight;
  keyLight: THREE.DirectionalLight;
  lampLight?: THREE.PointLight;
  render: (mode?: 'orbit') => void;
  requestRender: () => void;
};

const MODEL_BY_CATEGORY: Partial<Record<RoomPiece['category'], ModelKey>> = {
  desk: 'desk', seat: 'seat', bookcase: 'bookcase', lamp: 'lamp', frame: 'frame', poster: 'poster', rug: 'rug', plant: 'plant', pillow: 'pillow',
};

function pieceModelKey(piece: RoomPiece): ModelKey | undefined {
  const rug = piece.category === 'rug' ? getRugVariant(piece.modelId) : undefined;
  if (rug && ['observatory', 'teahouse'].includes(rug.theme.id)) return piece.modelId as ModelKey;
  if (rug) return rug.shape === 'rectangle'
    ? (rug.theme.id === 'isometric' ? 'rug' : 'botanic-rug')
    : `library-${rug.shape}-rug`;
  return (piece.modelId in COLLECTION_ASSETS || piece.modelId in DECOR_ASSETS) ? piece.modelId as ModelKey : MODEL_BY_CATEGORY[piece.category];
}

function loadModel(source: number, cache: RoomModelCache): Promise<THREE.Group> {
  const cached = cache.get(source);
  if (cached) return cached;
  const model = (async () => {
    const asset = Asset.fromModule(source);
    await asset.downloadAsync();
    if (!asset.localUri) throw new Error('Não foi possível baixar um modelo do quarto.');
    const buffer = await new File(asset.localUri).arrayBuffer();
    const gltf = await parseRoomModel(buffer);
    if (!gltf.scene) throw new Error(`O arquivo ${asset.name} não contém uma cena GLB.`);
    return gltf.scene;
  })().catch(error => {
    cache.delete(source);
    throw error;
  });
  cache.set(source, model);
  return model;
}

function cloneModel(source: THREE.Group) {
  const clone = source.clone(true);
  clone.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || !object.material) return;
    const cloneMaterial = (material: THREE.Material) => {
      if (material.name.split('.')[0] === 'cozy_outline' && material instanceof THREE.MeshStandardMaterial) {
        // Ink contours keep their color instead of receiving the lamp's lighting.
        const outline = new THREE.MeshBasicMaterial({ color: material.color, side: material.side });
        outline.name = material.name;
        return outline;
      }
      return material.clone();
    };
    object.material = Array.isArray(object.material)
      ? object.material.map(cloneMaterial)
      : cloneMaterial(object.material);
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (material instanceof THREE.MeshStandardMaterial) material.userData.originalColor = material.color.toArray();
    }
  });
  return clone;
}

function getSourceModel(runtime: Runtime, key: ModelKey) {
  const model = runtime.modelSources.get(key);
  if (!model) throw new Error(`O modelo 3D "${key}" não foi carregado.`);
  return model;
}

function setSRGBEncoding(texture: THREE.Texture) {
  (texture as THREE.Texture & { encoding: number }).encoding = SRGB_ENCODING;
}

function shade(color: string, night: boolean, factor = 0.54) {
  const result = new THREE.Color(color).convertSRGBToLinear();
  if (night) result.multiplyScalar(Math.max(0.7, factor));
  return result;
}

function setMaterialColor(material: THREE.Material, color: string, night: boolean, factor?: number) {
  const candidate = material as THREE.MeshStandardMaterial;
  if ('color' in candidate && candidate.color instanceof THREE.Color) candidate.color.copy(shade(color, night, factor));
}

function markInteractive(root: THREE.Object3D, piece: RoomPiece) {
  root.userData.pieceId = piece.id;
  root.userData.category = piece.category;
  root.traverse((child) => {
    child.userData.pieceId = piece.id;
    child.userData.category = piece.category;
  });
}

function disposeRoot(root: THREE.Group) {
  root.parent?.remove(root);
  if (root.userData.disposeTexturedBook) { root.userData.disposeTexturedBook(); return; }
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.userData.insetFrameGeometry?.dispose();
    if (object.userData.ownedFrameGeometry) object.geometry.dispose();
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    materials.forEach((material) => {
      const map = (material as THREE.MeshStandardMaterial).map;
      if (map && map !== contactShadowTexture) map.dispose();
      material.dispose();
    });
  });
}

function addBoxOutline(mesh: THREE.Mesh, thickness = 0.012) {
  const geometry = mesh.geometry.clone();
  const positions = geometry.getAttribute('position');
  for (let i = 0; i < positions.count; i++) {
    positions.setXYZ(i,
      positions.getX(i) + Math.sign(positions.getX(i)) * thickness,
      positions.getY(i) + Math.sign(positions.getY(i)) * thickness,
      positions.getZ(i) + Math.sign(positions.getZ(i)) * thickness);
  }
  const outline = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ color: new THREE.Color('#3C2B22').convertSRGBToLinear(), side: THREE.BackSide }));
  outline.name = 'cozy-box-outline';
  outline.userData.ownedFrameGeometry = true;
  mesh.add(outline);
}

function addFrameRing(parent: THREE.Group, width: number, height: number, openingWidth: number, openingHeight: number, depth: number, material: THREE.Material, thickness: number) {
  const geometry = (w: number, h: number, innerW: number, innerH: number, d: number) => {
    const shape = new THREE.Shape();
    shape.moveTo(-w/2, -h/2); shape.lineTo(w/2, -h/2);
    shape.lineTo(w/2, h/2); shape.lineTo(-w/2, h/2); shape.closePath();
    const hole = new THREE.Path();
    hole.moveTo(-innerW/2, -innerH/2); hole.lineTo(-innerW/2, innerH/2);
    hole.lineTo(innerW/2, innerH/2); hole.lineTo(innerW/2, -innerH/2); hole.closePath();
    shape.holes.push(hole);
    return new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false, steps: 1, curveSegments: 1 });
  };
  const frame = new THREE.Mesh(geometry(width, height, openingWidth, openingHeight, depth), material);
  const outline = new THREE.Mesh(geometry(width+thickness*2, height+thickness*2, openingWidth-thickness*2, openingHeight-thickness*2, depth+thickness*2),
    new THREE.MeshBasicMaterial({ color: new THREE.Color('#3C2B22').convertSRGBToLinear(), side: THREE.BackSide }));
  outline.position.z = -thickness;
  frame.userData.ownedFrameGeometry = outline.userData.ownedFrameGeometry = true;
  frame.add(outline);
  parent.add(frame);
  return frame;
}

function addWindow() {
  const windowStyle = { frameColor: '#E7AE69', mullionColor: '#E7AE69' };
  const root = new THREE.Group();
  root.name = 'janela-cozy';
  const frame = new THREE.MeshStandardMaterial({ color: windowStyle.frameColor, roughness: 0.78 });
  const glass = new THREE.MeshStandardMaterial({ color: '#A8C7C3', roughness: 0.28, metalness: 0.04 });
  const mullion = new THREE.MeshStandardMaterial({ color: windowStyle.mullionColor, roughness: 0.8 });
  frame.name = 'window_frame';
  glass.name = 'window_glass';
  mullion.name = 'window_mullion';
  const addBox = (name: string, size: [number, number, number], position: [number, number, number], material: THREE.Material) => {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), material.clone());
    mesh.name = name;
    mesh.position.set(...position);
    mesh.userData.ownedFrameGeometry = true;
    if (!name.startsWith('glass')) addBoxOutline(mesh, 0.022);
    root.add(mesh);
  };

  addBox('glass-left', [0.88, 1.72, 0.045], [-0.47, 1, 0], glass);
  addBox('glass-right', [0.88, 1.72, 0.045], [0.47, 1, 0], glass);
  const surround = addFrameRing(root, 2, 1.96, 1.76, 1.72, 0.13, frame, 0.022);
  surround.position.set(0, 1, -0.025);
  addBox('mullion-center', [0.07, 1.72, 0.15], [0, 1, 0.06], mullion);
  addBox('sill', [2.12, 0.1, 0.22], [0, 0.015, 0.07], frame);
  root.userData.windowFrameColor = windowStyle.frameColor;
  root.userData.windowMullionColor = windowStyle.mullionColor;
  return root;
}

function addFrameSurface(root: THREE.Group) {
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.582, 0.782 * HEIGHT_UNIT),
    new THREE.MeshStandardMaterial({ color: '#FFFFFF', roughness: 1, metalness: 0 }),
  );
  // Keep the outer outline, but remove the raised abstract-art outlines for photos.
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object.name !== 'quadro_outline') return;
    const geometry = object.geometry;
    const positions = geometry.getAttribute('position');
    const indices = geometry.index;
    const retained: number[] = [];
    for (let i = 0; i < (indices?.count ?? positions.count); i += 3) {
      const triangle = [0, 1, 2].map(offset => indices ? indices.getX(i + offset) : i + offset);
      const inside = triangle.every(vertex => Math.abs(positions.getX(vertex)) < 0.275 &&
        positions.getY(vertex) > 0.05 * HEIGHT_UNIT && positions.getY(vertex) < 0.8 * HEIGHT_UNIT);
      if (!inside) retained.push(...triangle);
    }
    const inset = geometry.clone();
    inset.setIndex(retained);
    object.userData.originalFrameGeometry = geometry;
    object.userData.insetFrameGeometry = inset;
  });
  const rim = new THREE.Group();
  rim.name = 'photo-inset-rim';
  let wood: THREE.Material | undefined;
  root.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    wood ??= materials.find(material => ['cozy_wood', 'atelier_wood', 'teahouse_wood'].includes(material.name.split('.')[0]));
  });
  const rimMaterial = wood?.clone() ?? new THREE.MeshStandardMaterial({ color: '#E7AE69', roughness: 1 });
  // Four raised rails surround the recessed print; the opening overlaps its edges.
  const innerWidth = 0.58;
  const innerHeight = 0.78 * HEIGHT_UNIT;
  const outerWidth = 0.65;
  const outerHeight = 0.85 * HEIGHT_UNIT;
  const surround = addFrameRing(rim, outerWidth, outerHeight, innerWidth, innerHeight, 0.065, rimMaterial, 0.012);
  surround.position.set(0, outerHeight / 2, 0.025);
  rim.visible = false;
  root.add(rim);
  plane.name = 'frame-photo-surface';
  // Match the paper inset in quadro.glb, including its compressed vertical scale.
  plane.position.set(0, 0.425 * HEIGHT_UNIT, 0.0415);
  root.add(plane);
  return plane as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>;
}

function cacheTexture(runtime: Runtime, uri: string, onLoad: (texture: THREE.Texture) => void) {
  const existing = runtime.textures.get(uri);
  if (existing) {
    if (existing.texture) onLoad(existing.texture);
    else existing.listeners.add(onLoad);
    return;
  }

  const entry: TextureEntry = { listeners: new Set([onLoad]) };
  runtime.textures.set(uri, entry);
  void resolveCatalogCover(uri, 'detail', () => runtime.textures.get(uri) !== entry)
    .then(async source => (source && source !== uri ? await loadTextureReliable(source) : undefined) ?? loadTextureReliable(uri))
    .then(texture => {
      if (!texture) {
        runtime.textures.delete(uri);
        entry.listeners.clear();
        return;
      }
      if (runtime.textures.get(uri) !== entry) {
        texture.dispose();
        return;
      }
      entry.texture = texture;
      setSRGBEncoding(texture);
      for (const listener of entry.listeners) listener(texture);
      entry.listeners.clear();
      runtime.requestRender();
    }, () => {
      runtime.textures.delete(uri);
      entry.listeners.clear();
    });
}

function cropTexture(texture: THREE.Texture, targetRatio: number) {
  const image = texture.image as { width?: number; height?: number } | undefined;
  const width = image?.width ?? 0;
  const height = image?.height ?? 0;
  if (!width || !height || !targetRatio) return;
  const sourceRatio = width / height;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  if (sourceRatio > targetRatio) {
    texture.repeat.set(targetRatio / sourceRatio, 1);
    texture.offset.set((1 - texture.repeat.x) / 2, 0);
  } else {
    texture.repeat.set(1, sourceRatio / targetRatio);
    texture.offset.set(0, (1 - texture.repeat.y) / 2);
  }
  texture.needsUpdate = true;
}

function setFrameImage(runtime: Runtime, plane: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>, source: string | undefined, fallbackColor?: string) {
  const frameScale = plane.parent?.scale;
  const targetRatio = plane.geometry.parameters.width * (frameScale?.x ?? 1) /
    (plane.geometry.parameters.height * (frameScale?.y ?? 1) / HEIGHT_UNIT);
  const key = `${source ?? ''}:${fallbackColor}:${targetRatio}`;
  if (plane.userData.contentKey === key) return;
  plane.userData.contentKey = key;
  plane.visible = Boolean(source || fallbackColor);
  plane.parent?.traverse((object) => {
    if (object.name === 'photo-inset-rim') object.visible = plane.visible;
    if (!(object instanceof THREE.Mesh) || object === plane) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (material.name === 'art_terracotta' || material.name === 'cozy_leaf') material.visible = !plane.visible;
    }
    if (object.userData.insetFrameGeometry) {
      object.geometry = plane.visible ? object.userData.insetFrameGeometry : object.userData.originalFrameGeometry;
    }
  });
  if (plane.material.map) {
    runtime.textureCopies.delete(plane.material.map);
    plane.material.map.dispose();
  }
  plane.material.map = null;
  if (plane.userData.poster) plane.scale.set(1, 1, 1);
  plane.material.color.set(fallbackColor ?? '#FFFFFF').convertSRGBToLinear();
  plane.material.needsUpdate = true;
  if (!source) return;

  cacheTexture(runtime, source, (base) => {
    if (plane.parent === null || plane.userData.contentKey !== key) return;
    const texture = cloneRoomTexture(base);
    setSRGBEncoding(texture);
    cropTexture(texture, targetRatio);
    runtime.textureCopies.add(texture);
    plane.material.map = texture;
    plane.material.color.set('#FFFFFF');
    plane.material.needsUpdate = true;
  });
}

function cloneRoomTexture(base: THREE.Texture) {
  const texture = base.clone();
  texture.image = base.image;
  if ((base as THREE.Texture & { isDataTexture?: boolean }).isDataTexture) {
    (texture as THREE.Texture & { isDataTexture?: boolean }).isDataTexture = true;
  }
  return texture;
}


function updateCamera(runtime: Runtime, props: Props) {
  const ppu = props.tile / Math.SQRT2;
  const width = props.width / ppu;
  const height = props.height / ppu;
  const { camera, cameraTarget } = runtime;
  if (camera.right !== width / 2 || camera.top !== height / 2) {
    camera.left = -width / 2;
    camera.right = width / 2;
    camera.top = height / 2;
    camera.bottom = -height / 2;
    camera.updateProjectionMatrix();
  }

  const azimuth = Math.PI / 4 + props.orbitAngle.current;
  const cos = Math.cos(azimuth);
  const sin = Math.sin(azimuth);
  const elevation = Math.PI / 6;
  const offset = (props.originY - props.height / 2) / ppu;
  cameraTarget.set(-Math.sin(elevation) * cos, Math.cos(elevation), -Math.sin(elevation) * sin).multiplyScalar(offset);
  const radius = 24 * Math.cos(elevation);
  camera.position.set(radius * cos, 12, radius * sin).add(cameraTarget);
  camera.lookAt(cameraTarget);
  runtime.cameraRotation = props.orbitAngle.current;
}

function setupShell(runtime: Runtime, props: Props) {
  if (runtime.shell.userData.roomSize !== props.layout.roomSize) {
    for (const child of [...runtime.shell.children]) {
      if (child instanceof THREE.Group) disposeRoot(child);
      else runtime.shell.remove(child);
    }
    const floor = cloneModel(getSourceModel(runtime, 'floor'));
    const leftWall = cloneModel(getSourceModel(runtime, 'leftWall'));
    const backWall = cloneModel(getSourceModel(runtime, 'backWall'));
    const scale = props.layout.roomSize / 6;
    floor.scale.set(scale, 1, scale);
    leftWall.position.set(-props.layout.roomSize / 2, 0, 0);
    leftWall.rotation.y = Math.PI / 2;
    leftWall.scale.set(scale, roomWallHeight(props.layout.roomSize) / (3.2 * HEIGHT_UNIT), 1);
    backWall.position.set(0, 0, -props.layout.roomSize / 2);
    backWall.scale.set(scale, roomWallHeight(props.layout.roomSize) / (3.2 * HEIGHT_UNIT), 1);
    runtime.shell.add(floor, leftWall, backWall);
    runtime.shell.userData.roomSize = props.layout.roomSize;
  }
  const wall = getWallPalette(props.wallPaletteId);
  const floor = getFloorPalette(props.floorPaletteId);
  runtime.shell.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      const color = material.name === 'cozy_wall_left' ? wall.leftWallColor
        : material.name === 'cozy_wall_right' ? wall.backWallColor
        : material.name === 'cozy_floor' ? floor.plankColor
        : material.name === 'cozy_border' ? floor.baseColor : undefined;
      if (color) setMaterialColor(material, color, false);
      if (material instanceof THREE.MeshStandardMaterial && ['cozy_wall_left', 'cozy_wall_right'].includes(material.name)) {
        applyWallFinish(material, props.layout.wallFinish, props.layout.roomSize, roomWallHeight(props.layout.roomSize), props.isNight);
      }
    }
  });
}


// One small texture is shared by the live scene and the export render.
const contactShadowTexture = (() => {
  const size = 32;
  const pixels = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const radius = Math.hypot((x + 0.5) * 2 / size - 1, (y + 0.5) * 2 / size - 1);
      pixels[(y * size + x) * 4 + 3] = Math.round(255 * Math.max(0, 1 - radius ** 2) ** 2);
    }
  }
  const texture = new THREE.DataTexture(pixels, size, size);
  texture.magFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
})();

function addContactShadow(root: THREE.Group, piece: RoomPiece) {
  const { min, max } = pieceBounds(piece);
  const scale = roomFurnitureScale(piece);
  const material = new THREE.MeshBasicMaterial({
    map: contactShadowTexture, transparent: true, depthWrite: false,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(
    (max[0] - min[0] + 0.22) / scale, (max[2] - min[2] + 0.22) / scale,
  ), material);
  shadow.position.set((min[0] + max[0]) / (2 * scale), 0.006 / scale, (min[2] + max[2]) / (2 * scale));
  shadow.rotation.x = -Math.PI / 2;
  shadow.userData.ownedFrameGeometry = true;
  shadow.raycast = () => {};
  root.add(shadow);
  root.userData.contactShadow = shadow;
  if (piece.category !== 'desk' && piece.category !== 'seat') return;
  const feet = new THREE.Group();
  const footX = (max[0] - min[0]) * 0.39 / scale;
  const footZ = (max[2] - min[2]) * 0.37 / scale;
  const footGeometry = new THREE.PlaneGeometry(0.34 / scale, 0.32 / scale);
  const footMaterial = material.clone();
  for (const x of [-footX, footX]) {
    for (const z of [-footZ, footZ]) {
      const foot = new THREE.Mesh(footGeometry, footMaterial);
      foot.position.set(x, 0.008 / scale, z);
      foot.rotation.x = -Math.PI / 2;
      foot.raycast = () => {};
      if (feet.children.length === 0) foot.userData.ownedFrameGeometry = true;
      feet.add(foot);
    }
  }
  root.add(feet);
  root.userData.contactFeet = footMaterial;
}

function updateLampEffects(runtime: Runtime, props: Props) {
  const lamp = props.layout.pieces.find(piece => piece.category === 'lamp');
  const root = lamp ? runtime.roots.get(lamp.id) : undefined;
  if (root && runtime.lampLight?.parent !== root) {
    runtime.lampLight?.parent?.remove(runtime.lampLight);
    const light = new THREE.PointLight('#FFD6AA', 0, 5.5, 2);
    light.position.set(0, 2.23 * HEIGHT_UNIT, 0);
    root.add(light);
    runtime.lampLight = light;
  }
  if (root && runtime.lampLight) {
    runtime.lampLight.position.set(lamp?.modelId === 'observatory-lamp' ? 0.19 : 0,
      (lamp?.modelId === 'teahouse-lamp' ? 1.96 : 2.23) * HEIGHT_UNIT, 0);
  }
  root?.traverse(object => {
    if (!(object instanceof THREE.Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (!(material instanceof THREE.MeshStandardMaterial) || !material.name.startsWith('cozy_fabric') && !material.name.startsWith('botanic_fabric') && !material.name.startsWith('library_fabric') && !material.name.startsWith('atelier_fabric') && !material.name.startsWith('observatory_fabric') && !material.name.startsWith('teahouse_fabric')) continue;
      material.emissive.set('#FFE1B8').convertSRGBToLinear();
      material.emissiveIntensity = props.isLampOn ? (props.isNight ? 0.37 : props.isSunset ? 0.25 : 0.19) : 0;
    }
  });
  if (runtime.lampLight) {
    runtime.lampLight.distance = props.isNight ? 5.0 : 4.2;
    runtime.lampLight.decay = props.isNight ? 2 : 1.5;
    runtime.lampLight.intensity = root && props.isLampOn ? (props.isNight ? 1.20 : props.isSunset ? 0.51 : 0.30) : 0;
  }
}

function createOpenDeskBook(book: RoomBook) {
  const mesh = new THREE.Group();
  const depth = 0.35;
  const width = depth * (book.artwork?.aspect ?? 0.7);
  const thickness = Math.min(depth * (book.artwork?.thickness ?? bookThickness(book.totalPages)), 0.12);
  const progress = book.totalPages ? THREE.MathUtils.clamp((book.currentPage ?? 0) / book.totalPages, 0, 1) : 0.5;
  const cover = new THREE.MeshStandardMaterial({ color: book.coverColor, roughness: 0.9 });
  const paper = new THREE.MeshStandardMaterial({ color: '#F1E5D0', roughness: 1 });
  const ribbon = new THREE.MeshStandardMaterial({ color: '#A45842', roughness: 1 });
  const edges = new THREE.LineBasicMaterial({ color: '#BEB3A2', transparent: true, opacity: 0.42, depthWrite: false });
  const addLeaf = (side: number, span: number, base: number, height: number, length: number, material: THREE.Material) => {
    const shape = new THREE.Shape();
    const fold = Math.min(0.022, height * 0.65 + 0.005);
    shape.moveTo(0, base + height + fold);
    shape.quadraticCurveTo(span * 0.24, base + height + fold * 1.7, span, base + height);
    shape.lineTo(span, base);
    shape.quadraticCurveTo(span * 0.42, base, 0, base + fold * 0.4);
    shape.closePath();
    const geometry = new THREE.ExtrudeGeometry(shape, {
      depth: length - 0.004, steps: 1, curveSegments: 6,
      bevelEnabled: true, bevelThickness: 0.002, bevelSize: 0.002, bevelSegments: 1,
    });
    geometry.translate(0, 0, -(length - 0.004) / 2);
    const leaf = new THREE.Mesh(geometry, material);
    leaf.scale.x = side;
    mesh.add(leaf);
  };
  for (const side of [-1, 1]) {
    const pages = Math.max(0.003, thickness * (side < 0 ? progress : 1 - progress));
    addLeaf(side, width, 0.002, 0.003, depth, cover);
    addLeaf(side, width - 0.007, 0.008, pages, depth - 0.012, paper);
    const lines: number[] = [];
    const edgeX = (width - 0.0065) * side;
    const edgeZ = (depth - 0.011) / 2;
    const count = Math.min(4, Math.floor(pages / 0.006));
    for (let line = 1; line <= count; line++) {
      const y = 0.008 + pages * line / (count + 1);
      lines.push(edgeX, y, -edgeZ, edgeX, y, edgeZ);
      lines.push(side * 0.013, y + 0.002, edgeZ, edgeX, y, edgeZ);
    }
    if (lines.length) mesh.add(new THREE.LineSegments(new THREE.BufferGeometry().setAttribute(
      'position', new THREE.Float32BufferAttribute(lines, 3),
    ), edges));
  }
  if (book.totalPages) {
    const pages = Math.max(0.003, thickness * (progress < 0.5 ? 1 - progress : progress));
    const fold = Math.min(0.022, pages * 0.65 + 0.005);
    const x = (progress * 2 - 1) * 0.016;
    const y = 0.012 + pages + fold;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([
      x - 0.004, y, depth * 0.29, x + 0.004, y, depth * 0.29,
      x - 0.004, y - 0.003, depth * 0.49, x + 0.004, y - 0.003, depth * 0.49,
      x - 0.004, y - 0.016, depth * 0.58, x + 0.004, y - 0.016, depth * 0.58,
    ], 3));
    geometry.setIndex([0, 2, 1, 1, 2, 3, 2, 4, 3, 3, 4, 5]);
    geometry.computeVertexNormals();
    mesh.add(new THREE.Mesh(geometry, ribbon));
  }
  return {
    mesh,
    dispose: () => {
      mesh.traverse(part => { if (part instanceof THREE.Mesh || part instanceof THREE.LineSegments) part.geometry.dispose(); });
      cover.dispose();
      paper.dispose();
      ribbon.dispose();
      edges.dispose();
    },
  };
}

function updateBooks(runtime: Runtime, props: Props) {
  const placements = new Map<string, { book: RoomBook; parent: THREE.Group; position: [number, number, number]; standing: boolean; scale?: number; open?: boolean; lean?: number }>();
  const desk = props.layout.pieces.find((piece) => piece.category === 'desk');
  if (desk) {
    const top = roomDeskHeight(desk.modelId) * HEIGHT_UNIT;
    let stackHeight = 0;
    const ids = [...new Set([props.referenceBookId, ...props.deskBookIds])].slice(0, 3);
    const activeIndex = ids.indexOf(props.timerBookId);
    if (props.timerBookId && activeIndex > 0) ids.unshift(...ids.splice(activeIndex, 1));
    ids.forEach((id, index) => {
      const book = props.books.find(item => item.id === id && item.status === 'reading');
      const parent = runtime.roots.get(desk.id);
      if (!book || !parent) return;
      const open = id === props.timerBookId;
      const [x, z] = DESK_BOOK_OFFSETS[index];
      const width = 0.35 * (book.artwork?.aspect ?? 0.7);
      const thickness = 0.35 * (book.artwork?.thickness ?? bookThickness(book.totalPages));
      const tabletopWidth = 1.8;
      const scale = Math.min(1.6 / ROOM_DESK_SCALE, (tabletopWidth / 5) / width, 0.10 / thickness);
      if (props.layout.pieces.some(p => p.supportId === desk.id && p.supportSurfaceId === 'top' && (() => {
        const r = supportedRect(p); return x + width * scale / 2 > r.x0 && x - width * scale / 2 < r.x1 && z + .175 * scale > r.z0 && z - .175 * scale < r.z1;
      })())) return;
      placements.set(book.id, { book, parent, position: [x, top + stackHeight, z], standing: false, open, scale });
      if (index === 1) stackHeight = thickness * scale;
    });
  }
  const shelved = props.books.filter(book => !placements.has(book.id));
  const shelves = props.layout.pieces.filter((piece) => piece.category === 'bookcase' || piece.modelId === 'low-shelf-support');
  let shelfOffset = 0;
  shelves.forEach((shelf) => {
    const parent = runtime.roots.get(shelf.id);
    if (!parent) return;
    const levelOrder = shelf.modelId === 'low-shelf-support' ? [0, 1] : shelf.modelId === 'teahouse-bookcase' ? [1, 0] : [2, 1, 3, 0];
    const areas = roomSupportSurfaces(shelf).filter(area => area.books).sort((a, b) =>
      levelOrder.indexOf(Number(a.id.split('-')[1])) - levelOrder.indexOf(Number(b.id.split('-')[1])) || (b.x1-b.x0) - (a.x1-a.x0));
    for (const area of areas) {
      const base = area.height;
      const level = Number(area.id.split('-')[1]);
      const oldScale = shelf.modelId === 'teahouse-bookcase' ? (level === 1 ? .68 : .80) : shelf.modelId === 'observatory-bookcase' && level === 3 ? .63 : 1.16;
      const maxScale = Math.min(oldScale, area.clearance / .35);
      for (const [left, right] of freeShelfSpans(area, shelf.id, props.layout.pieces)) {
        const row: { book: RoomBook; scale: number; width: number; depth: number }[] = [];
        const gap = 0.022;
        let span = 0;
        while (shelfOffset < shelved.length) {
          const book = shelved[shelfOffset];
          const depth = 0.35 * (book.artwork?.aspect ?? 0.7);
          const thickness = 0.35 * (book.artwork?.thickness ?? bookThickness(book.totalPages));
          const scale = Math.min(maxScale, 0.38 / depth);
          const width = thickness * scale;
          const nextSpan = span + (row.length ? gap : 0) + width;
          if (nextSpan > right - left) break;
          row.push({ book, scale, width, depth: depth * scale });
          span = nextSpan;
          shelfOffset++;
        }
        let cursor = (left + right - span) / 2;
        for (const { book, scale, width, depth } of row) {
          placements.set(book.id, {
            book, parent, standing: true, scale,
            position: [cursor + width / 2, base + 0.175 * scale, area.z1 - depth / 2],
          });
          cursor += width + gap;
        }
      }
      if (shelfOffset >= shelved.length) break;
    }
  });

  for (const [id, root] of runtime.books) {
    if (placements.has(id)) continue;
    disposeRoot(root);
    runtime.books.delete(id);
  }
  for (const [id, placement] of placements) {
    if (!placement.parent) continue;
    let root = runtime.books.get(id);
    const artworkKey = JSON.stringify(placement.open
      ? [placement.book.coverColor, placement.book.totalPages, placement.book.currentPage, placement.book.artwork?.aspect, placement.book.artwork?.thickness]
      : [placement.book.artwork, placement.book.coverColor, placement.book.totalPages, placement.book.coverUrl, placement.book.title, placement.book.author, placement.book.publisher]);
    if (root && (root.userData.open !== Boolean(placement.open) || root.userData.artworkKey !== artworkKey)) {
      disposeRoot(root);
      runtime.books.delete(id);
      root = undefined;
    }
    if (!root) {
      root = new THREE.Group();
      root.userData.open = Boolean(placement.open);
      root.userData.artworkKey = artworkKey;
      const model = placement.open ? createOpenDeskBook(placement.book)
        : createTexturedBook(placement.book, runtime.bookTextures, runtime.requestRender);
      root.add(model.mesh);
      root.userData.disposeTexturedBook = model.dispose;
      root.userData.bookId = id;
      runtime.books.set(id, root);
      placement.parent.add(root);
    } else if (root.parent !== placement.parent) {
      placement.parent.add(root);
    }
    root.position.set(...placement.position);
    root.scale.setScalar(placement.scale ?? 1.6 / ROOM_DESK_SCALE);
    if (placement.standing) root.rotation.set(Math.PI / 2, Math.PI / 2, 0, 'YXZ');
    else root.rotation.set(0, 0, 0);
    if (placement.lean) root.rotateOnWorldAxis(new THREE.Vector3(0, 0, 1), placement.lean);
    root.traverse((object) => {
      object.userData.bookId = id;
      object.userData.pieceId = placement.parent.userData.pieceId;
      object.userData.category = placement.parent.userData.category;
    });
  }
}

function updateScene(runtime: Runtime, props: Props, present = true) {
  runtime.fillLight.intensity = props.isNight ? 0.25 : props.isSunset ? 0.39 : 0.74;
  runtime.keyLight.intensity = props.isNight ? 0.09 : props.isSunset ? 0.64 : 0.57;
  runtime.fillLight.color.set(props.isNight ? '#BBC5D6' : props.isSunset ? '#E1B5CE' : '#FFF9EC');
  runtime.fillLight.groundColor.set(props.isNight ? '#484351' : props.isSunset ? '#55436A' : '#6B5846');
  runtime.keyLight.color.set(props.isNight ? '#B8C0D0' : props.isSunset ? '#FF9B59' : '#FFF2D7');
  runtime.keyLight.position.set(-3, props.isSunset ? 3 : 8, 5);
  updateCamera(runtime, props);
  runtime.renderer.setViewport(0, 0, runtime.gl.drawingBufferWidth, runtime.gl.drawingBufferHeight);
  setupShell(runtime, props);

  const visible = new Set(props.layout.pieces.filter((piece) => piece.category !== 'cat').map((piece) => piece.id));
  for (const [id, root] of runtime.roots) {
    if (visible.has(id)) continue;
    disposeRoot(root);
    runtime.roots.delete(id);
    runtime.framePlanes.delete(id);
  }

  const pieces = [...props.layout.pieces].filter((piece) => piece.category !== 'cat');
  pieces.sort((a, b) => Number(a.surface === 'desk') - Number(b.surface === 'desk'));
  for (const piece of pieces) {
    const desiredModel = pieceModelKey(piece);
    // Keep the current window until its collection model is ready. A procedural
    // placeholder does not carry the collection's original material colors.
    if (piece.category === 'window' && desiredModel && !runtime.modelSources.has(desiredModel)) continue;
    const modelKey = desiredModel && runtime.modelSources.has(desiredModel) ? desiredModel : MODEL_BY_CATEGORY[piece.category];
    if (!modelKey && piece.category !== 'window') continue;
    let root = runtime.roots.get(piece.id);
    const proceduralWindow = piece.category === 'window' && !modelKey;
    const expectedModel = proceduralWindow ? 'procedural-window' : modelKey;
    if (root && root.userData.modelKey !== expectedModel) {
      disposeRoot(root);
      runtime.roots.delete(piece.id);
      runtime.framePlanes.delete(piece.id);
      root = undefined;
    }
    if (!root) {
      root = proceduralWindow ? addWindow() : cloneModel(getSourceModel(runtime, modelKey!));
      root.userData.modelKey = expectedModel;
      markInteractive(root, piece);
      runtime.roots.set(piece.id, root);
      if (piece.surface === 'floor' && ['desk', 'seat', 'bookcase', 'lamp', 'plant', 'pillow'].includes(piece.category)) {
        addContactShadow(root, piece);
      }
      if (piece.category === 'frame') runtime.framePlanes.set(piece.id, addFrameSurface(root));
      if (piece.category === 'poster') {
        const plane = new THREE.Mesh(new THREE.PlaneGeometry(0.6, 1.2 * HEIGHT_UNIT),
          new THREE.MeshStandardMaterial({ color: '#F6EEDC', roughness: 1, metalness: 0 }));
        plane.position.set(0, 0.6 * HEIGHT_UNIT, 0.008);
        plane.userData.poster = true;
        plane.userData.ownedFrameGeometry = true;
        root.add(plane);
        runtime.framePlanes.set(piece.id, plane);
      }
    }
    markInteractive(root, piece);
    const parent = piece.surface === 'desk'
      ? runtime.roots.get(props.layout.pieces.find((item) => item.category === 'desk')?.id ?? '') ?? runtime.pieces
      : runtime.pieces;
    if (root.parent !== parent) parent.add(root);
    if (piece.surface === 'desk') {
      const isDeskPlant = piece.category === 'plant';
      root.position.set(piece.position[0] / ROOM_DESK_SCALE, isDeskPlant ? roomDeskHeight(props.layout.pieces.find(item => item.category === "desk")?.modelId ?? "") * HEIGHT_UNIT : piece.position[1], piece.position[2] / ROOM_DESK_SCALE);
    } else {
      const world = worldRoomPiece(piece, props.layout.pieces);
      root.position.set(...world.position);
      if (!piece.supportId) root.position.y += roomFloorLift(props.layout.pieces, piece);
    }
    if (piece.category === 'poster') {
      // Thin paper sits against the wall face rather than at the frame's deeper inset.
      if (piece.surface === 'back-wall') root.position.z -= 0.055;
      else root.position.x -= 0.055;
    }
    root.rotation.set(0, worldRoomPiece(piece, props.layout.pieces).rotation, 0);
    if (piece.category === 'window') root.scale.set(proceduralWindow ? 0.7 : 1, proceduralWindow ? 0.6 * HEIGHT_UNIT : 1, 1);
    if (['desk', 'seat', 'pillow', 'bookcase', 'lamp', 'rug'].includes(piece.category)) root.scale.setScalar(roomFurnitureScale(piece));
    if (piece.category === 'plant') root.scale.setScalar(roomPlantScale(piece) / (piece.surface === 'desk' ? ROOM_DESK_SCALE : 1));
    const shadow = root.userData.contactShadow as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> | undefined;
    if (shadow) {
      shadow.material.opacity = piece.category === 'lamp' && props.isLampOn ? 0.25 : props.isNight ? 0.19 : 0.15;
      const feet = root.userData.contactFeet as THREE.MeshBasicMaterial | undefined;
      if (feet) feet.opacity = props.isNight && props.isLampOn ? 0.32 : 0.23;
      if (piece.category === 'plant') shadow.scale.setScalar(1 / roomPlantScale(piece));
    }
    if (piece.category === 'rug') {
      const variant = getRugVariant(piece.modelId);
      if (variant) root.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          const role = material.name.split('.')[0];
          if (variant.theme.id === 'teahouse' && material instanceof THREE.MeshStandardMaterial && (role === 'teahouse_wood' || (role === 'teahouse_fabric' && !piece.color))) {
            material.color.fromArray(material.userData.originalColor);
            continue;
          }
          if (['cozy_rug', 'botanic_sage', 'library_wine', 'observatory_clay', 'teahouse_fabric'].includes(role)) {
            setMaterialColor(material, piece.color ?? variant.theme.color, false);
            if (!piece.color && variant.theme.id === 'botanic') (material as THREE.MeshStandardMaterial).color.multiplyScalar(0.88);
          }
          if (['cozy_border', 'botanic_cream', 'library_parchment', 'teahouse_wood'].includes(role)) setMaterialColor(material, variant.theme.border, false);
        }
      });
    }
    if (piece.modelId === 'observatory-desk' || piece.modelId === 'observatory-seat') {
      root.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          if (['observatory_top', 'observatory_back'].includes(material.name.split('.')[0]) && material instanceof THREE.MeshStandardMaterial) {
            if (piece.category === 'seat' && piece.color) setMaterialColor(material, piece.color, false);
            else material.color.fromArray(material.userData.originalColor);
          }
        }
      });
    }
    if (['plant', 'desk', 'seat', 'bookcase', 'lamp'].includes(piece.category)) {
      root.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          const role = material.name.split('.')[0];
          const wood = role.includes('wood');
          const fabric = role.includes('fabric') || role === 'botanic_sage_seat' || (piece.category === 'seat' && role === 'teahouse_clay');
          if (piece.category === 'lamp' && fabric && material instanceof THREE.MeshStandardMaterial) {
            material.color.fromArray(material.userData.originalColor);
          }
          const tint = piece.category === 'plant' ? ['plant_pot', 'plant_clay', 'cozy_ceramic'].includes(role)
            : piece.category === 'desk' ? !piece.modelId.startsWith('observatory-') && wood
            : piece.category === 'seat' ? !piece.modelId.startsWith('observatory-') && fabric
            : piece.category === 'bookcase' ? wood
            : ['atelier_clay', 'observatory_clay'].includes(role);
          if (!tint || !(material instanceof THREE.MeshStandardMaterial)) continue;
          if (piece.color && !['desk', 'bookcase'].includes(piece.category)) setMaterialColor(material, piece.color, false);
          else material.color.fromArray(material.userData.originalColor);
        }
      });
    }
    if (piece.category === 'pillow') {
      root.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          if (piece.modelId === 'teahouse-pillow' && !piece.color && material instanceof THREE.MeshStandardMaterial) {
            material.color.fromArray(material.userData.originalColor);
            continue;
          }
          if (['cozy_cushion', 'botanic_cream', 'library_fabric', 'atelier_fabric', 'observatory_clay', 'teahouse_clay'].includes(material.name.split('.')[0])) setMaterialColor(material, piece.color ?? (piece.modelId.startsWith('teahouse-') ? '#8C9275' : piece.modelId.startsWith('observatory-') ? '#34465E' : piece.modelId.startsWith('atelier-') ? '#EEE1C9' : piece.modelId.startsWith('library-') ? '#D8C6A0' : piece.modelId.startsWith('botanic-') ? '#EBDDC1' : '#778DAF'), false);
        }
      });
    }
    if (piece.category === 'frame' || piece.category === 'window') {
      root.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) {
          if (['cozy_wood', 'window_frame', 'window_mullion', 'library_wood', 'atelier_wood', 'observatory_wood', 'teahouse_wood'].includes(material.name.split('.')[0])) {
            if (piece.modelId.startsWith('teahouse-') && !piece.color && material instanceof THREE.MeshStandardMaterial) {
              material.color.fromArray(material.userData.originalColor);
              continue;
            }
            setMaterialColor(material, piece.color ?? (piece.modelId.startsWith('teahouse-') ? '#9A734D' : piece.modelId.startsWith('observatory-') ? '#B89A61' : piece.modelId.startsWith('atelier-') ? '#C89E68' : piece.modelId === 'library-window' ? '#85603F' : '#E7AE69'), false);
          }
        }
      });
    }
    if (piece.category === 'frame' || piece.category === 'poster') {
      // Both formats share a generous width; portrait gains height rather than narrowing.
      if (piece.category === 'frame') root.scale.set(0.7 / 0.65, (piece.aspect === 'portrait' ? 0.97 : 0.7) / 0.85, 1);
      const plane = runtime.framePlanes.get(piece.id);
      if (plane) {
        const book = piece.category === 'poster' ? props.books.find((item) => item.id === piece.bookId && (props.visiting || item.status === 'completed')) : undefined;
        const photo = piece.photo?.source === 'none' ? undefined : props.photoUris?.[piece.id];
        const source = piece.bookId ? (book ? props.photoUris?.[piece.id] ?? book.coverUrl : undefined) : photo;
        const color = piece.bookId ? book?.coverColor ?? '#E9D2A8' : source ? '#F2E7D6' : undefined;
        plane.userData.bookId = piece.bookId && book ? book.id : undefined;
        setFrameImage(runtime, plane, source, color);
      }
    }
  }

  updateBooks(runtime, props);
  updateLampEffects(runtime, props);
  if (present) runtime.render();
}

function disposeRuntime(current: Runtime) {
  if (current.pendingFrame !== undefined) cancelAnimationFrame(current.pendingFrame);
  current.scene.traverse(object => {
    if (object instanceof THREE.Mesh) {
      object.userData.insetFrameGeometry?.dispose();
      if (object.userData.ownedFrameGeometry) object.geometry.dispose();
      if ((object.material as THREE.MeshBasicMaterial).map === contactShadowTexture) (object.material as THREE.Material).dispose();
    }
  });
  for (const root of current.books.values()) disposeRoot(root);
  current.renderer.dispose();
  for (const texture of current.textureCopies) texture.dispose();
  for (const entry of current.textures.values()) entry.texture?.dispose();
  current.textures.clear();
}

export const CozyRoom3DScene = forwardRef<CozyRoom3DHandle, Props>(function CozyRoom3DScene(props, ref) {
  const latest = useRef(props);
  const runtime = useRef<Runtime | null>(null);
  const interrupted = useRef(false);
  const [loaded, setLoaded] = useState(false);
  const loadingCollection = useRef(new Set<ModelKey>());
  const photoKey = useMemo(() => props.layout.pieces
    .filter((piece) => ['frame', 'poster'].includes(piece.category))
    .map(piece => {
      const cover = piece.bookId ? props.books.find(book => book.id === piece.bookId)?.artwork?.faces.cover : undefined;
      return JSON.stringify([piece.id, piece.photo, piece.photoUri, piece.bookId, cover]);
    }).join('|'), [props.layout.pieces, props.books]);
  const [photoUris, setPhotoUris] = useState<Record<string, string>>({});
  const resolvedProps = { ...props, photoUris };
  latest.current = resolvedProps;

  useEffect(() => {
    const current = runtime.current;
    if (!loaded || !current) return;
    const variants = new Set(props.layout.pieces.map(pieceModelKey).filter((key): key is ModelKey => Boolean(key)));
    for (const key of variants) {
      if (!(key in COLLECTION_ASSETS || key in DECOR_ASSETS) || current.modelSources.has(key) || loadingCollection.current.has(key)) continue;
      loadingCollection.current.add(key);
      void loadModel(MODEL_ASSETS[key], latest.current.modelCache).then(model => {
        if (runtime.current !== current) return;
        current.modelSources.set(key, model);
        updateScene(current, latest.current);
      }).catch(error => { console.error('Falha ao carregar modelo do catálogo:', error); })
        .finally(() => { loadingCollection.current.delete(key); });
    }
  }, [loaded, props.layout]);

  useEffect(() => {
    let active = true;
    const frames = latest.current.layout.pieces.filter(piece => ['frame', 'poster'].includes(piece.category));
    const local: Record<string, string> = {};
    const pending = frames.flatMap(piece => {
      if (piece.bookId) {
        const cover = latest.current.books.find(book => book.id === piece.bookId)?.artwork?.faces.cover;
        if (!cover) return [];
        const scope = useLibraryStore.persist.getOptions().name?.split('user:')[1] ?? 'guest';
        return [{ id: piece.id, load: () => resolveBookTexture(supabase, scope, cover) }];
      }
      const photo = piece.photo;
      if (photo?.source === 'none') return [];
      if (photo) return [{ id: piece.id, load: () => cacheAvatar(supabase, 'room', photo, ROOM_PHOTOS_BUCKET) }];
      const uri = piece.photoUri;
      if (!uri) return [];
      if (!uri.startsWith('file://')) { local[piece.id] = uri; return []; }
      const relative = uri.split('/Documents/')[1];
      const file = relative && !relative.split('/').includes('..')
        ? new File(Paths.document, relative) : new File(uri);
      if (file.exists) local[piece.id] = file.uri;
      return [];
    });
    setPhotoUris(current => Object.keys(current).length === Object.keys(local).length
      && Object.entries(local).every(([id, uri]) => current[id] === uri) ? current : local);
    if (!pending.length) return;
    for (const { id, load } of pending) {
      void load().then(uri => {
        if (active && uri) setPhotoUris(current => ({ ...current, [id]: uri }));
      }).catch(() => {
        // Keep the catalog image if a scan is no longer available.
      });
    }
    return () => { active = false; };
  }, [photoKey]);

  useImperativeHandle(ref, () => ({
    orbit() {
      const current = runtime.current;
      if (!current || current.cameraRotation === undefined || current.cameraRotation === latest.current.orbitAngle.current) return;
      updateCamera(current, latest.current);
      current.render('orbit');
    },
    snapshot(framing, ambience) {
      const scene = runtime.current;
      if (!scene || interrupted.current) throw new Error('A cena 3D ainda não está pronta.');
      const size = Math.min(1080, scene.gl.drawingBufferWidth, scene.gl.drawingBufferHeight);
      if (size < 1) throw new Error('A superfície da sala está indisponível.');
      const target = new THREE.WebGLRenderTarget(size, size);
      // Skia composes these bytes as display colors, just like the live framebuffer.
      setSRGBEncoding(target.texture);
      const pixels = new Uint8Array(size * size * 4);
      try {
        updateScene(scene, { ...latest.current, ...framing, orbitAngle: { current: 0 },
          isNight: ambience ? ambience === 'night' : latest.current.isNight,
          isSunset: ambience ? ambience === 'sunset' : latest.current.isSunset }, false);
        scene.renderer.setRenderTarget(target);
        scene.renderer.render(scene.scene, scene.camera);
        scene.renderer.readRenderTargetPixels(target, 0, 0, size, size, pixels);
      } finally {
        scene.renderer.setRenderTarget(null);
        target.dispose();
        updateScene(scene, latest.current);
      }

      const stride = size * 4;
      const row = new Uint8Array(stride);
      for (let y = 0; y < Math.floor(size / 2); y++) {
        const top = y * stride;
        const bottom = (size - 1 - y) * stride;
        row.set(pixels.subarray(top, top + stride));
        pixels.copyWithin(top, bottom, bottom + stride);
        pixels.set(row, bottom);
      }
      const image = Skia.Image.MakeImage(
        { width: size, height: size, colorType: ColorType.RGBA_8888, alphaType: AlphaType.Premul },
        Skia.Data.fromBytes(pixels), stride,
      );
      if (!image) throw new Error('Não foi possível compor a camada 3D.');
      return image;
    },
    celebrateReading() {
      const scene = runtime.current;
      const piece = latest.current.layout.pieces.find(item => item.category === 'plant' && item.surface === 'desk');
      const plant = piece && scene?.roots.get(piece.id);
      if (!scene || !piece || !plant || latest.current.reduceMotion) return;
      const scale = roomPlantScale(piece) / ROOM_DESK_SCALE;
      const started = Date.now();
      const grow = () => {
        if (runtime.current !== scene || scene.roots.get(piece.id) !== plant) return;
        const progress = Math.min(1, (Date.now() - started) / 900);
        plant.scale.set(scale, scale * (1 + Math.sin(progress * Math.PI) * 0.12), scale);
        scene.render();
        if (progress < 1) requestAnimationFrame(grow);
      };
      requestAnimationFrame(grow);
    },
    hitTest(x, y, width, height) {
      const scene = runtime.current;
      if (!scene || !width || !height) return null;
      scene.pointer.set((x / width) * 2 - 1, 1 - (y / height) * 2);
      scene.raycaster.setFromCamera(scene.pointer, scene.camera);
      const hits = scene.raycaster.intersectObjects(scene.pieces.children, true);
      const object = hits.find((hit) => typeof hit.object.userData.pieceId === 'string')?.object;
      if (!object) return null;
      return {
        pieceId: object.userData.pieceId as string,
        category: object.userData.category as RoomPiece['category'],
        bookId: typeof object.userData.bookId === 'string' ? object.userData.bookId : undefined,
      };
    },
  }), []);

  const onContextCreate = useCallback(async (gl: ExpoWebGLRenderingContext) => {
    if (runtime.current?.gl === gl) return;
    if (runtime.current) disposeRuntime(runtime.current);
    loadingCollection.current.clear();
    setLoaded(false);
    let created: Runtime | undefined;
    try {
      const renderer = new Renderer({ gl, alpha: true, antialias: true });
      (renderer as Renderer & { outputEncoding: number }).outputEncoding = SRGB_ENCODING;
      renderer.toneMapping = THREE.NoToneMapping;
      renderer.setClearColor('#000000', 0);
      const scene = new THREE.Scene();
      const fillLight = new THREE.HemisphereLight('#FFF9EC', '#6B5846', 0.48);
      scene.add(fillLight);
      const keyLight = new THREE.DirectionalLight('#FFF2D7', 0.22);
      keyLight.position.set(-3, 8, 5);
      scene.add(keyLight);
      const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 100);
      const shell = new THREE.Group();
      const pieces = new THREE.Group();
      scene.add(shell, pieces);
      let firstFramePresented = false;
      let failed = false;
      const nextRuntime: Runtime = {
        gl,
        renderer,
        scene,
        camera,
        cameraTarget: new THREE.Vector3(),
        fillLight,
        keyLight,
        modelSources: new Map(),
        shell,
        pieces,
        roots: new Map(),
        framePlanes: new Map(),
        books: new Map(),
        bookTextures: new Map(),
        textures: new Map(),
        textureCopies: new Set(),
        raycaster: new THREE.Raycaster(),
        pointer: new THREE.Vector2(),
        requestRender: () => {
          if (runtime.current !== nextRuntime || nextRuntime.pendingFrame !== undefined) return;
          nextRuntime.pendingFrame = requestAnimationFrame(() => {
            nextRuntime.pendingFrame = undefined;
            if (runtime.current === nextRuntime) nextRuntime.render();
          });
        },
        render: mode => {
          if (failed || interrupted.current || runtime.current !== nextRuntime) return;
          const cameraOnly = mode === 'orbit' && firstFramePresented && nextRuntime.pendingFrame === undefined;
          if (nextRuntime.pendingFrame !== undefined) {
            cancelAnimationFrame(nextRuntime.pendingFrame);
            nextRuntime.pendingFrame = undefined;
          }
          if (AppState.currentState === "inactive" || AppState.currentState === "background") return;
          // The camera is outside the scene graph. Reuse static world matrices only
          // for orbit frames, never for pending textures, edits, animations or captures.
          scene.matrixWorldAutoUpdate = !cameraOnly;
          try {
            renderer.render(scene, camera);
            gl.endFrameEXP();
          } catch (error) {
            failed = true;
            console.warn('Falha ao apresentar o quadro da sala:', error);
            latest.current.onError();
            return;
          } finally {
            scene.matrixWorldAutoUpdate = true;
          }
          if (!firstFramePresented) {
            firstFramePresented = true;
            latest.current.onReady();
          }
        },
      };
      created = nextRuntime;
      runtime.current = nextRuntime;
      const { modelCache, visiting, layout } = latest.current;
      // A visit has a fixed layout. Load its variants before presenting the first frame.
      const variants = new Set(['floor', 'leftWall', 'backWall', ...layout.pieces.map(pieceModelKey)]);
      await Promise.all((Object.keys(MODEL_ASSETS) as ModelKey[]).filter(key =>
        visiting ? variants.has(key) : !(key in COLLECTION_ASSETS) && !(key in DECOR_ASSETS)
      ).map(async key => {
        nextRuntime.modelSources.set(key, await loadModel(MODEL_ASSETS[key], modelCache));
      }));
      if (runtime.current !== created) return;
      setLoaded(true);
      if (!visiting) updateScene(created, latest.current);
    } catch (error) {
      if (created && runtime.current !== created) return;
      console.error('Falha ao iniciar a cena 3D do quarto:', error);
      latest.current.onError();
    }
  }, []);

  useEffect(() => {
    if (!loaded || !runtime.current) return;
    try {
      updateScene(runtime.current, latest.current);
    } catch (error) {
      console.error('Falha ao atualizar a cena 3D do quarto:', error);
      latest.current.onError();
    }
  }, [loaded, props.isActive, props.layout, props.books, props.deskBookIds, props.referenceBookId, props.timerBookId, props.width, props.height, props.originY, props.tile, props.isNight, props.isSunset, props.isLampOn, props.wallPaletteId, props.floorPaletteId, props.rugPaletteId, props.bookcasePaletteId, props.windowStyleId, photoUris]);

  useEffect(() => {
    // Queued frames can resume before React replaces this interrupted GL surface.
    const subscription = AppState.addEventListener('change', state => {
      if (Platform.OS === 'web' || (state !== 'inactive' && state !== 'background')) return;
      interrupted.current = true;
      const frame = runtime.current?.pendingFrame;
      if (frame !== undefined) cancelAnimationFrame(frame);
    });
    return () => {
      subscription.remove();
      const current = runtime.current;
      runtime.current = null;
      if (current) disposeRuntime(current);
    };
  }, []);

  return (
    <View pointerEvents="none" style={[styles.fill, props.style]}>
      <GLView
        onContextCreate={onContextCreate}
        style={styles.fill}
        msaaSamples={4}
      />
    </View>
  );
});

const styles = StyleSheet.create({ fill: StyleSheet.absoluteFill });
