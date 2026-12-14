import assert from 'node:assert/strict';
import test from 'node:test';
import { DECOR_MODELS, decorModel, ownsDecor } from '../src/types/room-decor';
import { createDefaultRoomLayout, isRoomPlacementValid, normalizeRoomLayout, type RoomPiece, type RoomLayout } from '../src/types/room-layout';
import { findSupportPlacement, freeShelfSpans, localSupportPosition, roomSupportSurfaces, validSupportedPiece, worldRoomPiece } from '../src/types/room-supports';
import { getAvailableCredits, getCreditBalance, getStickerRedemptionPlan, normalizeRedemptions, STICKER_PACKS, type Genre, type RewardRecord, type StickerRedemption } from '../src/utils/sticker-rewards';
import { getCurrentLibrarySnapshot, normalizePersistedState, replaceLibrarySnapshot, useLibraryStore } from '../src/store/library-store';
import { useRoomEditor } from '../src/store/room-editor-store';
import { createCloudLibrarySnapshot, normalizeCloudLibrarySnapshot } from '../src/services/library-sync';

const credit = (id: string, genres: Genre[]): RewardRecord => ({ workId: id, bookId: id, title: id, genres, date: '2026-11-22T12:00:00Z', earned: true });
const claim = (id: string, workId = 'fantasy'): StickerRedemption => ({ id: 'decoration:' + id, targetType: 'decoration', packId: id, date: '2026-11-22T13:00:00Z', creditIds: [workId] });
const piece = (modelId: string, id = modelId): RoomPiece => ({ id, modelId, category: modelId.endsWith('-support') ? 'support' : 'decoration', surface: decorModel(modelId)?.placement === 'support' ? 'support' : 'floor', finish: 'original', position: [0,0,0], rotation: 0 });

test('catalog contains twelve paid decorations and two free supports with finite bounds', () => {
  assert.equal(DECOR_MODELS.filter(m => m.cost === 1).length, 12);
  assert.equal(DECOR_MODELS.filter(m => m.cost === 0 && !m.campaign).length, 2);
  assert.equal(new Set(DECOR_MODELS.map(m => m.id)).size, 17);
  for (const model of DECOR_MODELS) assert.ok([...model.bounds.min, ...model.bounds.max].every(Number.isFinite));
});

test('decoration and sticker redemptions share the same credits and cannot spend twice', () => {
  const records = [credit('f', ['fantasy']), credit('m', ['mystery']), credit('u', [])];
  const normalized = normalizeRedemptions([claim('study-clasp-book','f'), { id:'sticker',packId:'mare-mitologica',date:'2026-11-22T14:00:00Z',creditIds:['f'] }], records);
  assert.equal(normalized.length, 1);
  assert.equal(getCreditBalance(records, normalized).total, 2);
  assert.equal(ownsDecor('study-clasp-book', normalized), true);
  const plan = getStickerRedemptionPlan(decorModel('study-ink-quill')!, records, normalized);
  assert.deepEqual(plan.credits.map(c => c.workId), ['u']);
  // Any single reading choice can unlock any decor (universal choice), preferring matching genres first.
  assert.equal(getStickerRedemptionPlan(decorModel('study-ink-quill')!, [records[1]], []).complete, true);
  assert.equal(getStickerRedemptionPlan(decorModel('study-ink-quill')!, [], []).complete, false);
  assert.equal(getStickerRedemptionPlan(decorModel('study-ink-quill')!, [credit('mixed',['fantasy','romance'])], []).complete, true);
  assert.equal(getAvailableCredits(records, normalized).some(c => c.workId==='f'), false);
  assert.equal(getStickerRedemptionPlan(STICKER_PACKS[1], records, normalized).credits[0].workId, 'u');
});

test('support validation handles bounds, ceiling, rotations and occupied space', () => {
  const table = piece('side-table-support');
  const book = findSupportPlacement(piece('study-clasp-book'), [table])!;
  assert.ok(book);
  assert.equal(validSupportedPiece(book, [table,book]), true);
  assert.equal(validSupportedPiece({...book, position:[.5,book.position[1],0]}, [table]), false);
  assert.equal(validSupportedPiece({...book,id:'copy'}, [table,book]), false);
  const shelf = piece('low-shelf-support');
  assert.equal(findSupportPlacement(piece('study-ink-quill'), [shelf], shelf.id, 'shelf-0'), undefined);
  assert.ok(findSupportPlacement(piece('study-ink-quill'), [shelf], shelf.id, 'top'));
  assert.equal(validSupportedPiece({...book,supportId:'missing'},[table]), false);
});

test('objects follow translated and rotated supports with invertible local coordinates', () => {
  const table = {...piece('side-table-support'),position:[1,0,-1] as [number,number,number],rotation:Math.PI/2};
  const child = {...piece('study-reading-candle'),supportId:table.id,supportSurfaceId:'top',position:[.1,roomSupportSurfaces(table)[0].height,.05] as [number,number,number],rotation:.2};
  const world = worldRoomPiece(child,[table,child]);
  assert.ok(Math.abs(world.position[0]-1.05)<1e-8);
  assert.ok(Math.abs(world.position[2]+1.1)<1e-8);
  assert.equal(world.rotation,table.rotation+.2);
  const local=localSupportPosition(world.position,table,[table,child]);
  local.forEach((value,i)=>assert.ok(Math.abs(value-child.position[i])<1e-8));
});

test('shelf spans reserve decoration space without changing book metadata', () => {
  const shelf = piece('low-shelf-support');
  const area=roomSupportSurfaces(shelf)[0];
  const child=findSupportPlacement(piece('study-clasp-book'),[shelf],shelf.id,area.id)!;
  const spans=freeShelfSpans(area,shelf.id,[shelf,child]);
  assert.ok(spans.reduce((sum,[a,b])=>sum+b-a,0) < area.x1-area.x0);
  assert.deepEqual(freeShelfSpans(area,shelf.id,[shelf]),[[area.x0,area.x1]]);
});

test('migration attaches legacy desk plant once and removes orphaned placements', () => {
  const base=createDefaultRoomLayout();
  const old={...base,version:2,pieces:base.pieces.map(p=>p.id==='desk-plant'?{...p,surface:'desk',supportId:undefined,supportSurfaceId:undefined,position:[.4,1.2*Math.sqrt(2/3),-.15]}:p)};
  const migrated=normalizeRoomLayout(old);
  assert.equal(migrated.version,3);
  assert.equal(migrated.pieces.find(p=>p.id==='desk-plant')?.supportId,'desk');
  assert.deepEqual(normalizeRoomLayout(migrated),migrated);
  const orphan={...piece('study-clasp-book'),supportId:'absent',supportSurfaceId:'top'};
  assert.ok(!normalizeRoomLayout({...base,pieces:[...base.pieces,orphan]}).pieces.some(p=>p.id===orphan.id));
});

test('resgate is permanent, reusable, restored with the snapshot and isolated per account', () => {
  const before=useLibraryStore.getState();
  try {
    useLibraryStore.setState(normalizePersistedState({stickerCreditVersion:1,stickerRewards:[credit('fantasy',['fantasy'])]}));
    assert.equal(useLibraryStore.getState().redeemRoomDecor('study-clasp-book'),true);
    assert.equal(useLibraryStore.getState().redeemRoomDecor('study-clasp-book'),false);
    assert.equal(useLibraryStore.getState().redeemRoomDecor('study-ink-quill'),false);
    assert.equal(ownsDecor('study-clasp-book',useLibraryStore.getState().stickerRedemptions),true);
    const snapshot=getCurrentLibrarySnapshot();
    const restored=normalizeCloudLibrarySnapshot(createCloudLibrarySnapshot(snapshot),null);
    assert.deepEqual(restored.stickerRedemptions,snapshot.stickerRedemptions);
    assert.equal(getCreditBalance(restored.stickerRewards!,restored.stickerRedemptions).total,0);
    replaceLibrarySnapshot(normalizePersistedState({}),false);
    assert.equal(ownsDecor('study-clasp-book',useLibraryStore.getState().stickerRedemptions),false);
    replaceLibrarySnapshot(restored,false);
    assert.equal(ownsDecor('study-clasp-book',useLibraryStore.getState().stickerRedemptions),true);
  } finally {useLibraryStore.setState(before);}
});

test('editor rejects locked models, carries children, removes and restores a group with undo', () => {
  const before=useLibraryStore.getState();
  try {
    const support={...piece('side-table-support'),position:[-2,0,1] as [number,number,number]};
    const layout:RoomLayout={version:3,roomSize:8,pieces:[support]};
    useLibraryStore.setState({stickerRedemptions:[]});
    useRoomEditor.setState({draft:layout,past:[],future:[],moveStart:null});
    const child=findSupportPlacement(piece('study-clasp-book'),[support])!;
    assert.equal(useRoomEditor.getState().add(child),false);
    useLibraryStore.setState({stickerRedemptions:[claim('study-clasp-book')]});
    assert.equal(useRoomEditor.getState().add(child),true);
    assert.equal(useRoomEditor.getState().update({...support,rotation:Math.PI/2}),true);
    const live=useRoomEditor.getState().draft!;
    assert.ok(isRoomPlacementValid(live.pieces.find(p=>p.id===child.id)!,live.pieces,8));
    useRoomEditor.getState().remove(support.id);
    assert.equal(useRoomEditor.getState().draft!.pieces.length,0);
    useRoomEditor.getState().undo();
    assert.equal(useRoomEditor.getState().draft!.pieces.length,2);
    useRoomEditor.getState().close();
    assert.equal(ownsDecor(child.modelId,useLibraryStore.getState().stickerRedemptions),true);
  } finally {useLibraryStore.setState(before);useRoomEditor.getState().close();}
});

test('normalization and save reject unowned models and keep owned applications', () => {
  const base=createDefaultRoomLayout();
  const shelf=base.pieces.find(p=>p.category==='bookcase')!;
  const child=findSupportPlacement(piece('study-clasp-book'),base.pieces,shelf.id,'top')!;
  const raw={stickerCreditVersion:1,stickerRewards:[credit('fantasy',['fantasy'])],roomLayout:{...base,pieces:[...base.pieces,child]}};
  assert.equal(normalizePersistedState(raw).roomLayout?.pieces.some(p=>p.id===child.id),false);
  const owned=normalizePersistedState({...raw,stickerRedemptions:[claim('study-clasp-book')]});
  assert.equal(owned.roomLayout?.pieces.some(p=>p.id===child.id),true);
  assert.deepEqual(normalizePersistedState(owned),owned);
});

test('occupied support model swaps reject smaller surfaces without changing the group', () => {
  const before = useLibraryStore.getState();
  try {
    const support = piece('low-shelf-support');
    const area = roomSupportSurfaces(support)[0];
    const child = findSupportPlacement(piece('study-clasp-book'), [support], support.id, area.id)!;
    useLibraryStore.setState({ stickerRedemptions: [claim(child.modelId)] });
    const layout: RoomLayout = { version: 3, roomSize: 8, pieces: [support, child] };
    useRoomEditor.setState({ draft: layout, past: [], future: [], moveStart: null });
    assert.equal(useRoomEditor.getState().update({ ...support, modelId: 'side-table-support' }), false);
    assert.deepEqual(useRoomEditor.getState().draft, layout);
  } finally { useLibraryStore.setState(before); useRoomEditor.getState().close(); }
});

test('decoration credit history and placements survive local storage and account scopes', async () => {
  const { overwriteLibraryStorageScope, readLibraryStorageScope } = await import('../src/store/library-store');
  const base = createDefaultRoomLayout();
  const child = findSupportPlacement(piece('study-clasp-book'), base.pieces)!;
  const snapshot = normalizePersistedState({
    stickerCreditVersion: 1, stickerRewards: [credit('fantasy', ['fantasy'])],
    stickerRedemptions: [claim(child.modelId)], roomLayout: { ...base, pieces: [...base.pieces, child] },
  });
  await overwriteLibraryStorageScope('user:decor-owner-test', snapshot);
  await overwriteLibraryStorageScope('user:decor-empty-test', normalizePersistedState({}));
  const owner = await readLibraryStorageScope('user:decor-owner-test');
  const other = await readLibraryStorageScope('user:decor-empty-test');
  assert.equal(ownsDecor(child.modelId, owner!.stickerRedemptions!), true);
  assert.equal(ownsDecor(child.modelId, other!.stickerRedemptions!), false);
  assert.ok(owner!.roomLayout?.pieces.some(p => p.id === child.id));
  assert.equal(getCreditBalance(owner!.stickerRewards!, owner!.stickerRedemptions!).total, 0);
});

test('every exported GLB parses with Three, retains measured bounds and has no external textures', async () => {
  const { readFileSync } = await import('node:fs');
  const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js');
  const THREE = await import('three');
  const groups: Record<string, string[]> = {
    'estudo-encantado': ['study-clasp-book','study-ink-quill','study-reading-candle'],
    'mare-mitologica': ['mare-amphora','mare-spiral-shell','mare-stone-pedestal'],
    'arquivo-de-misterios': ['archive-magnifier','archive-pocket-watch','archive-city-map'],
    'terror-de-papel': ['horror-web-book','horror-ceramic-pumpkin','horror-dry-tree'],
    'free-supports': ['side-table-support','low-shelf-support'],
    'christmas-2026': ['christmas-reading-tree','christmas-wrapped-gift','christmas-snow-globe'],
  };
  for (const [group, ids] of Object.entries(groups)) for (const id of ids) {
    const bytes = readFileSync(`output/literary-decor/${group}/${id}.glb`);
    const json = JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());
    assert.equal(json.images, undefined);
    const outline = json.materials.find((material: { name: string }) => material.name.startsWith('cozy_outline'));
    assert.ok(outline, `${id}: room outline material`);
    assert.notEqual(outline.doubleSided, true, `${id}: inverted hull requires backface culling`);
    const gltf = await new Promise<{ scene: import('three').Group }>((resolve,reject) => new GLTFLoader().parse(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length), '', resolve, reject));
    const bounds = new THREE.Box3().setFromObject(gltf.scene);
    const expected = decorModel(id)!.bounds;
    bounds.min.toArray().forEach((v,i) => assert.ok(Math.abs(v-expected.min[i]) < .00001,id));
    bounds.max.toArray().forEach((v,i) => assert.ok(Math.abs(v-expected.max[i]) < .00001,id));
    gltf.scene.traverse(o => assert.ok(!(o instanceof THREE.Camera) && !(o instanceof THREE.Light)));
  }
});
