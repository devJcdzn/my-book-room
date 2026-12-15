import { RoomGarden } from './room-garden';
import { gardenInk, gardenPalettes } from './garden-palette';
import { useRoomPhase } from '@/src/hooks/use-room-phase';
import type { PublicSharedRoomSnapshot } from '@/src/services/shared-room-hub';
import type { Book } from '@/src/types/book';
import { ScreenBackButton } from '../screen-header';
import { freeShelfSpans, localSupportPosition, roomSupportSurfaces, validSupportedPiece, worldRoomPiece } from '@/src/types/room-supports';
import { extractDominantCoverColor } from '@/src/services/cover-color';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Canvas, Circle, Oval, ColorMatrix, Group, Image as SkiaImage, Path, RadialGradient, Rect, Skia, vec, useCanvasRef, useImage, type SkImage } from '@shopify/react-native-skia';
import { File, Paths } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import { useIsFocused } from 'expo-router/react-navigation';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AccessibilityInfo, AppState, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View, type LayoutChangeEvent } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { cancelAnimation, Easing, ReduceMotion, runOnJS, useAnimatedReaction, useAnimatedStyle, useDerivedValue, useFrameCallback, useSharedValue, withRepeat, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnUI } from 'react-native-worklets';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { accessibleRoomLayout, lockedCollection, useCollectionPurchases } from '@/src/services/collection-access';
import { IAP_ENABLED } from '@/src/config/features';
import { useAuth } from '@/src/providers/auth-provider';
import { RoomEditorPanel } from '@/src/components/room/room-editor-panel';
import { CozyRoom3DScene, type CozyRoom3DHandle, type RoomModelCache } from '@/src/components/room/cozy-room-3d-scene';
import { registerRoomSnapshotHandler, clearRoomSnapshotCache, ROOM_STORY_FRAME_COUNT } from '@/src/services/room-snapshot-service';
import { useRoomEditor } from '@/src/store/room-editor-store';
import { findNikoRoute, nikoTravelDuration, NIKO_CURIOUS_MS, NIKO_JUMP_MS, NIKO_REST_MS, NIKO_STEP_MS, NIKO_YAWN_MS } from "./niko-route";
import { getReadingTimerElapsedMs, useLibraryStore } from '@/src/store/library-store';
import { nooklyWordmark, radii } from '@/src/theme';
import { AMBIENCE_ICONS, AMBIENCE_LABELS, AMBIENCE_THEMES, resolveAmbience, type SceneAmbience } from '@/src/types/ambience';
import { gardenTransformAt, nextOrbitAngle, orbitOffset, projectRoomPoint, unprojectScreenDelta, unprojectWallDelta } from '@/src/types/isometric-projection';
import { roomPieceMoveStep, pieceBounds, roomFurnitureScale, roomFloorLift, roomWallHeight, transformRoomPoint, type RoomPiece } from '@/src/types/room-layout';

type SceneProps = {
  visit?: { room: PublicSharedRoomSnapshot; books: Book[]; onBack: () => void };
  onOpenBook: (bookId: string) => void;
  onOpenLibrary: () => void;
  onShare?: () => void;
  onOpenInsights?: () => void;
  isPro: boolean;
  posterBookId?: string;
  unlockedCollection?: string;
  onUnlockTargetHandled?: () => void;
  isCustomizing?: boolean;
  onCustomizingChange?: (value: boolean) => void;
  onCanvasReady?: () => void;
  onFurnitureReady?: () => void;
  onSceneError?: () => void;
  onSceneReady?: () => void;
  onSurfaceRecovery?: () => void;
  retryVersion?: number;
  readingCelebration?: number;
  fitBounds?: { top: number; bottom: number };
};

export { AMBIENCE_THEMES, resolveAmbience };

type Camera = { x: number; y: number; zoom: number; rotation: number };
type SceneState = {
  pieces: RoomPiece[];
  draft: boolean;
  width: number;
  height: number;
  originY: number;
  tile: number;
  camera: Camera;
  orbit?: SharedValue<number>;
  onOpenBook: (id: string) => void;
  onOpenLibrary: () => void;
  onPieceSelect: (id: string | null) => void;
  onPieceMove: (id: string, x: number, z: number, y?: number) => void;
  deskBookIds: string[];
  referenceBookId?: string;
  books: { id: string; status: string; coverColor: string; coverUrl?: string }[];
  catVariant: string;
  isLampOn: boolean;
  invalid: boolean;
};

const MAX_ZOOM = 4;
const DEFAULT_ZOOM = 1.1;
const MIN_ZOOM = 0.9;
const LAMP_DUST = [
  [-0.45, -0.19, 0.14], [0.42, -0.35, 0.08], [-0.27, -0.65, 0.25],
  [0.48, -0.72, -0.12], [0.16, -0.94, 0.31], [-0.41, -1.03, 0.12],
  [0.30, -0.52, -0.37],
] as const;

function polygon(points: { x: number; y: number }[]) {
  'worklet';
  const path = Skia.PathBuilder.Make();
  if (points.length) {
    path.moveTo(points[0].x, points[0].y);
    for (const point of points.slice(1)) path.lineTo(point.x, point.y);
    path.close();
  }
  return path.build();
}

function point(x: number, y: number, z: number, state: Pick<SceneState, 'width' | 'height' | 'originY' | 'tile' | 'camera'>) {
  return projectRoomPoint({ x, y, z }, state, state.tile, state.camera);
}

function LampDustParticle({
  base,
  orbit,
  phase,
  index,
  tile,
  night,
}: {
  base: { x: number; y: number; worldX: number; worldZ: number };
  orbit?: SharedValue<number>;
  phase: SharedValue<number>;
  index: number;
  tile: number;
  night: boolean;
}) {
  const drift = useDerivedValue(() => (phase.value / (2 * Math.PI) * (index % 2 + 1) + index * 0.37) % 1);
  const shift = useDerivedValue(() => orbitOffset(base.worldX, base.worldZ, tile, orbit?.get() ?? 0));
  const x = useDerivedValue(() => base.x + shift.get().x + Math.sin(drift.value * 2 * Math.PI + index) * tile * 0.055);
  const y = useDerivedValue(() => base.y + shift.get().y + (0.5 - drift.value) * tile * 0.28);
  const opacity = useDerivedValue(() => (night ? 0.43 : 0.30) * Math.sin(Math.PI * drift.value) ** 2);
  return (
    <Circle cx={x} cy={y} r={Math.max(0.65, tile * (index % 3 === 0 ? 0.015 : 0.010))} color={night ? "#FFE3AC" : "#AC7944"} opacity={opacity} />
  );
}

function LampAtmosphere({
  piece,
  state,
  night,
  animate,
}: {
  piece: RoomPiece;
  state: SceneState;
  night: boolean;
  animate: boolean;
}) {
  const phase = useSharedValue(0);
  const active = state.isLampOn;
  useEffect(() => {
    cancelAnimation(phase);
    if (active && animate) phase.value = withRepeat(withTiming(Math.PI * 2, { duration: 12000 }), -1, false);
    else phase.value = 0;
    return () => cancelAnimation(phase);
  }, [active, animate, phase]);

  const bulbHeight = piece.modelId === 'teahouse-lamp' ? 1.96 : 2.23;
  const bulbX = piece.modelId === 'observatory-lamp' ? 0.19 : 0;
  const lampScale = roomFurnitureScale(piece);
  const particlePoints = LAMP_DUST.map(([x, y, z]) =>
    transformPoint([bulbX * lampScale + x, (bulbHeight * lampScale + y) * Math.sqrt(2 / 3), z], piece, state));
  if (!active) return null;
  return <>
    {particlePoints.map((base, index) => <LampDustParticle key={index} orbit={state.orbit} base={base} phase={phase} index={index} tile={state.tile} night={night} />)}
  </>;
}

function transformPoint(pointValue: [number, number, number], piece: RoomPiece, state: SceneState) {
  const world = transformRoomPoint(pointValue, piece);
  return { ...point(world[0], world[1], world[2], state), worldX: world[0], worldZ: world[2] };
}

const CAT_CROPS = [[60, 80, 331, 258], [49, 70, 322, 258], [40, 77, 312, 258], [30, 77, 302, 258], [60, 55, 331, 232], [49, 50, 322, 234], [40, 50, 313, 234], [31, 54, 302, 234], [70, 18, 322, 271], [58, 16, 313, 271], [49, 18, 304, 271], [40, 19, 294, 271], [60, 0, 320, 202], [49, 0, 312, 201], [40, 0, 302, 202], [31, 0, 293, 202]];
function useSpriteOrbit(state: SceneState, x: number, z: number) {
  const { tile, orbit } = state;
  return useDerivedValue(() => {
    const shift = orbitOffset(x, z, tile, orbit?.get() ?? 0);
    return [{ translateX: shift.x }, { translateY: shift.y }];
  });
}

function CatSprite({ piece, state, catVariant, night, animate, exportPhase, atlas, fallback }: {
  piece: RoomPiece; state: SceneState; catVariant: string; night: boolean; animate: boolean;
  exportPhase?: number; atlas: SkImage | null; fallback: SkImage | null;
}) {
  const transform = useSpriteOrbit(state, piece.position[0], piece.position[2]);
  const { orbit } = state;
  const facing = piece.rotation;
  const spriteWidth = state.tile * state.camera.zoom * 0.40;
  const atlasHeight = atlas?.height() ?? 0;
  const cushion = state.pieces.find(item => item.category === "pillow");
  const height = 0.09 + (cushion ? roomFloorLift(state.pieces, cushion) : 0);
  const anchor = point(piece.position[0], height, piece.position[2], state);
  const quarter = useDerivedValue(() =>
    ((Math.round((facing + (orbit?.get() ?? 0)) / (Math.PI / 2)) % 4) + 4) % 4);
  const crop = useDerivedValue(() => {
    const row = quarter.get();
    const [x, y, right, bottom] = CAT_CROPS[row * 4];
    return { x, y: y + row * atlasHeight / 4, width: right - x, height: bottom - y };
  });
  const placement = useDerivedValue(() => {
    const rect = crop.get();
    const scale = spriteWidth / rect.width;
    return [
      { translateX: anchor.x - spriteWidth / 2 - rect.x * scale },
      { translateY: anchor.y - (rect.height * 0.96 + rect.y) * scale },
      { scale },
    ];
  });
  const head = useDerivedValue(() => [
    { translateX: anchor.x + spriteWidth * (quarter.get() % 2 === 0 ? -0.27 : 0.27) },
    { translateY: anchor.y - crop.get().height * spriteWidth / crop.get().width * 0.84 },
  ]);
  const phase = useSharedValue(0);
  useEffect(() => {
    cancelAnimation(phase);
    phase.set(0);
    if (animate) phase.set(withRepeat(withTiming(1, { duration: 4800 }), -1, false));
    return () => cancelAnimation(phase);
  }, [animate, phase]);
  const breathing = useDerivedValue(() => [{ scaleY: 1 + 0.055 * (1 - Math.cos((exportPhase ?? phase.value) * Math.PI * 2)) / 2 }]);
  const matrix = nikoCoatMatrix(catVariant, night);
  if (!atlas) {
    const [x, y, right, bottom] = CAT_CROPS[((Math.round(facing / (Math.PI / 2)) % 4 + 4) % 4) * 4];
    const fallbackHeight = spriteWidth * (bottom - y) / (right - x);
    return fallback ? (
      <Group transform={transform}>
        <SkiaImage image={fallback} x={anchor.x - spriteWidth / 2} y={anchor.y - fallbackHeight * 0.96}
          width={spriteWidth} height={fallbackHeight} fit="contain">
          <ColorMatrix matrix={matrix} />
        </SkiaImage>
      </Group>
    ) : null;
  }
  return <Group transform={transform}>
    <Oval x={anchor.x - state.tile * 0.19} y={anchor.y - state.tile * 0.045}
      width={state.tile * 0.38} height={state.tile * 0.09} color="#24180f32" />
    <Group origin={anchor} transform={breathing}>
      <Group transform={placement} clip={crop}>
        <SkiaImage image={atlas} x={0} y={0} width={atlas.width()} height={atlasHeight} fit="fill">
          <ColorMatrix matrix={matrix} />
        </SkiaImage>
      </Group>
    </Group>
    {animate && <Group transform={head}>
      {[0, 1, 2].map(index => <SleepZ key={index} phase={phase} index={index} x={0} y={0} tile={state.tile} night={night} />)}
    </Group>}
  </Group>;
}

function nikoBounds(pieces: RoomPiece[]) {
  // Model-space bounds measured from the desk meshes, before the display scale.
  const deskSupports: Record<string, [number, number, number, number, number]> = {
    'isometric-desk': [0.69, 0.81, 0.29, 0.41, 0.898],
    'atelier-desk': [0.69, 0.81, 0.29, 0.41, 0.898],
    'botanic-desk': [0.61, 0.73, 0.237, 0.403, 0.827],
    'library-desk': [0.62, 0.78, 0.26, 0.42, 0.817],
    'observatory-desk': [0.61, 0.81, 0.245, 0.355, 0.875],
    'teahouse-desk': [0.58, 0.72, 0, 0.36, 0.441],
  };
  return pieces.filter(piece => piece.surface === 'floor' && ['desk', 'seat', 'bookcase'].includes(piece.category))
    .flatMap(piece => {
      const { min, max } = pieceBounds(piece);
      const isDesk = piece.category === 'desk';
      const lift = roomFloorLift(pieces, piece);
      const top = max[1] * Math.sqrt(2 / 3) + lift;
      const bottom = isDesk ? top - 0.12 : lift;
      const bounds = [{ min: [min[0], bottom, min[2]], max: [max[0], top, max[2]] }];
      if (isDesk) {
        const [innerX, outerX, innerZ, outerZ, height] = deskSupports[piece.modelId] ?? deskSupports['isometric-desk'];
        const scale = roomFurnitureScale(piece);
        for (const xSign of [-1, 1]) {
          for (const zSign of innerZ ? [-1, 1] : [1]) {
            const x = [innerX * xSign, outerX * xSign].sort((a, b) => a - b);
            const z = innerZ ? [innerZ * zSign, outerZ * zSign].sort((a, b) => a - b) : [-outerZ, outerZ];
            bounds.push({ min: [x[0] * scale, lift, z[0] * scale],
              max: [x[1] * scale, height * scale + lift, z[1] * scale] });
          }
        }
      }
      if (piece.category === 'seat') {
        const seatTop = lift + (top - lift) * 0.52;
        bounds.splice(0, 1, { min: [min[0], seatTop - 0.09, min[2]], max: [max[0], seatTop, max[2]] });
        if (piece.modelId !== 'teahouse-seat') {
          bounds.push({ min: [min[0], seatTop, max[2] - 0.14], max: [max[0], top, max[2]] });
        }
        for (const x of [min[0] + 0.10, max[0] - 0.10]) {
          for (const z of [min[2] + 0.10, max[2] - 0.10]) {
            bounds.push({ min: [x - 0.055, lift, z - 0.055], max: [x + 0.055, seatTop, z + 0.055] });
          }
        }
      }
      return bounds.map(({ min, max }) => {
        const corners = [min[1], max[1]].flatMap(y => [[min[0], min[2]], [max[0], min[2]], [max[0], max[2]], [min[0], max[2]]]
          .map(([x, z]) => transformRoomPoint([x, y, z], piece)));
        return { corners, top: max[1] + piece.position[1] };
      });
    });
}

function useNikoClip(state: SceneState, sleeping: boolean, world: { x: number; y: number; z: number }) {
  const { pieces, orbit, width, height, originY, tile } = state;
  const boxes = useMemo(() => sleeping ? [] : nikoBounds(pieces), [pieces, sleeping]);
  return useDerivedValue(() => {
    if (!boxes.length) return undefined;
    const rotation = orbit?.get() ?? 0;
    const cos = Math.cos(rotation);
    const sin = Math.sin(rotation);
    const depth = (x: number, z: number) => x * (cos - sin) + z * (cos + sin);
    const catDepth = depth(world.x, world.z);
    const path = Skia.PathBuilder.Make();
    for (const box of boxes) {
      if (world.y >= box.top - 0.001 || !box.corners.some(([x, , z]) => depth(x, z) > catDepth)) continue;
      const corners = box.corners.map(([x, y, z]) => projectRoomPoint({ x, y, z },
        { width, height, originY }, tile, { x: 0, y: 0, zoom: 1, rotation }));
      for (const face of [[0,1,5,4], [1,2,6,5], [2,3,7,6], [3,0,4,7], [4,5,6,7]]) {
        const vertices = face.map(index => corners[index]);
        const area = vertices.reduce((sum, vertex, index) => {
          const next = vertices[(index + 1) % vertices.length];
          return sum + vertex.x * next.y - next.x * vertex.y;
        }, 0);
        if (area < 0) vertices.reverse();
        path.moveTo(vertices[0].x, vertices[0].y);
        for (let i = 1; i < 4; i++) path.lineTo(vertices[i].x, vertices[i].y);
        path.close();
      }
    }
    return path.build();
  });
}

function nikoCoatMatrix(variant: string, night: boolean) {
  if (variant === 'catnap-orange') {
    const light = night ? 0.65 : 1;
    return [light, 0, 0, 0, 0, 0, light, 0, 0, 0, 0, 0, light, 0, 0, 0, 0, 0, 1, 0];
  }

  // Retain the markings from the atlas and lift the outline slightly at night.
  const black = variant === 'black-catnap';
  const contrast = black ? (night ? 0.32 : 0.38) : (night ? 0.61 : 0.86);
  const ambient = night ? 0.10 : 0.025;
  const red = 0.2126 * contrast;
  const green = 0.7152 * contrast;
  const blue = 0.0722 * contrast;
  return [
    red, green, blue, 0, ambient,
    red, green, blue, 0, ambient,
    red, green, blue, 0, ambient + 0.015,
    0, 0, 0, 1, 0,
  ];
}

function NikoMotion({ atlas, walkAtlas, jumpAtlas, descentAtlas, route, clock, state, night, variant, exportPhase, sleeping, animateSleep = false }: {
  atlas: SkImage | null; walkAtlas: SkImage | null; jumpAtlas: SkImage | null; descentAtlas: SkImage | null; route: ReturnType<typeof findNikoRoute>; clock: SharedValue<number>;
  state: SceneState; night: boolean; variant: string; exportPhase?: number; sleeping?: React.ReactNode; animateSleep?: boolean;
}) {
  const tile = state.tile;
  const points = route.map((p, index) => point(p.x, index === 0 ? 0.09 : p.y, p.z, state));
  const travel = nikoTravelDuration(points.length);
  const end = travel > 0 ? NIKO_REST_MS + NIKO_YAWN_MS + travel : NIKO_CURIOUS_MS;
  const [elapsed, setElapsed] = useState(-1);
  const showSleeping = !atlas || Boolean(sleeping && (elapsed < 0 || elapsed >= end));
  useAnimatedReaction(
    () => {
      const time = clock.value;
      const travel = nikoTravelDuration(route.length);
      if (travel === 0 && time >= NIKO_CURIOUS_MS) return NIKO_CURIOUS_MS;
      if (time >= NIKO_CURIOUS_MS + travel && time < NIKO_REST_MS) return NIKO_CURIOUS_MS + travel;
      if (time >= NIKO_REST_MS + NIKO_YAWN_MS + travel) return NIKO_REST_MS + NIKO_YAWN_MS + travel;
      return Math.floor(time / 16) * 16;
    },
    (value, previous) => {
      if (value !== previous) runOnJS(setElapsed)(value);
    },
    [clock, route.length],
  );
  const frame = (() => {
    const steps = points.length - 1;
    const duration = nikoTravelDuration(points.length);
    const walkingDuration = Math.max(0, duration - NIKO_JUMP_MS);
    const going = elapsed >= NIKO_CURIOUS_MS && elapsed < NIKO_CURIOUS_MS + duration;
    const returning = elapsed >= NIKO_REST_MS + NIKO_YAWN_MS;
    const travelTime = returning
      ? duration - (elapsed - NIKO_REST_MS - NIKO_YAWN_MS)
      : elapsed - NIKO_CURIOUS_MS;
    const positionTime = Math.max(0, Math.min(duration, travelTime));
    const progress = positionTime <= walkingDuration
      ? positionTime / NIKO_STEP_MS
      : steps - 1 + (positionTime - walkingDuration) / NIKO_JUMP_MS;
    const index = Math.max(0, Math.min(steps - 1, Math.floor(progress)));
    const from = points[index] ?? points[0] ?? { x: 0, y: 0 };
    const to = points[index + 1] ?? from;
    const ratio = progress - index;
    const dx = (to.x - from.x) * (returning ? -1 : 1);
    const dy = (to.y - from.y) * (returning ? -1 : 1);

    const moving = going || (returning && progress > 0);
    const jumping = moving && index === steps - 1 && route[steps].y > 0;
    const jumpPhase = returning ? 1 - ratio : ratio;
    const jumpColumn = jumpPhase < 0.16 ? 0 : jumpPhase < 0.78 ? 1 : 2;
    const positionRatio = jumping ? Math.max(0, Math.min(1, (ratio - 0.16) / 0.62)) : ratio;
    const column = jumping ? (ratio < 0.22 ? 0 : 2) : moving ? 1 + Math.floor(positionTime / 105) % 2 : elapsed < NIKO_CURIOUS_MS || elapsed >= NIKO_REST_MS ? 0 : 3;
    // Clear the tabletop before advancing across its edge. Descent retraces the same arc.
    const heightRatio = jumping ? Math.min(1, positionRatio / 0.46) : positionRatio;
    const rise = jumping
      ? (heightRatio - positionRatio) * (from.y - to.y)
        + Math.sin(Math.PI * positionRatio) * tile * 0.12
      : 0;
    const breath = exportPhase !== undefined && column === 3 ? (1 - Math.cos(exportPhase * Math.PI * 2)) * tile * 0.004 : 0;
    const floorFrom = route[index];
    const floorTo = route[index + 1] ?? floorFrom;
    const world = {
      x: floorFrom.x + (floorTo.x - floorFrom.x) * positionRatio,
      y: floorFrom.y + (floorTo.y - floorFrom.y) * positionRatio + rise / (tile * Math.sqrt(3 / 8) * state.camera.zoom),
      z: floorFrom.z + (floorTo.z - floorFrom.z) * positionRatio,
    };
    const direction = returning ? -1 : 1;
    const stepX = (floorTo.x - floorFrom.x) * direction;
    const stepZ = (floorTo.z - floorFrom.z) * direction;
    return { world, dx, dy, stepX, stepZ, x: from.x + (to.x - from.x) * positionRatio, y: from.y + (to.y - from.y) * positionRatio, column, walking: moving && !jumping, walkColumn: Math.floor(positionTime / (NIKO_STEP_MS / 4)) % 4, jumping, jumpColumn, hop: rise, breath, returning };
  })();

  const restingOnDesk = frame.column === 3 && points.length > 1 && route[route.length - 1].y > 0;
  const sleepPhase = useSharedValue(0);
  useEffect(() => {
    if (animateSleep && restingOnDesk) sleepPhase.set(withRepeat(withTiming(1, { duration: 4800 }), -1, false));
    return () => {
      cancelAnimation(sleepPhase);
      sleepPhase.set(0);
    };
  }, [animateSleep, restingOnDesk, sleepPhase]);
  const { orbit } = state;
  const { stepX, stepZ, dx, dy } = frame;
  const row = useDerivedValue(() => {
    if (showSleeping) return 0;
    const shift = orbitOffset(stepX, stepZ, tile, orbit?.get() ?? 0);
    return (dy + shift.y < 0 ? 2 : 0) + (dx + shift.x > 0 ? 1 : 0);
  });
  const walking = Boolean(frame.walking && walkAtlas);
  const walkScale = useDerivedValue(() => [{ scale: walking && row.get() >= 2 ? 1.18 / 1.09 : 1 }]);
  const poseScale = walking ? 1.09
    : frame.jumping && (frame.returning ? descentAtlas : jumpAtlas)
      ? 1.11
      : 1;
  const scale = tile * state.camera.zoom * 0.40 * poseScale / 116;
  const left = frame.x - 64 * scale;
  const top = frame.y - frame.hop - 107.5 * scale;
  const shadowWidth = 75 * scale / poseScale;
  const shadowHeight = 15 * scale / poseScale;
  const matrix = nikoCoatMatrix(variant, night);
  const occlusion = useNikoClip(state, showSleeping, frame.world);
  const transform = useSpriteOrbit(state, frame.world.x, frame.world.z);
  const transitionAtlas = frame.returning ? descentAtlas : jumpAtlas;
  const useTransition = frame.jumping && transitionAtlas;
  const useWalk = frame.walking && walkAtlas;
  const image = useTransition || useWalk || atlas;
  const column = useTransition ? frame.jumpColumn : useWalk ? frame.walkColumn : frame.column;
  const transition = Boolean(useTransition);
  const imageY = useDerivedValue(() => top - (transition ? 1 - row.get() % 2 : row.get()) * 112 * scale);
  if (!image || showSleeping) return <>{sleeping}</>;
  return <Group clip={occlusion} invertClip>
    <Group transform={transform}>
      <Oval x={frame.x - shadowWidth / 2} y={frame.y - shadowHeight / 2}
        width={shadowWidth} height={shadowHeight} color="#24180f38" />
      <Group origin={{ x: frame.x, y: frame.y }} transform={walkScale}>
        <Group origin={{ x: frame.x, y: frame.y }} transform={[{ scaleY: 1 + frame.breath / (108 * scale) }]}
          clip={{ x: left, y: top, width: 128 * scale, height: 112 * scale }}>
          <SkiaImage image={image} x={left - column * 128 * scale} y={imageY}
            width={image.width() * scale} height={image.height() * scale} fit="fill">
            <ColorMatrix matrix={matrix} />
          </SkiaImage>
        </Group>
      </Group>
      {animateSleep && restingOnDesk ? [0, 1, 2].map(index =>
        <SleepZ key={index} phase={sleepPhase} index={index} x={frame.x} y={top} tile={tile} night={night} />
      ) : null}
    </Group>
  </Group>;
}

function SleepZ({ phase, index, x, y, tile, night }: { phase: SharedValue<number>; index: number; x: number; y: number; tile: number; night: boolean }) {
  const glyph = useMemo(() => {
    const size = Math.max(6, tile * (0.075 + index * 0.012));
    const path = Skia.PathBuilder.Make();
    path.moveTo(x - size * 0.36, y - size * 0.9);
    path.quadTo(x, y - size * 1.03, x + size * 0.36, y - size * 0.9);
    path.lineTo(x - size * 0.36, y - size * 0.12);
    path.quadTo(x, y, x + size * 0.36, y - size * 0.12);
    return path.build();
  }, [x, y, tile, index]);
  const progress = useDerivedValue(() => (phase.value + index / 3) % 1);
  const opacity = useDerivedValue(() => Math.sin(progress.value * Math.PI) * 0.85);
  const transform = useDerivedValue(() => [{ translateX: Math.sin(progress.value * Math.PI) * tile * 0.035 }, { translateY: -progress.value * tile * 0.27 }]);
  return <Group opacity={opacity} transform={transform}>
    <Path path={glyph} style="stroke" strokeWidth={Math.max(1.5, tile * 0.02)} strokeCap="round" strokeJoin="round" color={night ? '#E7CCAA' : '#806B58'} />
  </Group>;
}

function OrbitOutline({ points, state, color, strokeWidth, opacity }: {
  points: [number, number, number][]; state: SceneState; color: string; strokeWidth: number; opacity: number;
}) {
  const { orbit, width, height, originY, tile } = state;
  const path = useDerivedValue(() => {
    const rotation = orbit?.get() ?? 0;
    return polygon(points.map(([x, y, z]) => projectRoomPoint({ x, y, z },
      { width, height, originY }, tile, { x: 0, y: 0, zoom: 1, rotation })));
  });
  return <Path path={path} color={color} opacity={opacity} style="stroke" strokeWidth={strokeWidth} />;
}

function footprintCorners(piece: RoomPiece, state: SceneState) {
  if (piece.surface !== 'floor' && piece.surface !== 'support') return null;
  piece = worldRoomPiece(piece, state.pieces);
  const bounds = pieceBounds(piece);
  const corner = (x: number, z: number) => transformRoomPoint([x, 0.025, z], piece);
  return [
    corner(bounds.min[0], bounds.min[2]), corner(bounds.max[0], bounds.min[2]),
    corner(bounds.max[0], bounds.max[2]), corner(bounds.min[0], bounds.max[2]),
  ];
}

function hitPiece(x: number, y: number, state: SceneState) {
  const piece = state.pieces.find(item => item.category === 'cat');
  if (!piece) return null;
  const cushion = state.pieces.find(item => item.category === "pillow");
  const height = 0.09 + (cushion ? roomFloorLift(state.pieces, cushion) : 0);
  const anchor = point(piece.position[0], height, piece.position[2], state);
  return Math.abs(x - anchor.x) <= state.tile * 0.25 &&
    y >= anchor.y - state.tile * 0.32 && y <= anchor.y + state.tile * 0.12 ? piece : null;
}

function toCanvasPoint(x: number, y: number, translateX: number, translateY: number, zoom: number, state: SceneState) {
  return {
    x: (x - state.width / 2 - translateX) / zoom + state.width / 2,
    y: (y - state.originY - translateY) / zoom + state.originY,
  };
}

export function IsometricSkiaScene(props: SceneProps) {
  const hasHydrated = useLibraryStore(state => state._hasHydrated);
  const checked = useCollectionPurchases(state => state.checked);
  const { isLoading } = useAuth();
  if (!props.visit && (!hasHydrated || (IAP_ENABLED && (isLoading || !checked)))) return <View style={styles.container} />;
  return <LoadedIsometricSkiaScene {...props} />;
}

function LoadedIsometricSkiaScene(props: SceneProps) {
  const { onCanvasReady, onFurnitureReady, onSceneReady, onSurfaceRecovery } = props;
  const windowSize = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const canvasRef = useRef<View>(null);
  const [measuredSize, setMeasuredSize] = useState({ width: 0, height: 0 });
  const width = measuredSize.width || windowSize.width;
  const height = measuredSize.height || windowSize.height;
  const {visit} = props;
  const guest = visit?.room.roomAppearance;
  const [light, setLight] = useState<boolean>();
  const [lighting, setLighting] = useState<PublicSharedRoomSnapshot['roomAppearance']['ambienceMode']>();
  const editor = useRoomEditor();
  const frameUnlocked = useLibraryStore(state => state.onboardingFrameUnlocked);
  const savedLayout = useLibraryStore(state => visit?.room.layout ?? state.roomLayout);
  const books = useLibraryStore(state => visit?.books ?? state.books);
  const deskBookIds = useLibraryStore(state => visit?.room.deskBookIds ?? state.deskBookIds);
  const activeBookId = useLibraryStore(state => visit ? undefined : state.activeBookId);
  const timer = useLibraryStore(state => visit ? undefined : state.activeReadingTimer);
  const timerBookId = timer?.bookId;
  const [catAtlasFailed, setCatAtlasFailed] = useState(false);
  const catAtlas = useImage(require('@/output/sprites-v2/source/gato.png'), () => setCatAtlasFailed(true));
  const catFallback = useImage(require('@/assets/room-previews/cat.webp'), props.onSceneError);
  const catReady = Boolean(catAtlas || catAtlasFailed && catFallback);
  const walkAtlas = useImage(require("@/assets/room-previews/niko-walk.webp"));
  const descentAtlas = useImage(require("@/assets/room-previews/niko-descent.webp"));
  const jumpAtlas = useImage(require("@/assets/room-previews/niko-jump.webp"));
  const motionAtlas = useImage(require("@/assets/room-previews/niko-motion-v2.webp"));
  const referenceBookId = timerBookId ?? books.find(book => book.id === activeBookId && book.status === 'reading')?.id
    ?? deskBookIds.find(id => books.some(book => book.id === id && book.status === 'reading'));
  const roomBooks = useMemo(() => books.map(book => ({
    id: book.id, status: book.status, currentPage: book.currentPage, coverColor: book.dominantCoverColor ?? book.coverColor, coverUrl: book.coverUrl, artwork: book.artwork, totalPages: book.totalPages, title: book.title, author: book.author,
  })), [books]);
  const ambienceMode = useLibraryStore(state => lighting ?? guest?.ambienceMode ?? state.ambienceMode);
  const owned = useCollectionPurchases(state => state.owned);
  const savedWallPaletteId = useLibraryStore(state => state.wallPaletteId);
  const wallPaletteId = guest?.wallPaletteId ?? editor.appearance?.wallPaletteId ?? savedWallPaletteId;
  const savedFloorPaletteId = useLibraryStore(state => state.floorPaletteId);
  const floorPaletteId = guest?.floorPaletteId ?? editor.appearance?.floorPaletteId ?? savedFloorPaletteId;
  const savedRugPaletteId = useLibraryStore(state => state.rugPaletteId);
  const rugSelection = editor.appearance?.rugPaletteId ?? savedRugPaletteId;
  const rugPaletteId = guest?.rugPaletteId ?? (lockedCollection(rugSelection, owned) ? 'soft-slate' : rugSelection);
  const bookcasePaletteId = useLibraryStore(state => guest?.bookcasePaletteId ?? state.bookcasePaletteId);
  const windowStyleId = useLibraryStore(state => guest?.windowStyleId ?? state.leftWallWindowStyle);
  const savedCatId = useLibraryStore(state => state.catId);
  const catId = guest?.catId ?? editor.appearance?.catId ?? savedCatId;
  const savedLampOn = useLibraryStore(state => light ?? guest?.isLampOn ?? state.isLampOn);
  const isLampOn = savedLampOn || Boolean(timer);
  const [glSnapshotImage, setGlSnapshotImage] = useState<SkImage | null>(null);
  const snapshotCanvas = useCanvasRef();
  const [snapshotMode, setSnapshotMode] = useState<false | 'square' | 'portrait'>(false);
  const [ambienceOverride, setAmbienceOverride] = useState<SceneAmbience | null>(null);
  const renderLampOn = isLampOn || (snapshotMode && ambienceOverride === 'night');

  const focused = useIsFocused();
  const scene = useRoomPhase(ambienceMode);
  const garden = gardenPalettes[scene];
  const isNight = scene === 'night';
  const isSunset = scene === 'sunset';
  const captureNight = ambienceOverride ? ambienceOverride === 'night' : isNight;

  const roomSceneRef = useRef<CozyRoom3DHandle>(null);
  const latest = useRef<SceneState | null>(null);
  const orbitAngle = useRef(0);
  const rotationStart = useSharedValue(0);
  const rotationValue = useSharedValue(0);
  const requestedAngle = useSharedValue(0);
  const committedAngle = useSharedValue(0);
  // Sampling is enabled only during multi-touch gestures in development.
  const orbitStats = useRef({ gestures: 0, start: 0, frames: 0, cost: 0 });
  const uiFrames = useSharedValue(0);
  const monitor = useFrameCallback(useCallback(() => {
    'worklet';
    uiFrames.set(uiFrames.get() + 1);
  }, [uiFrames]), false);
  const measureGesture = useCallback((starting: boolean) => {
    const stats = orbitStats.current;
    if (starting) {
      if (stats.gestures++ > 0) return;
      stats.start = performance.now();
      stats.frames = stats.cost = 0;
      uiFrames.set(0);
      monitor.setActive(true);
      return;
    }
    if (!stats.gestures || --stats.gestures > 0) return;
    monitor.setActive(false);
    const seconds = (performance.now() - stats.start) / 1000;
    if (seconds > 0.25) {
      console.info('[Room] Gesture', {
        uiFps: Math.round(uiFrames.get() / seconds),
        orbitUpdatesPerSecond: Math.round(stats.frames / seconds),
        averageOrbitJsMs: stats.frames ? +(stats.cost / stats.frames).toFixed(2) : 0,
      });
    }
  }, [monitor, uiFrames]);
  const submitOrbit = useCallback((angle: number) => {
    const start = __DEV__ ? performance.now() : 0;
    orbitAngle.current = angle;
    if (latest.current) latest.current.camera.rotation = angle;
    roomSceneRef.current?.orbit();
    // Publish to all Skia layers after GL submission, without a React render.
    committedAngle.set(angle);
    if (__DEV__ && orbitStats.current.gestures) {
      const stats = orbitStats.current;
      stats.frames++;
      stats.cost += performance.now() - start;
    }
  }, [committedAngle]);
  useAnimatedReaction(
    () => [rotationValue.get(), committedAngle.get()],
    ([target, committed]) => {
      const next = nextOrbitAngle(target, requestedAngle.get(), committed);
      if (next === null) return;
      requestedAngle.set(next);
      runOnJS(submitOrbit)(next);
    },
  );
  const camera = { x: 0, y: 0, zoom: 1, rotation: 0 };
  const cameraX = useSharedValue(0);
  const cameraY = useSharedValue(0);
  const cameraZoom = useSharedValue(DEFAULT_ZOOM);
  const panStartX = useSharedValue(0);
  const panStartY = useSharedValue(0);
  const pinchStartZoom = useSharedValue(DEFAULT_ZOOM);
  const sceneReady = useRef(false);
  const surfaceGeneration = useRef(0);
  const [surfaceVersion, setSurfaceVersion] = useState(0);
  const [surfaceHidden, setSurfaceHidden] = useState(false);
  useLayoutEffect(() => {
    sceneReady.current = false;
    surfaceGeneration.current++;
  }, [props.retryVersion]);
  const [isActive, setIsActive] = useState(AppState.currentState === 'active');
  const shelfLayout = visit ? savedLayout : editor.draft ?? savedLayout;
  const shelfCapacity = useMemo(() => shelfLayout.pieces.reduce((total, support) => total + roomSupportSurfaces(support)
    .filter(area => area.books)
    .reduce((count, area) => count + freeShelfSpans(area, support.id, shelfLayout.pieces)
      .reduce((sum, [a,b]) => sum + Math.floor((b-a) / .04), 0), 0), 0), [shelfLayout.pieces]);
  useEffect(() => {
    if (!isActive || visit) return;
    let active = true;
    const visibleBooks = [
      ...books.filter(book => !deskBookIds.includes(book.id)).slice(0, shelfCapacity),
      ...books.filter(book => deskBookIds.includes(book.id)),
    ];
    const fillCoverColors = async () => {
      for (const book of visibleBooks) {
        if (!active) break;
        if (!book.coverUrl || book.dominantCoverColor) continue;
        const color = await extractDominantCoverColor(book.coverUrl);
        if (active && color) useLibraryStore.getState().setDominantCoverColor(book.id, book.coverUrl, color);
      }
    };
    void fillCoverColors();
    return () => { active = false; };
  }, [books, deskBookIds, isActive, shelfCapacity, visit]);

  const [reduceMotion, setReduceMotion] = useState(false);
  const storedLayout = useMemo(() => {
    if (visit) return savedLayout;
    const accessible = accessibleRoomLayout(editor.draft ?? savedLayout, owned);
    return frameUnlocked ? accessible : { ...accessible, pieces: accessible.pieces.filter(piece => piece.category !== 'frame') };
  }, [editor.draft, savedLayout, owned, frameUnlocked, visit]);
  const layout = useMemo(() => {
  const cat = storedLayout.pieces.find(piece => piece.category === 'cat');
  const cushion = storedLayout.pieces.find(piece => piece.category === 'pillow');
  return cat ? { ...storedLayout, pieces: [
    ...storedLayout.pieces.map(piece => piece.id === cushion?.id ? { ...piece, position: [cat.position[0], 0, cat.position[2]] as [number, number, number] } : piece),
    ...(!cushion ? [{ ...cat, id: 'cat-cushion', category: 'pillow' as const, modelId: 'isometric-pillow', position: [cat.position[0], 0, cat.position[2]] as [number, number, number] }] : []),
  ] } : storedLayout;
  }, [storedLayout]);
  const editorPanelProgress = useSharedValue(0);
  const panelOpen = !visit && Boolean(editor.draft);
  const cat = layout.pieces.find(piece => piece.category === 'cat');
  const nikoRoute = useMemo(() => cat ? findNikoRoute(layout, cat) : [], [cat, layout]);
  const nikoClock = useSharedValue(-1);
  const captureNikoClock = useSharedValue(-1);
  const travelMs = nikoTravelDuration(nikoRoute.length);
  const returnAt = NIKO_REST_MS + NIKO_YAWN_MS;
  const hasMotionAtlas = Boolean(motionAtlas);
  const captureMoving = useDerivedValue(() => Number(hasMotionAtlas && !panelOpen && !reduceMotion
    && captureNikoClock.value >= 0 && captureNikoClock.value < (travelMs ? returnAt + travelMs : NIKO_CURIOUS_MS)));
  const captureSleeping = useDerivedValue(() => 1 - captureMoving.value);
  useEffect(() => {
    cancelAnimation(nikoClock);
    if (panelOpen) { nikoClock.set(-1); return; }
    if (!isActive) return;
    const end = returnAt + travelMs;
    if (timer && timer.phase !== 'review') {
      const elapsed = Math.min(end, getReadingTimerElapsedMs(timer));
      nikoClock.set(elapsed);
      if (timer.phase === 'running' && elapsed < end) {
        nikoClock.set(withTiming(end, { duration: end - elapsed, easing: Easing.linear, reduceMotion: ReduceMotion.Never }));
      }
    } else {
      const elapsed = nikoClock.get();
      if (elapsed >= 0 && elapsed < NIKO_REST_MS && travelMs > 0) {
        const progress = Math.max(0, Math.min(1, (elapsed - NIKO_CURIOUS_MS) / travelMs));
        const start = end - travelMs * progress;
        nikoClock.set(start);
        if (start < end) nikoClock.set(withTiming(end, { duration: end - start, easing: Easing.linear, reduceMotion: ReduceMotion.Never }));
      } else if (elapsed < NIKO_REST_MS) {
        nikoClock.set(-1);
      } else if (elapsed < end) {
        nikoClock.set(withTiming(end, { duration: end - elapsed, easing: Easing.linear, reduceMotion: ReduceMotion.Never }));
      }
    }
    return () => cancelAnimation(nikoClock);
  }, [isActive, nikoClock, panelOpen, returnAt, timer, travelMs]);
  useEffect(() => { if (!panelOpen) editorPanelProgress.set(0); }, [panelOpen, editorPanelProgress]);
  const fitTop = panelOpen
    ? insets.top + 64
    : props.fitBounds?.top ?? insets.top + 145;
  const fitBottom = panelOpen
    ? height - Math.max(insets.bottom, 12) - 58
    : props.fitBounds?.bottom ?? height - insets.bottom - 205;
  const availableHeight = Math.max(180, fitBottom - fitTop);
  const wallScreenHeight = roomWallHeight(layout.roomSize) * Math.sqrt(3 / 8);
  const framingRoomSize = layout.roomSize;
  const framingWallHeight = roomWallHeight(framingRoomSize) * Math.sqrt(3 / 8);
  const tileForHeight = (frameHeight: number) => Math.max(1, Math.min(
    (width - insets.left - insets.right - 24) / (framingRoomSize + 0.2),
    frameHeight / (framingRoomSize / 2 + framingWallHeight + 0.2),
  ));
  const navigationTile = tileForHeight(availableHeight);
  const editorPanelHeight = Math.min(height * 0.52, Math.max(180, height - insets.top - insets.bottom - 240));
  const editorPreviewHeight = Math.max(1, fitBottom - editorPanelHeight - fitTop - 10);
  const editorPreviewScale = Math.min(1, tileForHeight(editorPreviewHeight) / (navigationTile * DEFAULT_ZOOM));
  const focusScale = useDerivedValue(() => 1 + editorPanelProgress.get() * (editorPreviewScale - 1));
  const animatedFrameHeight = useDerivedValue(() =>
    availableHeight + editorPanelProgress.get() * (editorPreviewHeight - availableHeight));
  // Render the export and its overlays into the same square viewport.
  const renderHeight = width;
  const captureTile = Math.min((width - 24) / (layout.roomSize + 0.2), (width - 24) / (layout.roomSize / 2 + wallScreenHeight + 0.2));
  const tile = navigationTile;
  const captureOriginY = width / 2 + captureTile * wallScreenHeight / 2;
  // Keep the room centered vertically after applying the default camera zoom.
  const originY = Math.max(0, Math.min(height, (fitTop + fitBottom) / 2 + tile * wallScreenHeight * DEFAULT_ZOOM / 2));
  const editorPreviewOffset = fitTop + editorPreviewHeight / 2 - originY
    + tile * wallScreenHeight * DEFAULT_ZOOM * editorPreviewScale / 2;
  const focusOffset = useDerivedValue(() => editorPanelProgress.get() * editorPreviewOffset);
  const layoutOffset = useSharedValue(0);
  const layoutScale = useSharedValue(1);
  const previousFraming = useRef({ panelOpen, snapshotMode, tile, originY });
  useLayoutEffect(() => {
    const previous = previousFraming.current;
    previousFraming.current = { panelOpen, snapshotMode, tile, originY };
    if (!panelOpen && !previous.panelOpen && !snapshotMode && !previous.snapshotMode
      && (previous.originY !== originY || previous.tile !== tile)) {
      const delta = previous.originY - originY;
      const ratio = previous.tile / tile;
      scheduleOnUI(() => {
        'worklet';
        const options = { duration: 240, reduceMotion: ReduceMotion.System };
        layoutOffset.set(layoutOffset.get() + delta);
        layoutScale.set(layoutScale.get() * ratio);
        layoutOffset.set(withTiming(0, options));
        layoutScale.set(withTiming(1, options));
      });
    }
    if (!previous.panelOpen || panelOpen || snapshotMode) return;

    const tileRatio = previous.tile / tile;
    const originDelta = previous.originY - originY;
    scheduleOnUI(() => {
      'worklet';
      const spring = { stiffness: 250, damping: 32, overshootClamping: true, reduceMotion: ReduceMotion.System };
      // Preserve the displayed framing while the renderer switches to room coordinates.
      cameraY.set(cameraY.get() + originDelta - focusOffset.get());
      cameraZoom.set(cameraZoom.get() * tileRatio / focusScale.get());
      cameraX.set(withSpring(0, spring));
      cameraY.set(withSpring(0, spring));
      cameraZoom.set(withSpring(DEFAULT_ZOOM, spring));
    });
  }, [panelOpen, snapshotMode, tile, originY, cameraX, cameraY, cameraZoom, focusOffset, focusScale, layoutOffset, layoutScale]);

  const cameraStyle = useAnimatedStyle(() => ({
    transformOrigin: [width / 2, originY, 0],
    transform: [
      { translateX: cameraX.value },
      { translateY: cameraY.get() + focusOffset.get() + layoutOffset.get() },
      { scale: cameraZoom.get() * focusScale.get() * layoutScale.get() },
    ],
  }));
  const gardenTransform = useDerivedValue(() => gardenTransformAt(
    width / 2 + cameraX.get(),
    originY + cameraY.get() + focusOffset.get() + layoutOffset.get(),
    tile * framingRoomSize * cameraZoom.get() * focusScale.get() * layoutScale.get(),
  ));
  // Extend only the garden. Keep GL, lighting and sprites in the same square coordinate space.
  const snapshotHeight = snapshotMode === 'portrait' ? width * 16 / 9 : renderHeight;
  const snapshotTop = (snapshotHeight - renderHeight) / 2;
  const captureTransform = useMemo(() => gardenTransformAt(width / 2, captureOriginY + snapshotTop, captureTile * framingRoomSize),
    [width, captureOriginY, snapshotTop, captureTile, framingRoomSize]);
  const pieces = layout.pieces;
  const [roomModelCache] = useState<RoomModelCache>(() => new Map());
  useEffect(() => {
    if (props.readingCelebration) roomSceneRef.current?.celebrateReading();
  }, [props.readingCelebration]);
  useEffect(() => {
    if (Platform.OS !== 'ios') return;
    let interrupted = AppState.currentState === 'inactive' || AppState.currentState === 'background';
    const subscription = AppState.addEventListener('change', next => {
      if (next === 'inactive' || next === 'background') {
        if (interrupted) return;
        interrupted = true;
        surfaceGeneration.current++;
        setSurfaceHidden(true);
        return;
      }
      if (next !== 'active' || !interrupted) return;
      interrupted = false;
      if (!visit) clearRoomSnapshotCache();
      sceneReady.current = false;
      onSurfaceRecovery?.();
      // Keep the editor and camera mounted while replacing the native drawing surfaces.
      setSurfaceVersion(version => version + 1);
    });
    return () => subscription.remove();
  }, [onSurfaceRecovery, visit]);
  const gesture = useRef({ startX: 0, startY: 0, startZoom: 1, startCamera: { x: 0, y: 0 }, selected: null as RoomPiece | null });
  const state: SceneState = {
    pieces, draft: panelOpen, orbit: committedAngle,
    width, height, originY, tile, camera, catVariant: catId, isLampOn, invalid: editor.invalid, onOpenBook: props.onOpenBook, onOpenLibrary: props.onOpenLibrary,
    onPieceSelect: editor.select,
    onPieceMove: (id, x, z, y) => {
      const piece = useRoomEditor.getState().draft?.pieces.find(item => item.id === id);
      if (piece) {
        const nextX = piece.surface === 'left-wall' ? piece.position[0] : x;
        const nextZ = piece.surface === 'back-wall' ? piece.position[2] : z;
        useRoomEditor.getState().update({ ...piece, position: [nextX, y ?? piece.position[1], nextZ] });
      }
    },
    deskBookIds, referenceBookId, books: roomBooks,
  };
  useLayoutEffect(() => {
    latest.current = { ...state, camera: { ...state.camera, rotation: orbitAngle.current } };
  });

  const frameEditorPreview = useCallback(() => {
    const spring = { damping: 30, stiffness: 300, overshootClamping: true, reduceMotion: ReduceMotion.System };
    cameraX.set(withSpring(0, spring));
    cameraY.set(withSpring(0, spring));
    cameraZoom.set(withSpring(DEFAULT_ZOOM, spring));
  }, [cameraX, cameraY, cameraZoom]);

  const previousReading = useRef(false);
  const reading = Boolean(timer);
  useEffect(() => {
    if (previousReading.current === reading) return;
    previousReading.current = reading;
    if (!reading) { frameEditorPreview(); return; }
    const current = latest.current;
    const desk = current?.pieces.find(piece => piece.category === 'desk');
    if (!current || !desk) return;
    const center = point(desk.position[0], desk.position[1] + pieceBounds(desk).max[1], desk.position[2], current);
    const zoom = 1.52;
    const motion = { damping: 28, stiffness: 175, overshootClamping: true, reduceMotion: ReduceMotion.System };
    cameraZoom.set(withSpring(zoom, motion));
    cameraX.set(withSpring((current.width / 2 - center.x) * zoom, motion));
    cameraY.set(withSpring((current.height * 0.49 - current.originY) - (center.y - current.originY) * zoom, motion));
  }, [reading, cameraX, cameraY, cameraZoom, frameEditorPreview]);

  const handleEditorPanelOpen = useCallback(() => {
    if (!useRoomEditor.getState().selectedId) frameEditorPreview();
  }, [frameEditorPreview]);

  useEffect(() => {
    if (!panelOpen) return;
    const current = latest.current;
    const selected = current?.pieces.find(piece => piece.id === editor.selectedId);
    if (!current || !selected) {
      frameEditorPreview();
      return;
    }

    const desk = selected.surface === 'desk' ? current.pieces.find(piece => piece.category === 'desk') : undefined;
    const world = selected.supportId ? worldRoomPiece(selected, current.pieces).position : desk ? transformRoomPoint(selected.position, desk) : selected.position;
    const center = point(world[0], world[1] + pieceBounds(selected).max[1] * 0.4, world[2], current);
    const zoom = 1.6;
    const scale = zoom * editorPreviewScale;
    const spring = { damping: 30, stiffness: 300, overshootClamping: true, reduceMotion: ReduceMotion.System };
    cameraZoom.set(withSpring(zoom, spring));
    cameraX.set(withSpring((width / 2 - center.x) * scale, spring));
    cameraY.set(withSpring(fitTop + editorPreviewHeight / 2 - originY - editorPreviewOffset
      - (center.y - originY) * scale, spring));
  }, [panelOpen, editor.selectedId, frameEditorPreview, editorPreviewScale, editorPreviewHeight,
    editorPreviewOffset, fitTop, originY, width, cameraZoom, cameraX, cameraY]);

  const resetCamera = (animated = false) => {
    rotationValue.set(0);
    const timing = { duration: 240, easing: Easing.bezier(0.77, 0, 0.175, 1), reduceMotion: ReduceMotion.System };
    cameraX.set(animated ? withTiming(0, timing) : 0);
    cameraY.set(animated ? withTiming(0, timing) : 0);
    cameraZoom.set(animated ? withTiming(DEFAULT_ZOOM, timing) : DEFAULT_ZOOM);
  };
  const beginTouch = useCallback((x: number, y: number, translateX: number, translateY: number, zoom: number) => {
    const current = latest.current;
    if (!current || AppState.currentState !== 'active') return;
    const local = toCanvasPoint(x, y, translateX, translateY, zoom, current);
    gesture.current = { startX: x, startY: y, startZoom: zoom, startCamera: { x: translateX, y: translateY }, selected: null };
    if (current.draft && !useRoomEditor.getState().cameraMode) {
      const hit = roomSceneRef.current?.hitTest(local.x, local.y, current.width, current.height);
      const piece = hitPiece(local.x, local.y, current) ?? (hit && current.pieces.find((item) => item.id === hit.pieceId));
      if (piece) { useRoomEditor.getState().beginMove(); gesture.current.selected = piece; current.onPieceSelect(piece.id); }
    }
  }, []);
  const moveTouch = useCallback((dx: number, dy: number) => {
    const current = latest.current;
    if (!current) return;
    if (gesture.current.selected) {
      const selected = gesture.current.selected;
      if (selected.surface === 'support') {
        const start = worldRoomPiece(selected, current.pieces);
        const anchor = point(...start.position, current);
        const target = { x: anchor.x + dx / gesture.current.startZoom, y: anchor.y + dy / gesture.current.startZoom };
        const candidates: { piece: RoomPiece; distance: number; height: number }[] = [];
        for (const support of current.pieces) for (const area of roomSupportSurfaces(support)) {
          const probe: RoomPiece = { ...selected, surface: 'support', supportId: support.id, supportSurfaceId: area.id, rotation: start.rotation - support.rotation, position: [0, area.height, 0] };
          const planeY = worldRoomPiece(probe, current.pieces).position[1];
          const base = point(0, planeY, 0, current);
          const delta = unprojectScreenDelta(target.x - base.x, target.y - base.y, current.tile, current.camera.zoom, current.camera.rotation);
          const local = localSupportPosition([delta.x, planeY, delta.z], support, current.pieces);
          const candidate: RoomPiece = { ...probe, position: [Math.round(local[0] * 20) / 20, area.height, Math.round(local[2] * 20) / 20] };
          if (!validSupportedPiece(candidate, current.pieces)) continue;
          const projected = point(...worldRoomPiece(candidate, current.pieces).position, current);
          candidates.push({ piece: candidate, distance: Math.hypot(projected.x - target.x, projected.y - target.y), height: planeY });
        }
        candidates.sort((a,b) => Math.abs(a.distance - b.distance) < .5 ? b.height - a.height : a.distance - b.distance);
        if (candidates[0]) useRoomEditor.getState().update(candidates[0].piece);
        else useRoomEditor.setState({ invalid: true });
        return;
      }
      if (selected.surface === 'back-wall' || selected.surface === 'left-wall') {
        const { horizontal, height } = unprojectWallDelta(dx, dy, current.tile, gesture.current.startZoom, current.camera.rotation ?? 0, selected.surface);
        const grid = 1 / roomPieceMoveStep(selected);
        const snap = (value: number) => Math.round(value * grid) / grid;
        current.onPieceMove(selected.id,
          selected.surface === 'back-wall' ? snap(selected.position[0] + horizontal) : selected.position[0],
          selected.surface === 'left-wall' ? snap(selected.position[2] + horizontal) : selected.position[2],
          snap(selected.position[1] + height));
        return;
      }
      const { x, z } = unprojectScreenDelta(dx, dy, current.tile, gesture.current.startZoom, current.camera.rotation);
      const origin = gesture.current.selected.position;
      const grid = 1 / roomPieceMoveStep(gesture.current.selected);
      current.onPieceMove(gesture.current.selected.id,
        Math.round((origin[0] + (gesture.current.selected.surface === 'left-wall' ? 0 : x)) * grid) / grid,
        Math.round((origin[2] + (gesture.current.selected.surface === 'back-wall' ? 0 : z)) * grid) / grid);
    }
  }, []);
  const endTouch = useCallback(() => {
    if (gesture.current.selected && !visit) useRoomEditor.getState().endMove();
    gesture.current.selected = null;
  }, [visit]);
  const tapTouch = useCallback((x: number, y: number, translateX: number, translateY: number, zoom: number) => {
    const current = latest.current;
    if (!current || AppState.currentState !== 'active') return;
    const local = toCanvasPoint(x, y, translateX, translateY, zoom, current);
    const hit = roomSceneRef.current?.hitTest(local.x, local.y, current.width, current.height);
    if (current.draft) {
      const piece = hitPiece(local.x, local.y, current) ?? (hit && current.pieces.find(item => item.id === hit.pieceId));
      current.onPieceSelect(piece?.id ?? null);
      return;
    }
    if (hit?.bookId) { current.onOpenBook(hit.bookId); return; }
    const item = (hit && current.pieces.find((piece) => piece.id === hit.pieceId)) ?? hitPiece(local.x, local.y, current);
    if (item?.category === 'lamp') {
      if (visit) setLight(!current.isLampOn);
      else useLibraryStore.getState().toggleLamp();
      void Haptics.selectionAsync();
    } else if (item?.category === 'poster' && item.bookId) {
      current.onOpenBook(item.bookId);
    } else if (item?.category === 'desk') {
      const id = current.referenceBookId;
      if (id) current.onOpenBook(id);
    } else if (item?.category === 'bookcase') {
      current.onOpenLibrary();
    }
  }, [visit]);
  // Gesture callbacks run after commit on the UI/JS event loop and read the latest refs.
  /* eslint-disable react-hooks/refs -- Gesture worklets share mutable UI values and need stable gesture instances. */
  const sceneGesture = useMemo(() => {
    const movingFurniture = panelOpen && !editor.cameraMode;
    const constrainPan = (x: number, y: number, zoom: number) => {
      'worklet';
      const span = framingRoomSize * Math.cos(rotationValue.get());
      const scale = tile * zoom * focusScale.get();
      const limitX = Math.max(0, (scale * span - width) / 2);
      const limitY = Math.max(0, (scale * (span / 2 + wallScreenHeight) - animatedFrameHeight.get()) / 2);
      cameraX.set(Math.max(-limitX, Math.min(limitX, x)));
      cameraY.set(Math.max(-limitY, Math.min(limitY, y)));
    };
    const pan = Gesture.Pan().maxPointers(1)
      .onStart(event => {
        cancelAnimation(cameraX);
        cancelAnimation(cameraY);
        cancelAnimation(cameraZoom);
        panStartX.set(cameraX.value);
        panStartY.set(cameraY.value);
        if (movingFurniture) runOnJS(beginTouch)(event.x - event.translationX, event.y - event.translationY, cameraX.get(), cameraY.get() + focusOffset.get() + layoutOffset.get(), cameraZoom.get() * focusScale.get() * layoutScale.get());
      })
      .onUpdate(event => {
        if (movingFurniture) {
          runOnJS(moveTouch)(event.translationX, event.translationY);
        } else {
          constrainPan(panStartX.value + event.translationX, panStartY.value + event.translationY, cameraZoom.get());
        }
      })
      .onFinalize(() => {
        if (movingFurniture) runOnJS(endTouch)();
      });
    const pinch = Gesture.Pinch()
      .onStart(() => {
        if (__DEV__) runOnJS(measureGesture)(true);
        cancelAnimation(cameraZoom);
        pinchStartZoom.set(cameraZoom.value);
      })
      .onUpdate(event => {
        const zoom = Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, pinchStartZoom.value * event.scale));
        cameraZoom.set(zoom);
        constrainPan(cameraX.get(), cameraY.get(), zoom);
      })
      .onEnd(() => { if (__DEV__) runOnJS(measureGesture)(false); });
    const rotate = Gesture.Rotation()
      .onStart(() => { if (__DEV__) runOnJS(measureGesture)(true); })
      .onBegin(() => { rotationStart.set(rotationValue.value); })
      .onUpdate(event => {
        const angle = Math.max(-Math.PI / 4 + 0.05, Math.min(Math.PI / 4 - 0.05, rotationStart.value + event.rotation));
        rotationValue.set(angle);
      })
      .onEnd(() => { if (__DEV__) runOnJS(measureGesture)(false); });
    const tap = Gesture.Tap().maxDistance(8)
      .onEnd((event, success) => { if (success) runOnJS(tapTouch)(event.x, event.y, cameraX.get(), cameraY.get() + focusOffset.get() + layoutOffset.get(), cameraZoom.get() * focusScale.get() * layoutScale.get()); });
    return Gesture.Race(Gesture.Simultaneous(pan, pinch, rotate), tap);
  }, [panelOpen, editor.cameraMode, beginTouch, moveTouch, endTouch, tapTouch, cameraX, cameraY, cameraZoom, panStartX, panStartY, pinchStartZoom, rotationStart, rotationValue, measureGesture, tile, framingRoomSize, width, wallScreenHeight, focusOffset, focusScale, layoutOffset, layoutScale, animatedFrameHeight]);
  /* eslint-enable react-hooks/refs */

  const beginEdit = () => {
    const store = useLibraryStore.getState();
    useRoomEditor.getState().begin(store.roomLayout, {
      wallPaletteId: store.wallPaletteId, floorPaletteId: store.floorPaletteId,
      rugPaletteId: store.rugPaletteId, catId: store.catId,
    });
    props.onCustomizingChange?.(true);
    resetCamera();
  };
  useEffect(() => {
    if (!(props.posterBookId || props.unlockedCollection) || useRoomEditor.getState().draft) return;
    const frame = requestAnimationFrame(beginEdit);
    return () => cancelAnimationFrame(frame);
  // Consume the incoming route target once, rather than reopening after editor changes.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.posterBookId, props.unlockedCollection]);

  const closeEdit = () => {
    props.onCustomizingChange?.(false);
  };

  useEffect(() => {
    let mounted = true;
    AccessibilityInfo.isReduceMotionEnabled().then(value => { if (mounted) setReduceMotion(value); });
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => { mounted = false; subscription.remove(); };
  }, []);


  const isScreenFocused = useRef(false);
  useFocusEffect(useCallback(() => {
    isScreenFocused.current = true;
    setIsActive(AppState.currentState === 'active');
    const subscription = AppState.addEventListener('change', value => setIsActive(value === 'active'));
    onCanvasReady?.();
    return () => {
      isScreenFocused.current = false;
      subscription.remove();
      setIsActive(false);
    };
  }, [onCanvasReady, setIsActive]));

  const captureFraming = useRef({ width, height: renderHeight, tile: captureTile, originY: captureOriginY });
  useLayoutEffect(() => {
    captureFraming.current = { width, height: renderHeight, tile: captureTile, originY: captureOriginY };
  }, [captureTile, captureOriginY, renderHeight, width]);

  const captureState: SceneState = {
    ...state, orbit: undefined, height: renderHeight, tile: captureTile, originY: captureOriginY,
    camera: { x: 0, y: 0, zoom: 1, rotation: 0 }, isLampOn: renderLampOn,
  };

  const [exportFrame, setExportFrame] = useState<number>();
  const snapshotCommit = useRef<(() => void) | null>(null);
  useLayoutEffect(() => {
    snapshotCommit.current?.();
    snapshotCommit.current = null;
  }, [snapshotMode, ambienceOverride, glSnapshotImage, exportFrame]);

  useEffect(() => {
    if (visit) return;
    const unregister = registerRoomSnapshotHandler(async options => {
      const waitForSnapshotCommit = (update: () => void) => new Promise<void>((resolve, reject) => {
        const timeout = setTimeout(() => {
          snapshotCommit.current = null;
          reject(new Error('A cena de captura não ficou pronta.'));
        }, 3000);
        snapshotCommit.current = () => {
          clearTimeout(timeout);
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()));
        };
        update();
      });

      const resetSnapshot = () => {
        setExportFrame(undefined);
        setGlSnapshotImage(null);
        setAmbienceOverride(null);
        setSnapshotMode(false);
      };
      try {
        const deadline = Date.now() + 4000;
        while ((!sceneReady.current || !isScreenFocused.current || AppState.currentState !== 'active') && Date.now() < deadline) {
          await new Promise(resolve => setTimeout(resolve, 80));
          if (options?.animation?.signal.aborted) return null;
        }
        if (!sceneReady.current || !isScreenFocused.current || AppState.currentState !== 'active') return null;
        if (options?.widget && useRoomEditor.getState().draft) return null;
        const generation = surfaceGeneration.current;
        captureNikoClock.set(nikoClock.get());
        await waitForSnapshotCommit(() => {
          setSnapshotMode(options?.portrait ? 'portrait' : 'square');
          setAmbienceOverride(options?.ambience ?? null);
        });
        if (!isScreenFocused.current || generation !== surfaceGeneration.current || AppState.currentState !== 'active') return null;
        const image = roomSceneRef.current?.snapshot({ ...captureFraming.current, isLampOn: useLibraryStore.getState().isLampOn || Boolean(useLibraryStore.getState().activeReadingTimer) || options?.ambience === 'night' }, options?.ambience);
        if (!isScreenFocused.current || generation !== surfaceGeneration.current || AppState.currentState !== 'active') return null;
        if (!image) throw new Error('Não foi possível ler a imagem 3D.');
        const animation = options?.animation;
        await waitForSnapshotCommit(() => {
          setGlSnapshotImage(image);
          if (animation) setExportFrame(0);
        });
        if (!isScreenFocused.current || generation !== surfaceGeneration.current || AppState.currentState !== 'active') return null;
        if (animation) {
          for (let frame = 0; frame < ROOM_STORY_FRAME_COUNT && !animation.signal.aborted; frame++) {
            if (!isScreenFocused.current || generation !== surfaceGeneration.current || AppState.currentState !== 'active') return null;
            if (frame > 0) await waitForSnapshotCommit(() => setExportFrame(frame));
            if (animation.signal.aborted || !isScreenFocused.current) break;
            // The async Skia API in build 25 dereferences a missing native view
            // when iOS detaches the canvas (for example, while opening a modal).
            // The synchronous API checks the registry and throws safely instead.
            const composed = snapshotCanvas.current?.makeImageSnapshot();
            if (!composed) throw new Error('Não foi possível compor o quadro da sala.');
            const file = new File(Paths.cache, 'nookly-room-story-frame.png');
            try {
              file.write(composed.encodeToBytes());
              await animation.appendFrame(file.uri, frame);
            } finally {
              if (file.exists) file.delete();
            }
          }
          return null;
        }
        const composed = snapshotCanvas.current?.makeImageSnapshot(options?.widget ? { x: 0, y: 0, width, height: Math.min(width, renderHeight) } : undefined);
        if (!isScreenFocused.current || generation !== surfaceGeneration.current || AppState.currentState !== 'active') return null;
        if (!composed) throw new Error('Não foi possível compor a sala.');
        if (options?.widget && useRoomEditor.getState().draft) return null;
        const file = new File(Paths.cache, `room-share-${Date.now()}.png`);
        file.write(composed.encodeToBytes());
        return file.uri;
      } finally {
        resetSnapshot();
      }
    });
    return unregister;
  }, [snapshotCanvas, captureNikoClock, nikoClock, width, renderHeight, visit]);
  useEffect(() => { if (!visit) clearRoomSnapshotCache(); }, [visit, layout, books, wallPaletteId, floorPaletteId, catId, ambienceMode, isLampOn, rugPaletteId, bookcasePaletteId, windowStyleId, deskBookIds, referenceBookId, timerBookId, width, height]);

  const cycleAmbience = () => {
    const next = { auto: 'day', day: 'sunset', sunset: 'night', night: 'auto' } as const;
    if (process.env.EXPO_OS === 'ios') void Haptics.selectionAsync();
    if (visit) setLighting(next[ambienceMode]);
    else useLibraryStore.getState().setAmbienceMode(next[ambienceMode]);
  };
  const selectedPiece = pieces.find((piece) => piece.id === editor.selectedId);
  const selectedFootprint = panelOpen && selectedPiece ? footprintCorners(selectedPiece, state) : null;
  const supportHighlights = panelOpen && selectedPiece?.surface === 'support' ? pieces.flatMap(support => roomSupportSurfaces(support).filter(area => {
    const b = pieceBounds(selectedPiece);
    return b.max[1] <= area.clearance && b.max[0] - b.min[0] <= area.x1-area.x0 && b.max[2]-b.min[2] <= area.z1-area.z0;
  }).map(area => {
    const corners = [[area.x0, area.z0], [area.x1, area.z0], [area.x1, area.z1], [area.x0, area.z1]].map(([x,z]) => {
      const probe: RoomPiece = { ...selectedPiece, supportId: support.id, supportSurfaceId: area.id, position: [x, area.height, z] };
      return worldRoomPiece(probe, pieces).position;
    });
    return { id: support.id + area.id, corners };
  })) : [];
  const lampPiece = pieces.find((piece) => piece.category === 'lamp');

  const roomControlSurface = {
    backgroundColor: garden.surface,
    borderColor: garden.line,
  };
  const roomControl = (label: string, icon: keyof typeof Ionicons.glyphMap, onPress: () => void, value?: string) => (
    <Pressable accessibilityRole="button" accessibilityLabel={label}
      accessibilityValue={value ? { text: value } : undefined} onPress={onPress}
      style={styles.control}>
      {({ pressed }) => (
        <View style={[styles.controlGlyph, pressed && { backgroundColor: garden.raised }]}>
          <Ionicons name={icon} size={19} color={value ? garden.accent : gardenInk.text} accessible={false} />
        </View>
      )}
    </Pressable>
  );

  return (
    <View
      onLayout={(event: LayoutChangeEvent) => {
        const { width: nextWidth, height: nextHeight } = event.nativeEvent.layout;
        setMeasuredSize(current => Math.abs(current.width - nextWidth) < 0.5 && Math.abs(current.height - nextHeight) < 0.5
          ? current
          : { width: nextWidth, height: nextHeight });
      }}
      style={[styles.container, { backgroundColor: garden.edge }]}
    >
      {focused && <StatusBar style="light" />}
      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        <RoomGarden width={width} height={height} phase={scene} rotation={committedAngle} transform={gardenTransform} reduced={reduceMotion} />
      </Canvas>
      <GestureDetector gesture={sceneGesture}>
      <View ref={canvasRef} collapsable={false} style={StyleSheet.absoluteFill}>
        <Animated.View style={[StyleSheet.absoluteFill, cameraStyle]}>
          {(!cat || catReady) && <CozyRoom3DScene
            key={`room-gl-${surfaceVersion}-${props.retryVersion ?? 0}`}
            ref={roomSceneRef}
            visiting={Boolean(visit)}
            modelCache={roomModelCache}
            layout={layout}
            books={state.books}
            referenceBookId={referenceBookId}
            timerBookId={timerBookId}
            deskBookIds={deskBookIds}
            width={width}
            height={height}
            originY={originY}
            tile={tile}
            orbitAngle={orbitAngle}
            isNight={isNight}
            isSunset={isSunset}
            isLampOn={isLampOn}
            isActive={isActive && !panelOpen}
            reduceMotion={reduceMotion}
            wallPaletteId={wallPaletteId}
            floorPaletteId={floorPaletteId}
            rugPaletteId={rugPaletteId}
            bookcasePaletteId={bookcasePaletteId}
            windowStyleId={windowStyleId}
            onReady={() => {
              const generation = surfaceGeneration.current;
              requestAnimationFrame(() => requestAnimationFrame(() => {
                if (sceneReady.current || generation !== surfaceGeneration.current) return;
                sceneReady.current = true;
                setSurfaceHidden(false);
                onFurnitureReady?.();
                onSceneReady?.();
              }));
            }}
            onError={() => props.onSceneError?.()}
            style={{ position: 'absolute', left: 0, top: 0, width, height, opacity: surfaceHidden ? 0 : 1 }}
          />}
          <Canvas key={`room-skia-${surfaceVersion}-${props.retryVersion ?? 0}`} style={[StyleSheet.absoluteFill, surfaceHidden && styles.hiddenSurface]}>
            {lampPiece && state.isLampOn ? <LampAtmosphere piece={lampPiece} state={state} night={isNight} animate={isActive && !panelOpen && !reduceMotion} /> : null}
            <Group>
              {cat ? <NikoMotion walkAtlas={walkAtlas} descentAtlas={descentAtlas} jumpAtlas={jumpAtlas} atlas={panelOpen || reduceMotion ? null : motionAtlas}
                route={nikoRoute.length ? nikoRoute : [{ x: cat.position[0], y: 0.09, z: cat.position[2] }]}
                clock={nikoClock} animateSleep={isActive && !reduceMotion} state={state} night={isNight} variant={catId}
                sleeping={<CatSprite piece={cat} state={state} catVariant={catId} night={isNight}
                  animate={isActive && !panelOpen && !reduceMotion} atlas={catAtlas} fallback={catFallback} />} /> : null}
            </Group>
            {supportHighlights.map(area => <OrbitOutline key={area.id} points={area.corners} state={state} color="#71805B" opacity={.5} strokeWidth={1.5} />)}
              {selectedFootprint ? <OrbitOutline points={selectedFootprint} state={state} color={editor.invalid ? '#bf4e43' : '#738b5e'} strokeWidth={2} opacity={0.92} /> : null}
          </Canvas>
        </Animated.View>
      </View>
      </GestureDetector>
      {snapshotMode && (
        <Canvas pointerEvents="none" ref={snapshotCanvas} style={{ position: 'absolute', width, height: snapshotHeight, opacity: 0 }}>
          <RoomGarden width={width} height={snapshotHeight} phase={ambienceOverride ?? scene} transform={captureTransform} reduced />
          <Group transform={[{ translateY: snapshotTop }]}>
            {glSnapshotImage ? <SkiaImage image={glSnapshotImage} x={0} y={0} width={width} height={renderHeight} fit="fill" /> : null}
            {snapshotMode && exportFrame !== undefined && (
              <Rect x={0} y={0} width={width} height={renderHeight} opacity={0.035 * (1 - Math.cos(exportFrame / ROOM_STORY_FRAME_COUNT * Math.PI * 2)) / 2}>
                <RadialGradient c={vec(width * 0.5, renderHeight * 0.43)} r={width * 0.45}
                  colors={['#FFD49A', '#FFD49A00']} />
              </Rect>
            )}
            {lampPiece && captureState.isLampOn ? <LampAtmosphere piece={lampPiece} state={captureState} night={captureNight} animate={false} /> : null}
            {cat ? <>
              <Group opacity={captureSleeping}>
                <CatSprite piece={cat} state={captureState} catVariant={catId} night={captureNight} exportPhase={snapshotMode && exportFrame !== undefined ? exportFrame / ROOM_STORY_FRAME_COUNT : undefined} animate={false} atlas={catAtlas} fallback={catFallback} />
              </Group>
              <Group opacity={captureMoving}>
                <NikoMotion walkAtlas={walkAtlas} descentAtlas={descentAtlas} jumpAtlas={jumpAtlas} atlas={motionAtlas} route={nikoRoute.length ? nikoRoute : [{ x: cat.position[0], y: 0.09, z: cat.position[2] }]} clock={captureNikoClock} state={captureState} night={captureNight} variant={catId} exportPhase={snapshotMode && exportFrame !== undefined ? exportFrame / ROOM_STORY_FRAME_COUNT : undefined} />
              </Group>
            </> : null}
          </Group>
        </Canvas>
      )}
      {!panelOpen && !timer ? (
        <View style={[styles.header, { top: insets.top + 8, left: insets.left + 18, right: insets.right + 18 }]}>
          {visit && <ScreenBackButton isNight={isNight} onPress={visit.onBack} />}
          <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={[styles.title, visit && {marginLeft:10}]}>{visit ? '@'+visit.room.publicProfile.handle : 'nookly'}</Text>
          <View style={[styles.controlGroup, roomControlSurface]}>
            {roomControl('Alternar iluminação', AMBIENCE_ICONS[ambienceMode], cycleAmbience,
              AMBIENCE_LABELS[ambienceMode])}
            {roomControl('Reenquadrar quarto', 'scan-outline', () => resetCamera(true))}
            {!visit && <View style={[styles.controlDivider, { backgroundColor: roomControlSurface.borderColor }]} />}
            {props.onOpenInsights && roomControl('Insights de leitura', 'stats-chart-outline', props.onOpenInsights)}
            {!visit && roomControl('Personalizar quarto', 'color-palette-outline', beginEdit)}
            {props.onShare && roomControl('Compartilhar quarto', 'share-outline', props.onShare)}
          </View>
        </View>
      ) : panelOpen ? <RoomEditorPanel posterBookId={props.posterBookId} unlockedCollection={props.unlockedCollection} onUnlockTargetHandled={props.onUnlockTargetHandled} isNight={isNight} onClose={closeEdit} panelHeight={editorPanelHeight} progress={editorPanelProgress} onPanelOpen={handleEditorPanelOpen} /> : null}

    </View>
  );
}

export const IsometricScene = IsometricSkiaScene;

const styles = StyleSheet.create({
  hiddenSurface: { opacity: 0 },
  container: { flex: 1, overflow: 'hidden' },
  header: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 2 },
  controlGroup: { flexDirection: 'row', borderRadius: radii.full, borderWidth: StyleSheet.hairlineWidth },
  controlDivider: { width: StyleSheet.hairlineWidth, height: 20, alignSelf: 'center' },
  control: { width: 44, height: 44, borderRadius: radii.full, alignItems: 'center', justifyContent: 'center' },
  controlGlyph: { width: 32, height: 32, borderRadius: radii.full, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, textAlign: 'left', color: gardenInk.text, fontSize: 22, fontWeight: nooklyWordmark.fontWeight, letterSpacing: 22 * nooklyWordmark.tracking },
});
