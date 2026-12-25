import { MODELS } from "../../consts/models";
import type {
  ModelLearningType,
  ModelParamEntry,
  ModelParamField,
  ModelParamPrimitive,
  ModuleModelConfig,
  WasmImitationModelInstance,
  WasmModelInstance,
  WasmRLAgentInstance,
} from "./modelTypes";

const wasmModules = import.meta.glob<Record<string, unknown>>("../../wasm/**/*.js");
const initCache = new Map<string, Promise<Record<string, unknown>>>();

function getWasmImporter(
  config: ModuleModelConfig
): (() => Promise<Record<string, unknown>>) | null {
  const rawPath = config.wasm?.path?.replace(/^\/+/, "");
  if (!rawPath) return null;
  return wasmModules[`../../wasm/${rawPath}`] ?? null;
}

export function isParamField(entry: ModelParamEntry): entry is ModelParamField {
  return typeof entry === "object" && entry !== null && "default" in entry;
}

export function getDefaultModelParams(
  config: ModuleModelConfig | undefined
): Record<string, ModelParamPrimitive> {
  const out: Record<string, ModelParamPrimitive> = {};
  if (!config?.params) return out;
  for (const [key, entry] of Object.entries(config.params)) {
    out[key] = isParamField(entry) ? entry.default : entry;
  }
  return out;
}

export function listModels(type?: ModelLearningType): ModuleModelConfig[] {
  const list = Object.values(MODELS) as readonly ModuleModelConfig[];
  return type ? list.filter((m) => m.type === type) : [...list];
}

export function resolveModel(
  rawId?: string | null,
  type?: ModelLearningType
): ModuleModelConfig | undefined {
  const key = (rawId ?? "").trim().toLowerCase();
  if (!key) return undefined;
  return listModels(type).find(
    (m) => m.id === key || m.aliases?.some((a) => a.toLowerCase() === key)
  );
}

export function hasModelWasm(config: ModuleModelConfig | undefined): boolean {
  if (!config) return false;
  return getWasmImporter(config) !== null;
}

async function loadWasmModelInstance<T>(
  config: ModuleModelConfig,
  options: Record<string, unknown> = {}
): Promise<T | null> {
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

    return create({ ...getDefaultModelParams(config), ...options }) as T;
  } catch {
    return null;
  }
}

export async function loadRLModelInstance(
  config: ModuleModelConfig,
  options: Record<string, unknown> = {}
): Promise<WasmRLAgentInstance | null> {
  return loadWasmModelInstance<WasmRLAgentInstance>(config, options);
}

export async function loadImitationModelInstance(
  config: ModuleModelConfig,
  options: Record<string, unknown> = {}
): Promise<WasmImitationModelInstance | null> {
  return loadWasmModelInstance<WasmImitationModelInstance>(config, options);
}

export async function loadModelInstance(
  config: ModuleModelConfig,
  options: Record<string, unknown> = {}
): Promise<WasmModelInstance | null> {
  return loadWasmModelInstance<WasmModelInstance>(config, options);
}
