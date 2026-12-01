import { supabase } from "./supabase";
import {
  genresOf,
  STICKER_PACKS,
  type StickerPack,
} from "@/src/utils/sticker-rewards";

export async function refreshStickerCatalog(): Promise<StickerPack[]> {
  if (!supabase) return STICKER_PACKS;
  try {
    const { data, error } = await supabase
      .from("sticker_packs")
      .select("id,name,genres");
    if (error || !data) return STICKER_PACKS;
    return STICKER_PACKS.map((pack) => {
      const row = data.find((r) => r.id === pack.id);
      const remoteGenres = genresOf(row?.genres).sort();
      const localGenres = [...pack.genres].sort();
      const matchingCatalog = remoteGenres.length === localGenres.length
        && remoteGenres.every((genre, index) => genre === localGenres[index]);
      return row && typeof row.name === "string" && matchingCatalog
        ? { ...pack, name: row.name }
        : pack;
    });
  } catch {
    return STICKER_PACKS;
  }
}
