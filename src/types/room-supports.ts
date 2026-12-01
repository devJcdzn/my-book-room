import { decorModel } from './room-decor';
import { pieceBounds, roomFloorLift, roomFurnitureScale, type RoomPiece, type RoomPosition } from './room-layout';

const H = Math.sqrt(2 / 3);
export type SupportSurface = { id: string; name: string; x0: number; x1: number; z0: number; z1: number; height: number; clearance: number; books?: boolean };
const surface = (id: string, name: string, width: number, depth: number, height: number, clearance = 2): SupportSurface =>
  ({ id, name, x0: -width / 2, x1: width / 2, z0: -depth / 2, z1: depth / 2, height, clearance });

export function roomSupportSurfaces(piece: RoomPiece): SupportSurface[] {
  if (piece.surface !== 'floor') return [];
  if (piece.modelId === 'side-table-support') return [surface('top', 'Tampo', .61, .51, .70 * H)];
  if (piece.modelId === 'mare-stone-pedestal') return [surface('top', 'Topo da coluna', .48, .48, .72)];
  if (piece.category === 'desk') return [surface('top', 'Tampo', 1.68, .88, piece.modelId === 'teahouse-desk' ? .531 : .980)];
  if (piece.modelId === 'low-shelf-support') return [
    { ...surface('shelf-0', 'Prateleira 1 — inferior', 1.08, .39, .10 * H, .425 * H), books: true },
    { ...surface('shelf-1', 'Prateleira 2', 1.08, .39, .575 * H, .475 * H), books: true },
    surface('top', 'Topo da estante', 1.16, .41, 1.10 * H),
  ];
  if (piece.category !== 'bookcase') return [];
  const model = piece.modelId;
  const library = model === 'library-bookcase', atelier = model === 'atelier-bookcase', tea = model === 'teahouse-bookcase';
  const levels = tea ? 2 : 4;
  const surfaces: SupportSurface[] = [];
  for (let level = 0; level < levels; level++) {
    const height = (tea ? .60 + level * .47 : library && level > 0 ? .76 + (level - 1) * .63 : (atelier || model === 'observatory-bookcase' || library ? .13 : .08) + level * .63) * H;
    const divider = atelier ? (level % 2 === 0 ? -.24 : .24) : model === 'botanic-bookcase' && level % 2 === 0 ? (level === 0 ? .15 : -.15) : undefined;
    const edge = library ? .60 : .65;
    const niches = divider === undefined ? [[-edge, edge]] : [[-edge, divider - .065], [divider + .065, edge]];
    niches.forEach(([x0, x1], niche) => surfaces.push({ id: `shelf-${level}-${niche}`, name: `Prateleira ${level + 1}${niches.length > 1 ? niche === 0 ? ' — esquerda' : ' — direita' : level === 0 ? ' — inferior' : ''}`, x0, x1, z0: -.20, z1: .22, height, clearance: tea ? (level === 1 ? .265 : .335) : model === 'observatory-bookcase' && level === 3 ? .18 : .445, books: true }));
  }
  surfaces.push(model === 'observatory-bookcase' ? surface('top', 'Topo da estante', .37, .50, 2.089) : surface('top', 'Topo da estante', 1.46, .50, tea ? 1.208 : 2.123));
  return surfaces;
}

export function worldRoomPiece(piece: RoomPiece, pieces: RoomPiece[]): RoomPiece {
  if (!piece.supportId) return piece;
  const support = pieces.find(item => item.id === piece.supportId);
  if (!support) return piece;
  const scale = roomFurnitureScale(support), c = Math.cos(support.rotation), s = Math.sin(support.rotation);
  const [x, y, z] = piece.position;
  return { ...piece, rotation: piece.rotation + support.rotation, position: [
    support.position[0] + scale * (x * c + z * s),
    support.position[1] + roomFloorLift(pieces, support) + y * scale,
    support.position[2] + scale * (-x * s + z * c),
  ] };
}

export function localSupportPosition(world: RoomPosition, support: RoomPiece, pieces: RoomPiece[]): RoomPosition {
  const scale = roomFurnitureScale(support), dx = world[0] - support.position[0], dz = world[2] - support.position[2];
  const c = Math.cos(support.rotation), s = Math.sin(support.rotation);
  return [(dx * c - dz * s) / scale, (world[1] - support.position[1] - roomFloorLift(pieces, support)) / scale, (dx * s + dz * c) / scale];
}

export function supportedRect(piece: RoomPiece, scale = 1) {
  const b = pieceBounds(piece), c = Math.cos(piece.rotation), s = Math.sin(piece.rotation);
  const points = [[b.min[0], b.min[2]], [b.min[0], b.max[2]], [b.max[0], b.min[2]], [b.max[0], b.max[2]]]
    .map(([x, z]) => [piece.position[0] + (x * c + z * s) / scale, piece.position[2] + (-x * s + z * c) / scale]);
  return { x0: Math.min(...points.map(p => p[0])), x1: Math.max(...points.map(p => p[0])), z0: Math.min(...points.map(p => p[1])), z1: Math.max(...points.map(p => p[1])) };
}

export function validSupportedPiece(piece: RoomPiece, pieces: RoomPiece[]): boolean {
  const support = pieces.find(p => p.id === piece.supportId && p.id !== piece.id && !p.supportId);
  const area = support && roomSupportSurfaces(support).find(s => s.id === piece.supportSurfaceId);
  if (!support || !area || (piece.category !== 'plant' && decorModel(piece.modelId)?.placement !== 'support')) return false;
  const b = pieceBounds(piece), scale = roomFurnitureScale(support), r = supportedRect(piece, scale);
  if (r.x0 < area.x0 - .001 || r.x1 > area.x1 + .001 || r.z0 < area.z0 - .001 || r.z1 > area.z1 + .001 || Math.abs(piece.position[1] - area.height) > .005 || b.max[1] / scale > area.clearance) return false;
  const world = worldRoomPiece(piece, pieces);
  if (world.position[1] + b.max[1] > 3.4) return false;
  return !pieces.some(other => {
    if (other.id === piece.id || other.supportId !== support.id || other.supportSurfaceId !== area.id) return false;
    const o = supportedRect(other, scale);
    return r.x0 < o.x1 + .015 && r.x1 > o.x0 - .015 && r.z0 < o.z1 + .015 && r.z1 > o.z0 - .015;
  });
}

export function findSupportPlacement(piece: RoomPiece, pieces: RoomPiece[], supportId?: string, surfaceId?: string): RoomPiece | undefined {
  for (const support of pieces) {
    if (supportId && support.id !== supportId) continue;
    for (const area of roomSupportSurfaces(support)) {
      if (surfaceId && area.id !== surfaceId) continue;
      for (const rotation of [piece.rotation, piece.rotation + Math.PI / 2])
      for (let z = area.z0 + .05; z < area.z1; z += .05) for (let x = area.x0 + .05; x < area.x1; x += .05) {
        const candidate: RoomPiece = { ...piece, rotation, surface: 'support', supportId: support.id, supportSurfaceId: area.id, position: [x, area.height, z] };
        if (validSupportedPiece(candidate, pieces)) return candidate;
      }
    }
  }
}

export function freeShelfSpans(area: SupportSurface, supportId: string, pieces: RoomPiece[]): [number, number][] {
  let spans: [number, number][] = [[area.x0, area.x1]];
  for (const piece of pieces.filter(p => p.supportId === supportId && p.supportSurfaceId === area.id)) {
    const r = supportedRect(piece);
    spans = spans.flatMap(([a, b]) => r.x1 + .025 <= a || r.x0 - .025 >= b ? [[a, b] as [number, number]] : [
      ...(r.x0 - .025 > a ? [[a, r.x0 - .025] as [number, number]] : []),
      ...(r.x1 + .025 < b ? [[r.x1 + .025, b] as [number, number]] : []),
    ]);
  }
  return spans;
}
