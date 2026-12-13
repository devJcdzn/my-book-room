import assert from 'node:assert/strict';
import test from 'node:test';
import type { SupabaseClient } from '@supabase/supabase-js';
import { CHRISTMAS_CAMPAIGN_ID, CHRISTMAS_LIBRARY_PROPS, CHRISTMAS_STICKERS, christmasInvitationKey, shouldOfferChristmasGift, christmasRedemption, hasChristmasGift, withChristmasClaim } from '../src/utils/christmas-rewards';
import { allowedStickers, getCreditBalance, normalizeRedemptions, ownedStickerIds, type RewardRecord } from '../src/utils/sticker-rewards';
import { getCurrentLibrarySnapshot, normalizePersistedState, switchLibraryStorageScope, useLibraryStore } from '../src/store/library-store';
import { createCloudLibrarySnapshot, fetchLibraryBackup, normalizeCloudLibrarySnapshot, saveLibraryBackup } from '../src/services/library-sync';
import { claimChristmasGift } from '../src/services/christmas-gift';
import { decorModel, ownsDecor } from '../src/types/room-decor';
import { createDefaultRoomLayout } from '../src/types/room-layout';
import { findSupportPlacement } from '../src/types/room-supports';

const date = '2026-12-02T12:00:00.000Z';
const gift = christmasRedemption(date);
const credits: RewardRecord[] = [{ workId:'read',bookId:'book',title:'Leitura',genres:['fantasy'],date,earned:true }];

test('a gift is normalized once, spends no credits, and never accepts another campaign', () => {
  const records = normalizeRedemptions([gift, {...gift,id:'duplicate',creditIds:['read']}, {...gift,packId:'fake'}, {...gift,date:'invalid'}], credits);
  assert.deepEqual(records, [gift]);
  assert.equal(getCreditBalance(credits, records).total, 1);
  assert.equal(ownedStickerIds(credits, records).size, ownedStickerIds(credits, []).size + 8);
  assert.deepEqual(allowedStickers(CHRISTMAS_STICKERS.map(s=>s.id),credits,8,records),CHRISTMAS_STICKERS.map(s=>s.id));
  assert.deepEqual(allowedStickers(CHRISTMAS_STICKERS.map(s=>s.id),credits,8,[]),[]);
  assert.equal(hasChristmasGift([{...gift,date:'broken'}]),false);
});

test('claim gates room models and library ornaments; restore retains every application', () => {
  const before=useLibraryStore.getState();
  try {
    useLibraryStore.setState(normalizePersistedState({}));
    for (const prop of CHRISTMAS_LIBRARY_PROPS) useLibraryStore.getState().toggleLibraryShelfProp(prop);
    assert.deepEqual(useLibraryStore.getState().libraryShelfProps,[]);
    assert.equal(ownsDecor('christmas-reading-tree',[]),false);
    assert.equal(ownsDecor('side-table-support',[]),true);
    const room=createDefaultRoomLayout();
    const model=decorModel('christmas-wrapped-gift')!;
    const child=findSupportPlacement({id:'present',modelId:model.id,category:'decoration',surface:'support',finish:'original',rotation:0,position:[0,0,0]},room.pieces)!;
    assert.ok(child);
    const raw={stickerRedemptions:[gift],libraryShelfProps:[...CHRISTMAS_LIBRARY_PROPS],roomLayout:{...room,pieces:[...room.pieces,child]}};
    const restored=normalizeCloudLibrarySnapshot(createCloudLibrarySnapshot(normalizePersistedState(raw)),null);
    assert.ok(restored.roomLayout?.pieces.some(p=>p.id==='present'));
    assert.deepEqual(restored.libraryShelfProps,[...CHRISTMAS_LIBRARY_PROPS]);
    assert.equal(ownsDecor(model.id,restored.stickerRedemptions!),true);
    const locked=normalizePersistedState({...raw,stickerRedemptions:[]});
    assert.ok(!locked.roomLayout?.pieces.some(p=>p.id==='present'));
    assert.deepEqual(locked.libraryShelfProps,[]);
    assert.deepEqual(normalizePersistedState({...raw,stickerRedemptions:[{...gift,date:'invalid'}]}).libraryShelfProps,[]);
  } finally { useLibraryStore.setState(before); }
});

function clientWithClaim(snapshot: unknown, claimDate: string | undefined, onSave?: (snapshot: unknown)=>void) {
  return {
    from(table:string) {
      const query={select:()=>query,eq:()=>query,maybeSingle:async()=>({error:null,data:table==='user_seasonal_claims'?(claimDate?{claimed_at:claimDate}:null):{snapshot,revision:2,updated_at:date}})};
      return query;
    },
    rpc:async(_name:string,args:{p_snapshot:unknown})=>{
      onSave?.(args.p_snapshot);
      return {error:null,data:{snapshot:args.p_snapshot,revision:3,updated_at:date}};
    },
  } as unknown as SupabaseClient;
}

test('cloud merges an immutable claim before restoring placements and before saving', async () => {
  const raw={libraryShelfProps:['christmas-stocking'],stickerRedemptions:[]};
  const result=await fetchLibraryBackup(clientWithClaim(raw,date),'owner');
  assert.equal(hasChristmasGift(result!.snapshot.stickerRedemptions!),true);
  assert.deepEqual(result!.snapshot.libraryShelfProps,['christmas-stocking']);
  const local=normalizePersistedState({});const original=JSON.stringify(local);
  const saved=await saveLibraryBackup(clientWithClaim({},date), 'owner',local,2);
  assert.equal(hasChristmasGift(saved.snapshot.stickerRedemptions!),true);
  assert.equal(JSON.stringify(local),original);
  const other=await fetchLibraryBackup(clientWithClaim({},undefined),'other');
  assert.equal(hasChristmasGift(other!.snapshot.stickerRedemptions!),false);
  assert.deepEqual(withChristmasClaim(withChristmasClaim({},date),date),withChristmasClaim({},date));
});

test('claim RPC can be retried and a late response never unlocks another account', async () => {
  const before=getCurrentLibrarySnapshot();
  try {
    await switchLibraryStorageScope('user:christmas-owner');
    useLibraryStore.setState(normalizePersistedState({stickerRewards:credits}));
    const client={rpc:async()=>({data:[{claimed_at:date}],error:null}),auth:{getSession:async()=>({data:{session:{user:{id:'christmas-owner'}}}})}} as unknown as SupabaseClient;
    await claimChristmasGift('christmas-owner',client);
    await claimChristmasGift('christmas-owner',client);
    assert.equal(useLibraryStore.getState().stickerRedemptions.filter(r=>r.packId===CHRISTMAS_CAMPAIGN_ID).length,1);
    assert.equal(getCreditBalance(useLibraryStore.getState().stickerRewards,useLibraryStore.getState().stickerRedemptions).total,1);
    let resolve!: (result: unknown)=>void;
    const delayed={rpc:()=>new Promise(r=>{resolve=r;}),auth:client.auth} as unknown as SupabaseClient;
    const request=claimChristmasGift('christmas-owner',delayed);
    await switchLibraryStorageScope('user:christmas-other');
    useLibraryStore.setState(normalizePersistedState({}));
    resolve({data:[{claimed_at:date}],error:null});await request;
    assert.equal(hasChristmasGift(useLibraryStore.getState().stickerRedemptions),false);
  } finally { await switchLibraryStorageScope('guest');useLibraryStore.setState(before); }
});


test('Christmas invitation follows account scope and can appear on every normal entry page', () => {
  const ready = { ready: true, handled: false, claimed: false, onboarding: 'completed', pathname: '/' };
  for (const pathname of ['/', '/books', '/journal', '/profile', '/sticker-rewards', '/books/appearance', '/reading-session', '/reading-timer']) {
    assert.equal(shouldOfferChristmasGift({ ...ready, pathname }), true);
  }
  for (const pathname of ['/account', '/auth/callback', '/onboarding']) {
    assert.equal(shouldOfferChristmasGift({ ...ready, pathname }), false);
  }
  assert.equal(shouldOfferChristmasGift({ ...ready, handled: true }), false);
  assert.equal(shouldOfferChristmasGift({ ...ready, claimed: true }), false);
  assert.equal(shouldOfferChristmasGift({ ...ready, ready: false }), false);
  assert.equal(shouldOfferChristmasGift({ ...ready, onboarding: 'in_progress' }), false);
  assert.notEqual(christmasInvitationKey('a'), christmasInvitationKey('b'));
  assert.notEqual(christmasInvitationKey(), christmasInvitationKey('a'));
});
