import { createServerFn } from "@tanstack/react-start";
import type { HubListParams } from "./shared-room-storage";

export const getSharedRoom = createServerFn({ method: "GET" })
  .validator((code: unknown) => {
    if (typeof code !== "string" || !code.trim()) {
      throw Error("Identificador inválido");
    }
    return code.trim();
  })
  .handler(async ({ data }) => {
    const { getHubRoom } = await import("./shared-room-storage");
    return getHubRoom(data);
  });

export const listHubRooms = createServerFn({ method: "GET" })
  .validator((input: unknown): HubListParams => {
    if (!input || typeof input !== "object") return {};
    const v = input as Record<string, unknown>;
    return {
      query: typeof v.query === "string" ? v.query.slice(0, 60) : undefined,
      themeId:
        typeof v.themeId === "string" && v.themeId !== "all"
          ? v.themeId
          : undefined,
      limit: typeof v.limit === "number" ? v.limit : 12,
      offset: typeof v.offset === "number" ? v.offset : 0,
    };
  })
  .handler(async ({ data }) => {
    const { listHubRoomsStore } = await import("./shared-room-storage");
    return listHubRoomsStore(data);
  });
