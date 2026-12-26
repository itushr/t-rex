import { getGameImitationFeatures } from "../../components/modules/gameLoader";
import type { ModuleGameConfig } from "../../components/modules/gameTypes";
import { getDefaultModelParams, isParamField } from "../../components/modules/modelLoader";
import type { ModelParamPrimitive, ModuleModelConfig } from "../../components/modules/modelTypes";
import {
  featureSpecToDrafts,
  validateFeatureEntries,
  type FeatureEntryDraft,
} from "./featureTypes";

export interface ImmitationConfigState {
  modelId: string;
  params: Record<string, ModelParamPrimitive>;
  actions: string[];
  features: FeatureEntryDraft[];
  gameSettings: Record<string, boolean | number | string>;
}

export function buildDefaultImmitationConfig(
  modelConfig: ModuleModelConfig | undefined,
  gameConfig: ModuleGameConfig | undefined
): ImmitationConfigState {
  return {
    modelId: modelConfig?.id ?? "",
    params: getDefaultModelParams(modelConfig),
    actions: [...(gameConfig?.actions ?? [])],
    features: featureSpecToDrafts(getGameImitationFeatures(gameConfig)),
    gameSettings: { ...(gameConfig?.settings ?? {}) },
  };
}

function checkNumber(
  label: string,
  val: unknown,
  range?: readonly [number | undefined, number | undefined],
  integer?: boolean
): string | null {
  if (typeof val !== "number" || !Number.isFinite(val)) return `${label} must be a valid number`;
  if (integer && !Number.isInteger(val)) return `${label} must be a whole number`;
  const [min, max] = range ?? [undefined, undefined];
  if (typeof min === "number" && val < min) return `${label} must be at least ${min}`;
  if (typeof max === "number" && val > max) return `${label} must be at most ${max}`;
  return null;
}

export function validateImmitationConfig(
  draft: ImmitationConfigState,
  modelConfig: ModuleModelConfig | undefined,
  gameConfig: ModuleGameConfig | undefined,
  knownVars?: ReadonlySet<string>
): string | null {
  if (!modelConfig) return "Select a valid model";
  if ((gameConfig?.actions?.length ?? 0) > 0 && draft.actions.length === 0) {
    return "Select at least one action";
  }

  for (const [key, entry] of Object.entries(modelConfig.params ?? {})) {
    const field = isParamField(entry) ? entry : null;
    const isNum = field ? field.type === "number" : typeof entry === "number";
    if (!isNum) continue;
    const err = checkNumber(field?.label ?? key, draft.params[key], field?.range, field?.integer);
    if (err) return err;
  }

  for (const [key, defaultVal] of Object.entries(gameConfig?.settings ?? {})) {
    if (key === "rendering" || typeof defaultVal !== "number") continue;
    const meta = gameConfig?.settingsMeta?.[key];
    const err = checkNumber(meta?.label ?? key, draft.gameSettings[key], meta?.range, meta?.integer);
    if (err) return err;
  }

  return validateFeatureEntries(draft.features, knownVars).globalError;
}
