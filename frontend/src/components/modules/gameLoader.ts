import { GAMES } from "../../consts/games";
import type { DerivedSpecMap, RewardPolicySpec } from "./derivedTypes";
import type { ModuleGameConfig, RLStateType, WasmGameInstance } from "./gameTypes";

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

export function getGameAllowedObservations(
  config: ModuleGameConfig | undefined
): readonly string[] | undefined {
  return config?.allowedObservations;
}

export function getGameVariables(config: ModuleGameConfig | undefined): DerivedSpecMap | undefined {
  return config?.variables;
}

export function getGameImitationFeatures(
  config: ModuleGameConfig | undefined
): DerivedSpecMap | undefined {
  return config?.inputs?.imitation?.features;
}

export function getGameRLState(
  config: ModuleGameConfig | undefined,
  stateType: RLStateType = "discrete"
): DerivedSpecMap | undefined {
  const states = config?.inputs?.reinforcement?.state;
  if (!states) return undefined;
  return stateType === "numeric"
    ? (states.numeric ?? states.discrete)
    : (states.discrete ?? states.numeric);
}

export function getGameRLRewards(
  config: ModuleGameConfig | undefined
): RewardPolicySpec | undefined {
  return config?.inputs?.reinforcement?.rewards;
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
    const allowedObservations = getGameAllowedObservations(config);
    if (allowedObservations !== undefined) {
      const err = game.setAllowedObservations(allowedObservations);
      if (err) console.error(`Invalid allowedObservations for "${config.id}":`, err);
    }
    const variables = getGameVariables(config);
    if (variables && Object.keys(variables).length > 0) {
      const err = game.setVariables(variables);
      if (err) console.error(`Invalid variables spec for "${config.id}":`, err);
    }
    const features = getGameImitationFeatures(config);
    if (features && Object.keys(features).length > 0) {
      const err = game.setFeatures(features);
      if (err) console.error(`Invalid features spec for "${config.id}":`, err);
    }
    const state = getGameRLState(config, "discrete");
    if (state && Object.keys(state).length > 0) {
      const err = game.setState(state);
      if (err) console.error(`Invalid state spec for "${config.id}":`, err);
    }
    const rewards = getGameRLRewards(config);
    if (rewards) {
      const err = game.setRewards(rewards);
      if (err) console.error(`Invalid rewards spec for "${config.id}":`, err);
    }
    return game;
  } catch {
    return null;
  }
}
