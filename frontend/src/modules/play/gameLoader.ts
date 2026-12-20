import { GAMES } from "../../consts/games";
import type { PlayGameConfig, WasmGameInstance } from "./types";

const initCache = new Map<string, Promise<Record<string, unknown>>>();

export function resolveGame(rawId?: string): PlayGameConfig | undefined {
  const key = (rawId ?? "").trim().toLowerCase();
  if (!key) return undefined;

  const list = Object.values(GAMES) as readonly PlayGameConfig[];
  return list.find(
    (g) => g.id === key || g.aliases?.some((alias) => alias.toLowerCase() === key)
  );
}

export async function loadGameInstance(config: PlayGameConfig): Promise<WasmGameInstance> {
  let ready = initCache.get(config.id);
  if (!ready) {
    ready = config.wasm
      .module()
      .then(async (mod) => {
        const init = mod.default;
        if (typeof init === "function") await init();
        return mod;
      })
      .catch((err) => {
        initCache.delete(config.id);
        throw err;
      });
    initCache.set(config.id, ready);
  }

  const mod = await ready;
  const create = mod[config.wasm.factory];
  if (typeof create !== "function") {
    throw new Error(`WASM factory "${config.wasm.factory}" not found for "${config.id}"`);
  }
  return create() as WasmGameInstance;
}
