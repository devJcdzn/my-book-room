import { supportedRect } from '@/src/types/room-supports';
import { DESK_BOOK_OFFSETS, pieceBounds, roomDeskHeight, roomFurnitureScale, roomFloorLift, transformRoomPoint, type RoomLayout, type RoomPiece } from '@/src/types/room-layout';

export type NikoPoint = { x: number; y: number; z: number };
export const NIKO_CURIOUS_MS = 1300;
export const NIKO_REST_MS = 20 * 60_000;
export const NIKO_YAWN_MS = 900;
export const NIKO_STEP_MS = 210;
export const NIKO_JUMP_MS = 560;

export function nikoTravelDuration(pointCount: number) {
  'worklet';
  return pointCount > 1 ? (pointCount - 2) * NIKO_STEP_MS + NIKO_JUMP_MS : 0;
}

export function findNikoRoute(layout: RoomLayout, cat: RoomPiece, canJump = true, scaleFactor = 1): NikoPoint[] {
  const desk = layout.pieces.find(piece => piece.category === 'desk');
  if (!desk) return [];
  const step = 0.25;
  const clearance = 0.19 * Math.max(1, scaleFactor);
  const limit = layout.roomSize / 2 - clearance - 0.03;
  const origin = { x: cat.position[0], y: 0, z: cat.position[2] };
  const obstacles = layout.pieces.filter(piece => piece.surface === 'floor' && !['cat', 'pillow', 'rug'].includes(piece.category))
    .map(piece => ({ piece, bounds: pieceBounds(piece), c: Math.cos(piece.rotation), s: Math.sin(piece.rotation) }));
  const free = (x: number, z: number, jumping = false) => Math.abs(x) <= limit && Math.abs(z) <= limit && !obstacles.some(({ piece, bounds, c, s }) => {
    if (jumping && piece.id === desk.id) return false;
    const dx = x - piece.position[0];
    const dz = z - piece.position[2];
    const u = dx * c - dz * s;
    const v = dx * s + dz * c;
    return u > bounds.min[0] - clearance && u < bounds.max[0] + clearance && v > bounds.min[2] - clearance && v < bounds.max[2] + clearance;
  });
  if (!free(origin.x, origin.z)) return [];
  const scale = roomFurnitureScale(desk);
  const tabletop = pieceBounds(desk);
  const plants = layout.pieces.filter(piece => piece.surface === 'desk' || (piece.supportId === desk.id && piece.supportSurfaceId === 'top'));
  const reserved = [
    ...DESK_BOOK_OFFSETS.slice(0, 2).map(([x, z], index) => ({
      x: x * scale, z: z * scale, width: index === 0 ? 0.36 * scale : 0.15, depth: index === 0 ? 0.28 : 0.22,
    })),
    ...plants.map(plant => {
      const rect = supportedRect(plant, scale);
      return {
        x: (rect.x0 + rect.x1) * scale / 2, z: (rect.z0 + rect.z1) * scale / 2,
        width: (rect.x1 - rect.x0) * scale / 2,
        depth: (rect.z1 - rect.z0) * scale / 2,
      };
    }),
  ];
  const screenX = (x: number, z: number) => {
    const [worldX, , worldZ] = transformRoomPoint([x, 0, z], desk);
    return (worldX - worldZ) / Math.SQRT2;
  };
  const catWidth = 0.20 * scaleFactor;
  const catDepth = 0.15 * scaleFactor;
  const { min, max } = tabletop;
  const spots: { x: number; z: number; score: number }[] = [];
  for (let x = min[0] + catWidth + 0.025; canJump && x <= max[0] - catWidth - 0.025; x += 0.08) {
    for (let z = min[2] + catDepth + 0.09; z <= max[2] - catDepth - 0.09; z += 0.06) {
      const clearance = Math.min(...reserved.map(item => Math.hypot(
        Math.max(0, Math.abs(x - item.x) - item.width),
        Math.max(0, Math.abs(z - item.z) - item.depth),
      )));
      if (clearance < catDepth + 0.025 || reserved.some(item => Math.abs(x - item.x) < item.width + catWidth && Math.abs(z - item.z) < item.depth + catDepth)) continue;
      const plantOverlap = reserved.slice(2).reduce((penalty, plant) => {
        const plantHalfWidth = (plant.width + plant.depth) / Math.SQRT2;
        const separation = Math.abs(screenX(x, z) - screenX(plant.x, plant.z));
        return penalty + Math.max(0, catWidth + plantHalfWidth + 0.06 - separation);
      }, 0);
      spots.push({ x, z, score: Math.hypot(x * 0.35, z * 2) - Math.min(clearance, 0.45) * 0.3 + plantOverlap * 3 });
    }
  }
  const tabletopY = roomDeskHeight(desk.modelId) * Math.sqrt(2 / 3) * scale + roomFloorLift(layout.pieces, desk);
  const approaches = (spots.length ? spots : [{ x: 0, z: 0, score: 0 }]).flatMap(({ x, z, score }) => {
    const [lx, ly, lz] = transformRoomPoint([x, tabletopY, z], desk);
    return [
      { x: min[0] - 0.42, z, distance: x - min[0] },
      { x: max[0] + 0.42, z, distance: max[0] - x },
      { x, z: min[2] - 0.42, distance: z - min[2] },
      { x, z: max[2] + 0.42, distance: max[2] - z },
    ].filter(edge => !spots.length || edge.distance <= 0.45).flatMap(edge => {
      const [x, , z] = transformRoomPoint([edge.x, 0, edge.z], desk);
      if (!free(x, z) || (spots.length && ![0.25, 0.5, 0.75, 1].every(t =>
        free(x + (lx - x) * t, z + (lz - z) * t, true)))) return [];
      return [{ x, y: 0, z, score, landing: spots.length ? { x: lx, y: ly, z: lz } : null }];
    });
  });
  if (!approaches.length) return [];
  const queue = [{ i: 0, j: 0, previous: -1, steps: 0 }];
  const visited = new Set(['0,0']);
  let best: { cursor: number; takeoff: typeof approaches[number]; cost: number } | undefined;
  const lowestScore = Math.min(...approaches.map(target => target.score));
  for (let cursor = 0; cursor < queue.length; cursor++) {
    const { i, j, steps } = queue[cursor];
    if (best && lowestScore + steps * 0.045 >= best.cost) break;
    const x = origin.x + i * step;
    const z = origin.z + j * step;
    for (const takeoff of approaches) {
      const cost = takeoff.score + steps * 0.045;
      if (best && cost >= best.cost) continue;
      if (Math.hypot(x - takeoff.x, z - takeoff.z) > step || !free((x + takeoff.x) / 2, (z + takeoff.z) / 2)) continue;
      best = { cursor, takeoff, cost };
    }
    for (const [di, dj] of [[0, 1], [1, 0], [0, -1], [-1, 0]]) {
      const key = `${i + di},${j + dj}`;
      if (visited.has(key) || !free(x + di * step, z + dj * step) || !free(x + di * step / 2, z + dj * step / 2)) continue;
      visited.add(key);
      queue.push({ i: i + di, j: j + dj, previous: cursor, steps: steps + 1 });
    }
  }
  if (!best) return [];
  const { takeoff } = best;
  const route: NikoPoint[] = [];
  for (let index = best.cursor; index >= 0; index = queue[index].previous) {
    route.push({ x: origin.x + queue[index].i * step, y: 0, z: origin.z + queue[index].j * step });
  }
  route.reverse();
  const last = route[route.length - 1];
  if (Math.hypot(last.x - takeoff.x, last.z - takeoff.z) > 0.001) {
    route.push({ x: takeoff.x, y: 0, z: takeoff.z });
  }
  route.push(takeoff.landing ?? { x: takeoff.x, y: 0, z: takeoff.z });
  return route;
}

// The last segment is reserved for the jump or a pause on the floor.
export function petPose(route: NikoPoint[], elapsed: number, returnAt: number, rabbit: boolean) {
  'worklet';
  const duration = nikoTravelDuration(route.length);
  const returning = elapsed >= returnAt;
  const time = returning ? duration - (elapsed - returnAt) : elapsed - NIKO_CURIOUS_MS;
  const travelling = time >= 0 && time < duration;
  const walk = Math.max(0, duration - NIKO_JUMP_MS);
  const progress = Math.max(0, Math.min(time, walk)) / NIKO_STEP_MS
    + Math.max(0, Math.min(1, (time - walk) / NIKO_JUMP_MS));
  const index = Math.max(0, Math.min(route.length - 2, Math.floor(progress)));
  const a = route[index];
  const b = route[index + 1] ?? a;
  const t = duration ? progress - index : 0;
  const jump = b.y > 0 && index === route.length - 2;
  const moving = travelling && (a.x !== b.x || a.z !== b.z || a.y !== b.y);
  const lift = moving ? Math.sin(Math.PI * t) * (jump ? 0.36 : rabbit ? 0.105 : 0) : 0;
  // Lock footfalls to travelled steps, including a reversal mid-stride.
  const position = Math.min(walk, Math.max(0, time));
  const stride = returning ? walk - position : position;
  const cycle = Math.floor(stride * 2 / NIKO_STEP_MS) % 4;
  const flight = returning ? 1 - t : t;
  const frame = jump || rabbit
    ? (flight < 0.2 ? 6 : flight < 0.72 ? 5 : 8)
    : 5 + cycle;
  const asleep = elapsed < 0 || (returning && time <= 0) || (!duration && elapsed >= NIKO_CURIOUS_MS);
  return {
    x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t,
    y: a.y + (b.y - a.y) * t, lift, moving, asleep,
    dx: (b.x - a.x) * (returning ? -1 : 1), dz: (b.z - a.z) * (returning ? -1 : 1),
    frame: moving ? frame : elapsed < 180 ? 1
      : elapsed < 880 || elapsed >= returnAt - NIKO_YAWN_MS ? 4 : 2,
  };
}
