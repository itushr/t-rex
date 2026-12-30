import { MODELS } from "../../consts/models";
import { getDefaultModelParams, resolveModel } from "../../components/modules/modelLoader";
import type { ModuleModelConfig } from "../../components/modules/modelTypes";
import type {
  AllowedVariableInfo,
  ChallengeData,
  ChallengeFeatureDraft,
  ChallengeRewardDraft,
  ChallengeSolutionDraft,
  ChallengeStateDraft,
  SolutionOption,
  SolutionTabType,
  SolutionTemplateTab,
} from "./types";

export const DEFAULT_CHALLENGE_PLAY_COUNT = 5;
export const DEFAULT_GAMEPLAY_TIME_LIMIT_SECS = 60;
export const DEFAULT_TRAINING_TIME_LIMIT_SECS = 60;

export interface ResolvedChallengeLimits {
  playCount: number;
  gameplayTimeLimitSec: number;
  trainingTimeLimitSec: number;
}

export function resolveChallengeLimits(
  challenge: ChallengeData | null
): ResolvedChallengeLimits {
  const playCount =
    typeof challenge?.play_count === "number" && challenge.play_count > 0
      ? Math.round(challenge.play_count)
      : DEFAULT_CHALLENGE_PLAY_COUNT;
  const gameplayTimeLimitSec =
    typeof challenge?.gameplay_time_limit === "number" &&
    challenge.gameplay_time_limit > 0
      ? Math.round(challenge.gameplay_time_limit)
      : DEFAULT_GAMEPLAY_TIME_LIMIT_SECS;
  const trainingTimeLimitSec =
    typeof challenge?.training_time_limit === "number" &&
    challenge.training_time_limit > 0
      ? Math.round(challenge.training_time_limit)
      : DEFAULT_TRAINING_TIME_LIMIT_SECS;

  return {
    playCount,
    gameplayTimeLimitSec,
    trainingTimeLimitSec,
  };
}

export const SOLUTION_TAB_LABELS: Record<SolutionTabType, string> = {
  features: "Features",
  states: "States",
  rewards: "Rewards",
  actions: "Actions",
  game_config: "Game Config",
  parameters: "Parameters",
};

const MODEL_ALIASES: Record<string, string> = {
  random_forest_classifier: "random-forest",
  random_forest: "random-forest",
  "random-forest": "random-forest",
  decision_tree_classifier: "decision-tree",
  descission_tree_classifier: "decision-tree",
  decision_tree: "decision-tree",
  "decision-tree": "decision-tree",
  q_learning: "q-learning",
  "q-learning": "q-learning",
  dqn: "dqn",
  deep_q_network: "dqn",
};

export function normalizeOptionKey(option: SolutionOption): string {
  if (option.key && option.key.trim()) return option.key.trim();
  return option.title
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function getOptionAllowedValues(option: SolutionOption): unknown[] {
  if (Array.isArray(option.allowed_values)) return option.allowed_values;
  if (Array.isArray(option.allowed)) return option.allowed;
  return [];
}

export function formatValueLabel(value: unknown): string {
  const raw = String(value ?? "");
  const resolved = resolveChallengeModel(raw);
  if (resolved) return resolved.name;
  return raw
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function resolveChallengeModel(rawId?: string | null): ModuleModelConfig | undefined {
  if (!rawId) return undefined;
  const key = rawId.trim().toLowerCase();
  const canonical = MODEL_ALIASES[key] ?? key;
  const fromLoader = resolveModel(canonical);
  if (fromLoader) return fromLoader;
  const values = Object.values(MODELS) as readonly ModuleModelConfig[];
  return values.find((m) => m.id === canonical);
}

export function isModelOption(option: SolutionOption): boolean {
  const key = normalizeOptionKey(option);
  return key === "model" || option.title.trim().toLowerCase() === "model";
}

export interface AllowedModelChoice {
  value: string;
  label: string;
  config?: ModuleModelConfig;
}

export function getAllowedModelChoices(
  challenge: ChallengeData | null,
  modelOption?: SolutionOption
): AllowedModelChoice[] {
  const optionAllowed = modelOption
    ? getOptionAllowedValues(modelOption).map((v) => String(v))
    : [];
  const challengeModels = Array.isArray(challenge?.models)
    ? challenge.models.map((v) => String(v)).filter(Boolean)
    : [];

  let rawIds: string[] = [];

  if (challengeModels.length > 0 && optionAllowed.length > 0) {
    const allowedCanonical = new Set(
      challengeModels.map((id) => resolveChallengeModel(id)?.id ?? id.toLowerCase())
    );
    rawIds = optionAllowed.filter((id) =>
      allowedCanonical.has(resolveChallengeModel(id)?.id ?? id.toLowerCase())
    );
    if (rawIds.length === 0) {
      rawIds = challengeModels;
    }
  } else if (challengeModels.length > 0) {
    rawIds = challengeModels;
  } else if (optionAllowed.length > 0) {
    rawIds = optionAllowed;
  }

  // Deduplicate preserving order
  const seen = new Set<string>();
  const choices: AllowedModelChoice[] = [];
  for (const id of rawIds) {
    const norm = id.trim();
    if (!norm || seen.has(norm)) continue;
    seen.add(norm);
    const config = resolveChallengeModel(norm);
    choices.push({
      value: norm,
      label: config?.name ?? formatValueLabel(norm),
      config,
    });
  }
  return choices;
}

export function extractAllowedVariables(
  variables?: ChallengeData["variables"]
): {
  list: AllowedVariableInfo[];
  knownVars: ReadonlySet<string>;
} {
  if (!variables || typeof variables !== "object") {
    return { list: [], knownVars: new Set<string>() };
  }
  const list: AllowedVariableInfo[] = [];
  const knownVars = new Set<string>();

  for (const [name, meta] of Object.entries(variables)) {
    const clean = name.trim();
    if (!clean) continue;
    knownVars.add(clean);
    if (typeof meta === "string") {
      list.push({ name: clean, desc: meta || undefined });
    } else if (meta && typeof meta === "object") {
      list.push({ name: clean, desc: meta.desc, type: meta.type });
    } else {
      list.push({ name: clean });
    }
  }

  return { list, knownVars };
}

export function getVisibleSolutionTabs(
  challenge: ChallengeData | null
): SolutionTemplateTab[] {
  const templates = challenge?.solution_template;
  if (!Array.isArray(templates)) return [];
  return templates.filter((tab) => tab && tab.status !== "hidden");
}

export function formatFeatureLine(key: string, expr: string): string {
  const k = key.trim();
  const e = expr.trim();
  if (!k && !e) return "";
  if (k && e && k === e) return k;
  if (k && e) return `${k} = ${e}`;
  return e || k;
}

function buildInitialFeatures(tab?: SolutionTemplateTab): ChallengeFeatureDraft[] {
  if (!tab?.options) return [];
  return tab.options
    .filter((opt) => opt.show !== false)
    .map((opt, idx) => {
      const key = normalizeOptionKey(opt);
      const expr =
        typeof opt.default === "string" ? opt.default : String(opt.default ?? "");
      return {
        id: `feat-${idx}-${key}`,
        key,
        expr,
        raw: formatFeatureLine(key, expr),
        enabled: true,
        desc: opt.desc ?? undefined,
        locked: Boolean(opt.lock),
      };
    });
}

function buildInitialStates(tab?: SolutionTemplateTab): ChallengeStateDraft[] {
  if (!tab?.options) return [];
  return tab.options
    .filter((opt) => opt.show !== false)
    .map((opt, idx) => {
      const def = opt.default;
      if (
        def &&
        typeof def === "object" &&
        "discrete" in def &&
        Array.isArray((def as { discrete?: unknown }).discrete)
      ) {
        const d = def as {
          discrete: Array<{ when?: unknown; value?: unknown }>;
          default?: unknown;
        };
        return {
          id: `state-${idx}-${normalizeOptionKey(opt)}`,
          key: normalizeOptionKey(opt),
          enabled: true,
          mode: "discrete" as const,
          expr: "",
          cases: d.discrete.map((c) => ({
            when: String(c.when ?? ""),
            value: String(c.value ?? ""),
          })),
          defaultValue: String(d.default ?? "default"),
          desc: opt.desc ?? undefined,
          locked: Boolean(opt.lock),
        };
      }
      return {
        id: `state-${idx}-${normalizeOptionKey(opt)}`,
        key: normalizeOptionKey(opt),
        enabled: true,
        mode: "expr" as const,
        expr: typeof def === "string" ? def : String(def ?? ""),
        cases: [{ when: "", value: "" }],
        defaultValue: "0",
        desc: opt.desc ?? undefined,
        locked: Boolean(opt.lock),
      };
    });
}

function buildInitialRewards(tab?: SolutionTemplateTab): ChallengeRewardDraft[] {
  if (!tab?.options) return [];
  return tab.options
    .filter((opt) => opt.show !== false)
    .map((opt, idx) => {
      const def = opt.default;
      if (def && typeof def === "object") {
        const r = def as {
          event?: unknown;
          when?: unknown;
          points?: unknown;
          enabled?: unknown;
        };
        const event = typeof r.event === "string" ? r.event : "";
        const when = typeof r.when === "string" ? r.when : "";
        const mode = event && when ? "both" : when ? "when" : "event";
        return {
          id: `reward-${idx}-${normalizeOptionKey(opt)}`,
          title: opt.title,
          desc: opt.desc ?? undefined,
          locked: Boolean(opt.lock),
          enabled: r.enabled !== false,
          mode,
          event,
          when,
          points: String(r.points ?? 0),
        };
      }
      return {
        id: `reward-${idx}-${normalizeOptionKey(opt)}`,
        title: opt.title,
        desc: opt.desc ?? undefined,
        locked: Boolean(opt.lock),
        enabled: true,
        mode: "event",
        event: normalizeOptionKey(opt),
        when: "",
        points: String(def ?? 0),
      };
    });
}

export function createInitialSolutionDraft(
  challenge: ChallengeData
): ChallengeSolutionDraft {
  const templates = Array.isArray(challenge.solution_template)
    ? challenge.solution_template
    : [];

  const findTab = (type: SolutionTabType) =>
    templates.find((t) => t.type === type);

  const actionsTab = findTab("actions");
  const actions: Record<string, boolean> = {};
  for (const opt of actionsTab?.options ?? []) {
    actions[normalizeOptionKey(opt)] = Boolean(opt.default);
  }

  const gameConfigTab = findTab("game_config");
  const gameConfig: Record<string, unknown> = {};
  for (const opt of gameConfigTab?.options ?? []) {
    const key = normalizeOptionKey(opt);
    const allowed = getOptionAllowedValues(opt);
    gameConfig[key] =
      opt.default !== undefined && opt.default !== null
        ? opt.default
        : allowed.length > 0
          ? allowed[0]
          : false;
  }

  const parametersTab = findTab("parameters");
  const modelOpt = parametersTab?.options?.find(isModelOption);
  const allowedModels = getAllowedModelChoices(challenge, modelOpt);

  let selectedModel = "";
  if (modelOpt?.default !== undefined && modelOpt?.default !== null) {
    const defStr = String(modelOpt.default);
    const match = allowedModels.find(
      (m) =>
        m.value === defStr ||
        (m.config && m.config.id === resolveChallengeModel(defStr)?.id)
    );
    if (match) selectedModel = match.value;
  }

  const activeModelConfig = resolveChallengeModel(selectedModel);
  const parameters: Record<string, unknown> = {
    ...getDefaultModelParams(activeModelConfig),
  };

  for (const opt of parametersTab?.options ?? []) {
    if (isModelOption(opt)) continue;
    const key = normalizeOptionKey(opt);
    if (opt.default !== undefined && opt.default !== null) {
      parameters[key] = opt.default;
    } else {
      const allowed = getOptionAllowedValues(opt);
      if (allowed.length > 0) parameters[key] = allowed[0];
    }
  }

  return {
    features: buildInitialFeatures(findTab("features")),
    states: buildInitialStates(findTab("states")),
    rewards: buildInitialRewards(findTab("rewards")),
    actions,
    gameConfig,
    selectedModel,
    parameters,
  };
}

export function isModelSelectionLocked(challenge: ChallengeData | null): boolean {
  const paramsTab = challenge?.solution_template?.find(
    (t) => t.type === "parameters"
  );
  if (!paramsTab) return false;
  if (paramsTab.status === "read_only") return true;
  const modelOpt = paramsTab.options?.find(isModelOption);
  return Boolean(modelOpt?.lock);
}

export function selectChallengeModel(
  draft: ChallengeSolutionDraft,
  modelId: string
): ChallengeSolutionDraft {
  const resolved = resolveChallengeModel(modelId);
  const defaults = getDefaultModelParams(resolved);
  return {
    ...draft,
    selectedModel: modelId,
    parameters: {
      ...defaults,
      ...draft.parameters,
    },
  };
}
