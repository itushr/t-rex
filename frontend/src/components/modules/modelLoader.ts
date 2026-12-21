import { MODELS } from "../../consts/models";
import type { ModelLearningType, ModuleModelConfig, WasmRLAgentInstance } from "./modelTypes";

const wasmModules = import.meta.glob<Record<string, unknown>>("../../wasm/**/*.js");
const initCache = new Map<string, Promise<Record<string, unknown>>>();

function getWasmImporter(
  config: ModuleModelConfig
): (() => Promise<Record<string, unknown>>) | null {
  const rawPath = config.wasm?.path?.replace(/^\/+/, "");
  if (!rawPath) return null;
  return wasmModules[`../../wasm/${rawPath}`] ?? null;
}

export function resolveModel(
  rawId?: string | null,
  type?: ModelLearningType
): ModuleModelConfig | undefined {
  const key = (rawId ?? "").trim().toLowerCase();
  if (!key) return undefined;
  const list = Object.values(MODELS) as readonly ModuleModelConfig[];
  return list.find((m) => {
    if (type && m.type !== type) return false;
    return m.id === key || m.aliases?.some((a) => a.toLowerCase() === key);
  });
}

export function hasModelWasm(config: ModuleModelConfig | undefined): boolean {
  if (!config) return false;
  return getWasmImporter(config) !== null;
}

export async function loadRLModelInstance(
  config: ModuleModelConfig,
  options: Record<string, unknown> = {}
): Promise<WasmRLAgentInstance | null> {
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

    return create({ ...(config.params ?? {}), ...options }) as WasmRLAgentInstance;
  } catch {
    return null;
  }
}
