export type IsometricCamera = { x: number; y: number; zoom: number; rotation?: number };

// Only one GL submission in flight. Keep the latest gesture sample until it returns.
export function nextOrbitAngle(target: number, requested: number, committed: number) {
  'worklet';
  return requested === committed && target !== committed ? target : null;
}

export function projectRoomPoint(
  point: { x: number; y: number; z: number },
  viewport: { width: number; height: number; originY?: number },
  tile: number,
  camera: IsometricCamera,
) {
  'worklet';
  // Match the camera orbit: screen-right is (sin azimuth, 0, -cos azimuth).
  const angle = -(camera.rotation ?? 0);
  const x = point.x * Math.cos(angle) - point.z * Math.sin(angle);
  const z = point.x * Math.sin(angle) + point.z * Math.cos(angle);
  return {
    x: viewport.width / 2 + camera.x + (x - z) * tile * camera.zoom / 2,
    y: (viewport.originY ?? viewport.height / 2) + camera.y + (x + z) * tile * camera.zoom / 4 - point.y * tile * Math.sqrt(3 / 8) * camera.zoom,
  };
}

export function unprojectScreenDelta(dx: number, dy: number, tile: number, zoom: number, rotation = 0) {
  const scale = tile * zoom;
  const x = (dx + 2 * dy) / scale;
  const z = (2 * dy - dx) / scale;
  return { x: x * Math.cos(rotation) - z * Math.sin(rotation), z: x * Math.sin(rotation) + z * Math.cos(rotation) };
}

// Solve movement on the wall plane, including height, using the current camera.
export function unprojectWallDelta(dx: number, dy: number, tile: number, zoom: number, rotation: number, surface: 'back-wall' | 'left-wall') {
  const axis = surface === 'back-wall' ? { x: 1, y: 0, z: 0 } : { x: 0, y: 0, z: 1 };
  const basis = projectRoomPoint(axis, { width: 0, height: 0 }, tile, { x: 0, y: 0, zoom, rotation });
  // A wall viewed edge-on has no usable horizontal drag axis.
  const horizontal = Math.abs(basis.x) > tile * zoom * 0.05 ? dx / basis.x : 0;
  const height = (basis.y * horizontal - dy) / (tile * zoom * Math.sqrt(3 / 8));
  return { horizontal, height };
}

// The garden is drawn in a diamond 600 units wide, including the floor footprint.
export function gardenTransformAt(x: number, y: number, floorWidth: number) {
  'worklet';
  return [{ translateX: x }, { translateY: y }, { scale: floorWidth / 600 }];
}

// Shift an upright sprite from its neutral projection without rotating its artwork.
export function orbitOffset(x: number, z: number, tile: number, angle: number) {
  'worklet';
  const dx = (x - z) * tile / 2;
  const dy = (x + z) * tile / 4;
  const cos = Math.cos(angle) - 1;
  const sin = Math.sin(angle);
  return { x: dx * cos + 2 * dy * sin, y: dy * cos - dx * sin / 2 };
}
