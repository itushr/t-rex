import { GAMES } from "../../consts/games";
import type { ModuleGameConfig, WasmGameInstance } from "./gameTypes";

const wasmModules = import.meta.glob<Record<string, unknown>>("../../wasm/**/*.js");
const initCache = new Map<string, Promise<Record<string, unknown>>>();

function getWasmImporter(
  config: ModuleGameConfig
): (() => Promise<Record<string, unknown>>) | null {
  const rawPath = config.wasm?.path?.replace(/^\/+/, "");
  if (!rawPath) return null;
  return wasmModules[`../../wasm/${rawPath}`] ?? null;
}

export function listGames(): ModuleGameConfig[] {
  return [...(Object.values(GAMES) as readonly ModuleGameConfig[])];
}

export function resolveGame(rawId?: string | null): ModuleGameConfig | undefined {
  const key = (rawId ?? "").trim().toLowerCase();
  if (!key) return undefined;
  return listGames().find(
    (g) => g.id === key || g.aliases?.some((alias) => alias.toLowerCase() === key)
  );
}

export function hasGameWasm(config: ModuleGameConfig | undefined): boolean {
  if (!config) return false;
  return getWasmImporter(config) !== null;
}

export async function loadGameInstance(
  config: ModuleGameConfig
): Promise<WasmGameInstance | null> {
  const importer = getWasmImporter(config);
  const factory = config.wasm?.factory;
  if (!importer || !factory) return null;

  try {
    let ready = initCache.get(config.id);
    if (!ready) {
      ready = importer()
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
    const create = mod[factory];
    if (typeof create !== "function") return null;

    const game = create() as WasmGameInstance;
    if (config.features) {
      const err = game.setFeatures(config.features);
      if (err) console.error(`Invalid features spec for "${config.id}":`, err);
    }
    if (config.state) {
      const err = game.setState(config.state);
      if (err) console.error(`Invalid state spec for "${config.id}":`, err);
    }
    if (config.rewards) {
      const err = game.setRewards(config.rewards);
      if (err) console.error(`Invalid rewards spec for "${config.id}":`, err);
    }
    return game;
  } catch {
    return null;
  }
}
