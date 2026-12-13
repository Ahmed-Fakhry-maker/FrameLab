import { create } from "zustand";
import { database } from "./assets.ts";
import { parseKit } from "./schema.ts";
import type { BrandKit } from "./schema.ts";

type State = {
  kits: BrandKit[];
  load: () => Promise<void>;
  /** Returns false when the kit could only be kept for this session. */
  save: (kit: BrandKit) => Promise<boolean>;
  remove: (id: string) => Promise<void>;
};
const sorted = (kits: BrandKit[]) => kits.sort((a, b) => a.name.localeCompare(b.name));

export const useKits = create<State>((set, get) => ({
  kits: [],
  load: async () => {
    try {
      const stored = await (await database()).getAll("kits");
      set({ kits: sorted(stored.flatMap((kit) => { try { return [parseKit(kit)]; } catch { return []; } })) });
    } catch { /* Brand kits stay available for this session. */ }
  },
  save: async (value) => {
    const kit = parseKit(value);
    set({ kits: sorted([...get().kits.filter((item) => item.id !== kit.id), kit]) });
    try { await (await database()).put("kits", kit); return true; }
    catch { return false; }
  },
  remove: async (id) => {
    set({ kits: get().kits.filter((kit) => kit.id !== id) });
    try { await (await database()).delete("kits", id); } catch { /* Already gone for this session. */ }
  },
}));
