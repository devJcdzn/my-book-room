import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SHOWCASE_HANDLE,
  buildSharedRoomDTO,
  normalizeHandle,
  validHandle,
} from "../src/lib/share-dto";
import { createDemoLibrary } from "../src/lib/demo";
import {
  getHubRoom,
  listHubRoomsStore,
} from "../src/server/shared-room-storage";

test("snapshot whitelist, progress opt-in, remapping, lenient pieces, and limits", () => {
  const seed = createDemoLibrary();
  const input = {
    ...seed,
    email: "private@test.invalid",
    books: seed.books.map((b) => ({
      ...b,
      notes: "PRIVATE",
      readingEntries: [{ text: "PRIVATE" }],
    })),
    layout: {
      ...seed.layout,
      pieces: seed.layout.pieces.map((p) => ({
        ...p,
        photoUri: "file://PRIVATE",
        photo: { storagePath: "PRIVATE" },
      })),
    },
  };

  const dto = buildSharedRoomDTO(
    { ...input, includeProgress: false },
    "clara_leituras",
    new Date().toISOString(),
  );
  const json = JSON.stringify(dto);
  for (const privateField of [
    "PRIVATE",
    "notes",
    "readingEntries",
    "email",
    "file://",
    "storagePath",
    "currentPage",
    "status",
  ]) {
    assert.equal(json.includes(privateField), false);
  }
  assert.equal(dto.displayedBooks.length, 10);
  assert.deepEqual(dto.deskBookIds, ["book-1", "book-2"]);

  assert.equal(
    buildSharedRoomDTO(
      { ...seed, includeProgress: true },
      "clara_leituras",
      "2026-12-11T10:00:00.000Z",
    ).displayedBooks[0].currentPage,
    seed.books[0].currentPage,
  );

  assert.throws(() =>
    buildSharedRoomDTO(
      { ...seed, books: Array(101).fill(seed.books[0]) },
      "clara_leituras",
      "2026-12-11T10:00:00.000Z",
    ),
  );

  // Strict mode rejects unknown modelId; lenient mode drops unknown piece safely
  const unknownPieceInput = {
    ...seed,
    layout: {
      ...seed.layout,
      pieces: [
        ...seed.layout.pieces,
        { ...seed.layout.pieces[0], id: "future-1", modelId: "future-chair-v9" },
      ],
    },
  };
  assert.throws(() =>
    buildSharedRoomDTO(
      unknownPieceInput,
      "clara_leituras",
      "2026-12-11T10:00:00.000Z",
    ),
  );
  const lenientDto = buildSharedRoomDTO(
    unknownPieceInput,
    "clara_leituras",
    "2026-12-11T10:00:00.000Z",
    { lenientPieces: true },
  );
  assert.equal(lenientDto.layout.pieces.length, seed.layout.pieces.length);
});

test("handle normalization and showcase room fallback", async () => {
  assert.equal(normalizeHandle("  @Jean_Lopes "), "jean_lopes");
  assert.equal(validHandle("jean_lopes"), true);
  assert.equal(validHandle("ab"), false);
  assert.equal(validHandle("../../etc"), false);

  const showcase = await getHubRoom("@nookly", { config: null });
  assert.equal(showcase?.isShowcase, true);
  assert.equal(showcase?.dto.publicProfile.handle, SHOWCASE_HANDLE);
  assert.equal(showcase?.dto.displayedBooks.length, 10);

  const legacyDemo = await getHubRoom("nookly-demo", { config: null });
  assert.equal(legacyDemo?.isShowcase, true);

  assert.equal(await getHubRoom("../../package", { config: null }), null);
  assert.equal(await getHubRoom("@nao_existe", { config: null }), null);
});

test("Supabase RPC integration for getHubRoom and listHubRoomsStore", async () => {
  const seed = createDemoLibrary();
  const sampleSnapshot = buildSharedRoomDTO(
    {
      ...seed,
      profile: { displayName: "Ana Clara", handle: "ana_clara" },
      includeProgress: true,
    },
    "ana_clara",
    "2026-12-10T12:00:00.000Z",
  );

  const mockFetch: typeof fetch = async (input, init) => {
    const url = String(input);
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<
      string,
      unknown
    >;

    if (url.endsWith("/rest/v1/rpc/get_public_shared_room")) {
      if (body.p_handle === "ana_clara") {
        return new Response(
          JSON.stringify([
            {
              handle: "ana_clara",
              display_name: "Ana Clara",
              library_name: "Estante da Ana",
              theme_id: "botanic",
              is_listed: true,
              include_progress: true,
              snapshot: sampleSnapshot,
              published_at: "2026-12-10T12:00:00.000Z",
              updated_at: "2026-12-11T09:00:00.000Z",
            },
          ]),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      return new Response("[]", {
        status: 200,
        headers: { "content-type": "application/json" },
      });
    }

    if (url.endsWith("/rest/v1/rpc/list_public_shared_rooms")) {
      return new Response(
        JSON.stringify([
          {
            handle: "ana_clara",
            display_name: "Ana Clara",
            library_name: "Estante da Ana",
            theme_id: "botanic",
            wall_palette_id: "botanic-sage",
            floor_palette_id: "golden-oak",
            book_count: 10,
            reading_count: 3,
            completed_count: 3,
            featured_covers: [
              {
                title: "Dom Casmurro",
                author: "Machado de Assis",
                coverColor: "#657457",
                coverUrl: "https://covers.openlibrary.org/b/id/10558903-L.jpg",
              },
            ],
            published_at: "2026-12-10T12:00:00.000Z",
            updated_at: "2026-12-11T09:00:00.000Z",
            total_count: 1,
          },
        ]),
        { status: 200, headers: { "content-type": "application/json" } },
      );
    }

    return new Response("Not found", { status: 404 });
  };

  const config = {
    url: "https://example.supabase.co",
    key: "sb_publishable_test",
  };

  const room = await getHubRoom("@ana_clara", { config, fetchImpl: mockFetch });
  assert.equal(room?.isShowcase, false);
  assert.equal(room?.isListed, true);
  assert.equal(room?.dto.publicProfile.handle, "ana_clara");
  assert.equal(room?.dto.publicProfile.displayName, "Ana Clara");

  const list = await listHubRoomsStore(
    { query: "ana", themeId: "botanic" },
    { config, fetchImpl: mockFetch },
  );
  assert.equal(list.source, "supabase");
  assert.equal(list.error, undefined);
  assert.equal(list.total, 1);
  assert.equal(list.hasMore, false);
  assert.equal(list.rooms[0].handle, "ana_clara");
  assert.equal(list.rooms[0].featuredCovers.length, 1);

  const failingFetch: typeof fetch = async () =>
    new Response("Internal Error", { status: 500 });
  const failedList = await listHubRoomsStore(
    {},
    { config, fetchImpl: failingFetch },
  );
  assert.equal(failedList.rooms.length, 0);
  assert.ok(failedList.error);
  assert.equal(failedList.showcase.handle, SHOWCASE_HANDLE);
});
