import { CAT_OPTIONS, petScale, petSettings, petLighting } from '../src/types/room-customization';
import { findNikoRoute, nikoTravelDuration, petPose } from '../src/components/room/niko-route';
import assert from 'node:assert/strict';
import test from 'node:test';
import { createDefaultRoomLayout, isRoomPlacementValid, normalizeRoomLayout, transformRoomPoint, DESK_ORIGIN, BOOKCASE_ORIGIN } from '../src/types/room-layout';
import { useRoomEditor } from '../src/store/room-editor-store';
import { createCloudLibrarySnapshot } from '../src/services/library-sync';
import { getCurrentLibrarySnapshot, normalizePersistedState, useLibraryStore } from '../src/store/library-store';

test('legacy room migrates models and preserves photos and poster independently',()=>{
  const layout=normalizeRoomLayout(undefined,{leftWallItem:'poster',leftWallPosterBookId:'book-1',pictureFramePhotoUri:'file:///photo.jpg'});
  assert.equal(layout.pieces.length,10);
  assert.equal(layout.pieces.find(p=>p.id==='frame')?.photoUri,'file:///photo.jpg');
  assert.equal(layout.pieces.find(p=>p.id==='poster')?.bookId,'book-1');
  assert.deepEqual(normalizeRoomLayout(normalizeRoomLayout(layout)),normalizeRoomLayout(layout));
  for(const piece of layout.pieces) assert.equal(isRoomPlacementValid(piece,layout.pieces,layout.roomSize),true,piece.id);
});
test('placement rejects collisions and walls but allows the rug under furniture',()=>{
  const {pieces,roomSize}=createDefaultRoomLayout();
  const desk=pieces.find(p=>p.id==='desk')!;
  assert.equal(isRoomPlacementValid({...desk,position:[3,0,3]},pieces,roomSize),false);
  assert.equal(isRoomPlacementValid({...desk,position:[1.8,0,-2.55]},pieces,roomSize),false);
  assert.equal(isRoomPlacementValid(desk,pieces,roomSize),true);
  const frame=pieces.find(p=>p.id==='frame')!;
  assert.equal(isRoomPlacementValid({...frame,position:[0,3.4,-3.53]},pieces,roomSize),false);
  assert.equal(isRoomPlacementValid({...frame,id:'duplicate'},pieces,roomSize),false);
});
test('editor cancels without persisting and keeps the last valid position',()=>{
  const saved=createDefaultRoomLayout();
  useRoomEditor.getState().begin(saved);
  const desk=saved.pieces.find(p=>p.id==='desk')!;
  assert.equal(useRoomEditor.getState().update({...desk,position:[0,0,0]}),true);
  assert.equal(useRoomEditor.getState().update({...desk,position:[1.8,0,-2.55]}),false);
  assert.deepEqual(useRoomEditor.getState().draft?.pieces.find(p=>p.id==='desk')?.position,[0,0,0]);
  assert.notDeepEqual(saved.pieces.find(p=>p.id==='desk')?.position,[0,0,0]);
  useRoomEditor.getState().close();
  assert.equal(useRoomEditor.getState().draft,null);
});
test('books follow rotated desk and shelf anchors',()=>{
  const layout=createDefaultRoomLayout();
  const desk={...layout.pieces.find(p=>p.id==='desk')!,position:[1,0,1] as [number,number,number],rotation:Math.PI/2};
  const result=transformRoomPoint([DESK_ORIGIN[0]+1,1.2,DESK_ORIGIN[2]],desk,DESK_ORIGIN);
  assert.ok(Math.abs(result[0]-1)<1e-9);
  assert.ok(Math.abs(result[2])<1e-9);
  const shelf=layout.pieces.find(p=>p.id==='bookcase')!;
  assert.equal(transformRoomPoint([1.45,.48,-2.61],shelf,BOOKCASE_ORIGIN)[1],.48);
});
test('snapshot stores layout; cloud strips all local frame photos',()=>{
  const state=normalizePersistedState({roomCustomizationVersion:1,roomLayout:createDefaultRoomLayout({pictureFramePhotoUri:'file:///private/photo.jpg'})});
  useLibraryStore.setState(state);
  const snapshot=getCurrentLibrarySnapshot();
  assert.equal(snapshot.roomLayout?.pieces.find(p=>p.id==='frame')?.photoUri,'file:///private/photo.jpg');
  assert.equal(JSON.stringify(createCloudLibrarySnapshot(snapshot)).includes('file:///'),false);
  assert.deepEqual(normalizePersistedState(snapshot).roomLayout,snapshot.roomLayout);
});
test('invalid saved pieces recover required furniture',()=>{
  const layout=normalizeRoomLayout({pieces:[{id:'broken',category:'desk',modelId:'natural-desk',surface:'floor',finish:'original',position:[NaN,0,0],rotation:0}]});
  assert.ok(layout.pieces.some(p=>p.id==='desk'));
  assert.ok(layout.pieces.every(p=>p.position.every(Number.isFinite)));
});
test('editor limits additional decoration and protects functional furniture',()=>{
  const layout=createDefaultRoomLayout();
  useRoomEditor.getState().begin(layout);
  useRoomEditor.getState().remove('desk');
  assert.ok(useRoomEditor.getState().draft?.pieces.some(p=>p.id==='desk'));
  const frame=layout.pieces.find(p=>p.id==='frame')!;
  const extras=Array.from({length:40-layout.pieces.length},(_,i)=>({...frame,id:`extra-${i}`}));
  useRoomEditor.setState({draft:{version:3,roomSize:12,pieces:[...layout.pieces,...extras]}});
  assert.equal(useRoomEditor.getState().add({...frame,id:'extra-40',position:[0,.8,-3.53]}),false);
  useRoomEditor.getState().restore();
  assert.deepEqual(normalizeRoomLayout(useRoomEditor.getState().draft),normalizeRoomLayout(createDefaultRoomLayout()));
  useRoomEditor.getState().close();
});
test('missing furniture never leaves an incomplete room after recovery',()=>{
  const layout=createDefaultRoomLayout();
  const saved={version:1,pieces:layout.pieces.filter(p=>p.category!=='bookcase').map(p=>p.category==='desk'?{...p,position:[1.5,0,-2.5]}:p)};
  const recovered=normalizeRoomLayout(saved);
  for(const category of ['desk','seat','bookcase','lamp','rug']) assert.ok(recovered.pieces.some(p=>p.category===category),category);
});

test('undo and redo preserve layouts and keep the saved room untouched', () => {
  const saved = createDefaultRoomLayout();
  const editor = useRoomEditor.getState();
  editor.begin(saved);
  const desk = saved.pieces.find(p => p.id === 'desk')!;
  editor.update({ ...desk, finish: 'walnut' });
  editor.update({ ...desk, finish: 'sage' });
  editor.undo();
  assert.equal(useRoomEditor.getState().draft?.pieces.find(p => p.id === 'desk')?.finish, 'walnut');
  editor.undo();
  assert.deepEqual(useRoomEditor.getState().draft, normalizeRoomLayout(saved));
  editor.redo();
  assert.equal(useRoomEditor.getState().draft?.pieces.find(p => p.id === 'desk')?.finish, 'walnut');
  assert.equal(saved.pieces.find(p => p.id === 'desk')?.finish, 'original');
  editor.update({ ...desk, finish: 'oak' });
  assert.equal(useRoomEditor.getState().future.length, 0);
  editor.close();
  assert.equal(useRoomEditor.getState().past.length, 0);
});

test('a continuous gesture creates one undo step and excludes invalid movement', () => {
  const saved = createDefaultRoomLayout();
  const editor = useRoomEditor.getState();
  editor.begin(saved);
  const desk = saved.pieces.find(p => p.id === 'desk')!;
  editor.beginMove();
  assert.equal(editor.update({ ...desk, position: [0, 0, -0.4] }), true);
  assert.equal(editor.update({ ...desk, position: [0, 0, -0.5] }), true);
  assert.equal(editor.update({ ...desk, position: [1.8, 0, -2.55] }), false);
  editor.endMove();
  assert.equal(useRoomEditor.getState().past.length, 1);
  editor.undo();
  assert.deepEqual(useRoomEditor.getState().draft, normalizeRoomLayout(saved));
  editor.redo();
  assert.deepEqual(useRoomEditor.getState().draft?.pieces.find(p => p.id === 'desk')?.position, [0, 0, -0.5]);
  editor.close();
});

test('removal and restore are undoable and selection stays valid', () => {
  const saved = createDefaultRoomLayout();
  const editor = useRoomEditor.getState();
  editor.begin(saved);
  editor.select('frame');
  editor.remove('frame');
  assert.ok(!useRoomEditor.getState().draft?.pieces.some(p => p.id === 'frame'));
  editor.undo();
  assert.ok(useRoomEditor.getState().draft?.pieces.some(p => p.id === 'frame'));
  const desk = saved.pieces.find(p => p.id === 'desk')!;
  editor.update({ ...desk, finish: 'walnut' });
  editor.restore();
  editor.undo();
  assert.equal(useRoomEditor.getState().draft?.pieces.find(p => p.id === 'desk')?.finish, 'walnut');
  editor.close();
});

test('precise movement follows the fixed camera and keeps each surface anchored', async () => {
  const { nudgeRoomPiece } = await import('../src/types/room-layout');
  const saved = createDefaultRoomLayout();
  const desk = saved.pieces.find(p => p.id === 'desk')!;
  assert.deepEqual(nudgeRoomPiece(desk, 'left').position, [-0.5, 0, 0.25]);
  assert.deepEqual(nudgeRoomPiece(nudgeRoomPiece(desk, 'left'), 'right').position, desk.position);
  const frame = saved.pieces.find(p => p.id === 'frame')!;
  assert.deepEqual(nudgeRoomPiece(frame, 'up').position, [-0.4, 1.65, frame.position[2]]);
  const leftFrame = { ...frame, surface: 'left-wall' as const, position: [-3.43, 2, 0.5] as [number, number, number] };
  assert.deepEqual(nudgeRoomPiece(leftFrame, 'left', 0.5).position, [-3.43, 2, 1]);
  const plant = saved.pieces.find(p => p.id === 'desk-plant')!;
  const movedPlant = nudgeRoomPiece(plant, 'up');
  assert.equal(movedPlant.surface, 'support');
  assert.deepEqual(movedPlant.position, [Math.round((plant.position[0] - .05) * 100) / 100, plant.position[1], Math.round((plant.position[2] - .05) * 100) / 100]);
});

test('existing rooms gain a cat without losing wall images or furniture', () => {
  const saved = createDefaultRoomLayout({ leftWallItem: 'poster', leftWallPosterBookId: 'book-cover', pictureFramePhotoUri: 'file:///photo.jpg' });
  const old = { ...saved, pieces: saved.pieces.filter(p => p.category !== 'cat') };
  const migrated = normalizeRoomLayout(old);
  for (const piece of normalizeRoomLayout(saved).pieces.filter(p => p.category !== 'cat')) {
    assert.deepEqual(migrated.pieces.find(p => p.id === piece.id), piece);
  }
  const cat = migrated.pieces.find(p => p.category === 'cat')!;
  assert.ok(isRoomPlacementValid(cat, migrated.pieces));
  const editor = useRoomEditor.getState();
  editor.begin(migrated);
  assert.equal(editor.update({ ...cat, position: [2.5, 0, 1.8] }), true);
  const moved = useRoomEditor.getState().draft!.pieces;
  assert.deepEqual(moved.find(p => p.category === 'cat')?.position, [2.5, 0, 1.8]);
  assert.deepEqual(moved.find(p => p.category === 'pillow')?.position, [2.5, 0, 1.8]);
  editor.remove(cat.id);
  assert.ok(useRoomEditor.getState().draft?.pieces.some(p => p.category === 'cat'));
  editor.close();
});

test('legacy cat placement finds a free spot without resetting rearranged furniture', () => {
  const saved = createDefaultRoomLayout();
  const pieces = saved.pieces.filter(p => p.category !== 'cat').map(p => p.category === 'desk' ? { ...p, position: [2.1, 0, 0.8] as [number, number, number] } : p);
  const migrated = normalizeRoomLayout({ version: 1, pieces });
  assert.deepEqual(migrated.pieces.find(p => p.id === 'desk')?.position, [2.1, 0, 0.8]);
  assert.ok(isRoomPlacementValid(migrated.pieces.find(p => p.category === 'cat')!, migrated.pieces));
});

test('camera gestures allow normal rotation and pinch while isolating piece dragging', async () => {
  const { shouldHandleRoomCameraGesture } = await import('../src/store/room-editor-store');
  assert.equal(shouldHandleRoomCameraGesture(false, false, 1, 20, 2), true);
  assert.equal(shouldHandleRoomCameraGesture(false, false, 2, 0, 0), true);
  assert.equal(shouldHandleRoomCameraGesture(false, false, 1, 2, 20), false);
  assert.equal(shouldHandleRoomCameraGesture(true, false, 1, 20, 2), false);
  assert.equal(shouldHandleRoomCameraGesture(true, false, 2, 0, 0), true);
  assert.equal(shouldHandleRoomCameraGesture(true, true, 1, 20, 2), true);
  const editor = useRoomEditor.getState();
  editor.begin(createDefaultRoomLayout());
  editor.setCameraMode(true);
  editor.select('cat');
  assert.equal(useRoomEditor.getState().cameraMode, false);
  editor.close();
});


test('appearance preview stays in the editor until saving and is discarded on cancel', () => {
  const editor = useRoomEditor.getState();
  const saved = useLibraryStore.getState();
  const appearance = {
    wallPaletteId: saved.wallPaletteId,
    floorPaletteId: saved.floorPaletteId,
    rugPaletteId: saved.rugPaletteId,
    catId: saved.catId,
  };
  editor.begin(saved.roomLayout, appearance);
  editor.setAppearance({ wallPaletteId: 'preview-wall', catId: 'gray-catnap' });
  assert.equal(useRoomEditor.getState().appearance?.wallPaletteId, 'preview-wall');
  assert.equal(useLibraryStore.getState().wallPaletteId, appearance.wallPaletteId);
  assert.equal(useLibraryStore.getState().catId, appearance.catId);
  assert.equal(appearance.wallPaletteId, saved.wallPaletteId);
  editor.close();
  assert.equal(useRoomEditor.getState().appearance, null);
  editor.begin(saved.roomLayout, appearance);
  assert.deepEqual(useRoomEditor.getState().appearance, appearance);
  editor.close();
});

test('Niko walks to the desk and lands on it in the default room and stays home without a desk', () => {
  const layout = createDefaultRoomLayout();
  const cat = layout.pieces.find(piece => piece.category === 'cat')!;
  const route = findNikoRoute(layout, cat);
  assert.ok(route.length > 1);
  assert.deepEqual(route[0], { x: cat.position[0], y: 0, z: cat.position[2] });
  assert.ok(route.at(-1)!.y > 0);
  assert.ok(route.slice(0, -1).every(point => point.y === 0 && Math.abs(point.x) < layout.roomSize / 2
    && Math.abs(point.z) < layout.roomSize / 2));
  assert.deepEqual(findNikoRoute({ ...layout, pieces: layout.pieces.filter(piece => piece.category !== 'desk') }, cat), []);
});

test('all pet coats survive sync with independent presence and personality', () => {
  assert.equal(CAT_OPTIONS.length, 11);
  for (const { id } of CAT_OPTIONS) {
    const saved = normalizePersistedState({ catId: id });
    assert.equal(saved.catId, id);
    assert.deepEqual(saved.pet, { name: '', personality: 'companion', presence: 'natural' });
    for (const personality of ['sleepy', 'companion', 'explorer'] as const) {
      for (const presence of ['subtle', 'natural', 'bold'] as const) {
        const pet = { name: 'Pipoca', personality, presence };
        const copy = normalizePersistedState(createCloudLibrarySnapshot({ ...saved, pet }));
        assert.deepEqual(copy.pet, pet);
        assert.equal(copy.catId, id);
      }
    }
  }
  assert.equal(petSettings({ name: 'a'.repeat(25) }).name.length, 20);
});

test('only cats jump and every walk returns to the original spot', () => {
  const layout = createDefaultRoomLayout();
  const cat = layout.pieces.find(piece => piece.category === 'cat')!;
  for (const species of ['cat', 'dog', 'rabbit']) {
    for (const scale of Object.values(petScale)) {
      const route = findNikoRoute(layout, cat, species === 'cat', scale);
      assert.ok(route.length > 2);
      if (species !== 'cat') assert.ok(route.every(p => p.y === 0));
      const duration = nikoTravelDuration(route.length);
      const pose = (time: number) => petPose(route, time, 20000, species === 'rabbit');
      assert.ok(pose(-1).asleep);
      assert.equal(pose(1405).lift > 0, species === 'rabbit');
      assert.equal(pose(15000).x, route.at(-1)!.x);
      const back = pose(20000 + duration);
      assert.ok(back.asleep);
      assert.equal(back.x, cat.position[0]);
      assert.equal(back.z, cat.position[2]);
    }
  }
});

test('pet preview and bed color undo together with the editor history', () => {
  const saved = getCurrentLibrarySnapshot();
  const editor = useRoomEditor.getState();
  const pet = petSettings({ name: 'Lua', presence: 'bold' });
  editor.begin(saved.roomLayout ?? createDefaultRoomLayout(), saved);
  editor.setAppearance({ catId: 'snow', pet });
  const bed = useRoomEditor.getState().draft!.pieces.find(piece => piece.category === 'pillow')!;
  assert.ok(editor.update({ ...bed, color: '#879675' }));
  editor.undo();
  assert.equal(useRoomEditor.getState().appearance?.catId, 'snow');
  editor.undo();
  assert.equal(useRoomEditor.getState().appearance?.catId, saved.catId);
  editor.redo();
  assert.deepEqual(useRoomEditor.getState().appearance?.pet, pet);
  editor.close();
  assert.deepEqual(getCurrentLibrarySnapshot().pet, saved.pet);
});

test('all coats keep visible colors and transparency through the three lighting phases', () => {
  for (const { furColor } of CAT_OPTIONS) {
    const channels = [1, 3, 5].map(i => parseInt(furColor.slice(i, i + 2), 16) / 255);
    for (const presence of ['subtle', 'natural', 'bold'] as const) {
      for (const phase of ['day', 'sunset', 'night']) {
        const matrix = petLighting(presence, phase === 'night', phase === 'sunset');
        assert.deepEqual(matrix.slice(15), [0, 0, 0, 1, 0]);
        assert.ok(channels.every((value, i) => value * matrix[i * 6] + matrix[4] > 0.1));
      }
    }
  }
});

test('blocked departure keeps the pet home and duplicate slots are discarded', () => {
  const layout = createDefaultRoomLayout();
  const cat = layout.pieces.find(piece => piece.category === 'cat')!;
  const desk = layout.pieces.find(piece => piece.category === 'desk')!;
  assert.deepEqual(findNikoRoute(layout, { ...cat, position: desk.position }), []);
  layout.pieces.push({ ...cat, id: 'duplicate-pet', position: [-2, 0, 2] });
  assert.equal(normalizeRoomLayout(layout).pieces.filter(piece => piece.category === 'cat').length, 1);
});

test('pet walk alternates four poses, wakes before stepping and holds the leap', () => {
  const path = [{x:0,y:0,z:0}, {x:1,y:0,z:0}, {x:2,y:0,z:0}, {x:3,y:1,z:0}];
  const pose = (time: number) => petPose(path, time, 10000, false);
  assert.deepEqual([0, 400, 1000].map(ms => pose(ms).frame), [1, 4, 2]);
  assert.deepEqual([1300, 1405, 1510, 1615].map(ms => pose(ms).frame), [5, 6, 7, 8]);
  assert.equal(pose(2000).frame, 5);
  assert.ok(pose(2000).lift > 0.35);
  assert.ok(pose(10280).lift > 0.35);
});
