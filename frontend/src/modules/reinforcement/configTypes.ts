import { getGameRLRewards, getGameRLState } from "../../components/modules/gameLoader";
import type { ModuleGameConfig } from "../../components/modules/gameTypes";
import { getDefaultModelParams, isParamField } from "../../components/modules/modelLoader";
import type { ModelParamPrimitive, ModuleModelConfig } from "../../components/modules/modelTypes";
import { rewardPolicyToDrafts, type RewardRuleDraft } from "./rewardTypes";
import { validateRewardRules } from "./rewardValidation";
import { stateSpecToDrafts, type StateEntryDraft } from "./stateTypes";
import { validateStateEntries } from "./stateValidation";

export interface ReinforcementConfigState {
  modelId: string;
  speedUp: boolean;
  rendering: boolean;
  params: Record<string, ModelParamPrimitive>;
  actions: string[];
  states: StateEntryDraft[];
  rewards: RewardRuleDraft[];
  gameSettings: Record<string, boolean | number | string>;
}

export function buildDefaultReinforcementConfig(
  modelConfig: ModuleModelConfig | undefined,
  gameConfig: ModuleGameConfig | undefined
): ReinforcementConfigState {
  return {
    modelId: modelConfig?.id ?? "",
    speedUp: false,
    rendering: Boolean(gameConfig?.settings?.rendering ?? true),
    params: getDefaultModelParams(modelConfig),
    actions: [...(gameConfig?.actions ?? [])],
    states: stateSpecToDrafts(getGameRLState(gameConfig, modelConfig?.stateType)),
    rewards: rewardPolicyToDrafts(getGameRLRewards(gameConfig)),
    gameSettings: { ...(gameConfig?.settings ?? {}) },
  };
}

export function buildRewardVarScope(
  baseVars: ReadonlySet<string> | undefined,
  states: readonly StateEntryDraft[]
): Set<string> | undefined {
  if (!baseVars || baseVars.size === 0) return undefined;
  const scoped = new Set(baseVars);
  for (const s of states) {
    if (s.enabled && s.key.trim()) scoped.add(s.key.trim());
  }
  return scoped;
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

export function validateReinforcementConfig(
  draft: ReinforcementConfigState,
  modelConfig: ModuleModelConfig | undefined,
  gameConfig: ModuleGameConfig | undefined,
  knownVars?: ReadonlySet<string>
): string | null {
  if (!modelConfig) return "Select a valid model";
  if ((gameConfig?.actions?.length ?? 0) > 0 && draft.actions.length === 0) return "Select at least one action";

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

  const stateErr = validateStateEntries(draft.states, knownVars).globalError;
  if (stateErr) return stateErr;

  const rewardVars = buildRewardVarScope(knownVars, draft.states);
  return validateRewardRules(draft.rewards, rewardVars).globalError;
}
