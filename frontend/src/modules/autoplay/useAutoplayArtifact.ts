import { useEffect, useState } from "react";
import type {
  DerivedExprSpec,
  DerivedSpecEntry,
  DerivedSpecInput,
  DerivedSpecMap,
} from "../../components/modules/derivedTypes";
import { fetchDashboardFile, type DashboardFileResponse } from "../../components/modules/fileApi";
import {
  getGameImitationFeatures,
  getGameRLState,
  getGameVariables,
  resolveGame,
} from "../../components/modules/gameLoader";
import type { ModuleGameConfig, RLStateType } from "../../components/modules/gameTypes";
import { resolveModel } from "../../components/modules/modelLoader";
import type { ModuleModelConfig } from "../../components/modules/modelTypes";
import type { DqnStateEncoderConfig } from "./onnxDqnRunner";
import type { FeatureEncoderConfig } from "./onnxImitationRunner";

export type AutoplayLearningMode = "reinforcement" | "imitation";

export interface AutoplayArtifact {
  loading: boolean;
  notFound: boolean;
  file: DashboardFileResponse | null;
  learningMode: AutoplayLearningMode;
  gameConfig: ModuleGameConfig | undefined;
  modelConfig: ModuleModelConfig | undefined;
  artifactJson: string | null;
  artifactBytes: Uint8Array | null;
  savedEncoder: FeatureEncoderConfig | null;
  savedStateEncoder: DqnStateEncoderConfig | null;
  savedClasses: string[];
  savedFeatureNames: string[];
  savedGameSettings: Record<string, boolean | number | string>;
  savedVariables: DerivedSpecMap | undefined;
  savedFeatures: DerivedSpecMap | undefined;
  savedStates: DerivedSpecInput | undefined;
  savedActions: string[];
  tickMs: number;
}

const INITIAL_STATE: AutoplayArtifact = {
  loading: true,
  notFound: false,
  file: null,
  learningMode: "reinforcement",
  gameConfig: undefined,
  modelConfig: undefined,
  artifactJson: null,
  artifactBytes: null,
  savedEncoder: null,
  savedStateEncoder: null,
  savedClasses: [],
  savedFeatureNames: [],
  savedGameSettings: {},
  savedVariables: undefined,
  savedFeatures: undefined,
  savedStates: undefined,
  savedActions: [],
  tickMs: 50,
};

function asObj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

function resolveSavedVariables(
  cfg: Record<string, unknown>,
  gameConfig: ModuleGameConfig
): DerivedSpecMap | undefined {
  const raw = cfg.variables ?? cfg.variableSpecs ?? cfg.variable_specs;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const entries = Object.entries(raw as Record<string, unknown>);
    if (entries.length > 0) {
      return raw as DerivedSpecMap;
    }
  }
  return getGameVariables(gameConfig);
}

function resolveSavedFeatures(
  cfg: Record<string, unknown>,
  gameConfig: ModuleGameConfig
): DerivedSpecMap | undefined {
  const raw = cfg.featureSpecs ?? cfg.feature_specs;
  if (raw && typeof raw === "object" && !Array.isArray(raw)) {
    const entries = Object.entries(raw as Record<string, unknown>);
    if (entries.length > 0) {
      return raw as DerivedSpecMap;
    }
  }
  return getGameImitationFeatures(gameConfig);
}

function resolveSavedEncoder(cfg: Record<string, unknown>): FeatureEncoderConfig | null {
  const raw = asObj(cfg.encoder);
  if (!Array.isArray(raw.encoded_features) || raw.encoded_features.length === 0) return null;
  const rawCategories = asObj(raw.categories);
  const categories: Record<string, string[]> = {};
  for (const [k, v] of Object.entries(rawCategories)) {
    if (Array.isArray(v)) categories[k] = v.map(String);
  }
  return {
    raw_features: Array.isArray(raw.raw_features) ? raw.raw_features.map(String) : [],
    numeric_features: Array.isArray(raw.numeric_features) ? raw.numeric_features.map(String) : [],
    categorical_features: Array.isArray(raw.categorical_features)
      ? raw.categorical_features.map(String)
      : [],
    categories,
    encoded_features: raw.encoded_features.map(String),
  };
}

function resolveSavedStateEncoder(cfg: Record<string, unknown>): DqnStateEncoderConfig | null {
  const raw = asObj(cfg.stateEncoder ?? cfg.state_encoder);
  const inputDim =
    typeof raw.input_dim === "number" && Number.isFinite(raw.input_dim) && raw.input_dim > 0
      ? Math.round(raw.input_dim)
      : typeof cfg.inputDim === "number" && Number.isFinite(cfg.inputDim) && cfg.inputDim > 0
        ? Math.round(cfg.inputDim)
        : 0;
  if (inputDim <= 0) return null;

  const numericSlots: Record<string, number> = {};
  for (const [k, v] of Object.entries(asObj(raw.numeric_slots))) {
    if (typeof v === "number" && Number.isFinite(v)) numericSlots[k] = v;
  }
  const tokenSlots: Record<string, number> = {};
  for (const [k, v] of Object.entries(asObj(raw.token_slots))) {
    if (typeof v === "number" && Number.isFinite(v)) tokenSlots[k] = v;
  }
  const nextFree =
    typeof raw.next_free === "number" && Number.isFinite(raw.next_free) ? raw.next_free : 0;

  return {
    input_dim: inputDim,
    numeric_slots: numericSlots,
    token_slots: tokenSlots,
    next_free: nextFree,
  };
}

function resolveSavedStates(
  cfg: Record<string, unknown>,
  gameConfig: ModuleGameConfig,
  stateType: RLStateType
): DerivedSpecInput | undefined {
  const defaultState = getGameRLState(gameConfig, stateType);
  const raw = cfg.states;
  if (Array.isArray(raw)) return raw as DerivedSpecEntry[];
  if (!raw || typeof raw !== "object") return defaultState;

  const map = raw as Record<string, DerivedExprSpec>;
  const order: string[] = [];
  if (Array.isArray(cfg.features)) {
    for (const k of cfg.features) {
      if (typeof k === "string" && k in map && !order.includes(k)) order.push(k);
    }
  }
  for (const k of Object.keys(defaultState ?? {})) {
    if (k in map && !order.includes(k)) order.push(k);
  }
  for (const k of Object.keys(map)) {
    if (!order.includes(k)) order.push(k);
  }
  return order.map((name) => ({ name, expr: map[name] }));
}

export function useAutoplayArtifact(id?: string): AutoplayArtifact {
  const [state, setState] = useState<AutoplayArtifact>(INITIAL_STATE);

  useEffect(() => {
    const fileId = (id ?? "").trim();
    if (!fileId) return void setState({ ...INITIAL_STATE, loading: false, notFound: true });
    let cancelled = false;
    setState(INITIAL_STATE);

    async function load() {
      try {
        const file = await fetchDashboardFile(fileId);
        const cfg = asObj(file.config);
        const gameConfig = resolveGame(file.game);
        const modelKey =
          typeof cfg.model === "string"
            ? cfg.model
            : typeof cfg.modelType === "string"
              ? cfg.modelType
              : typeof cfg.model_type === "string"
                ? cfg.model_type
                : "";
        const modelConfig = resolveModel(modelKey);
        if (!gameConfig || !modelConfig || !file.url) {
          return void (!cancelled && setState({ ...INITIAL_STATE, loading: false, notFound: true }));
        }

        const learningMode: AutoplayLearningMode =
          modelConfig.type === "supervised" || cfg.learningType === "imitation"
            ? "imitation"
            : "reinforcement";

        const isOnnx =
          cfg.format === "onnx" || file.key.toLowerCase().endsWith(".onnx");

        const r2Res = await fetch(file.url);
        if (!r2Res.ok) throw new Error(`Model artifact fetch failed (${r2Res.status})`);

        let artifactJson: string | null = null;
        let artifactBytes: Uint8Array | null = null;
        if (isOnnx) {
          artifactBytes = new Uint8Array(await r2Res.arrayBuffer());
        } else {
          artifactJson = await r2Res.text();
        }

        const rawGameSettings = asObj(cfg.gameSettings ?? cfg.gameConfig);
        const savedGameSettings: Record<string, boolean | number | string> = {
          ...(gameConfig.settings ?? {}),
        };
        for (const [k, v] of Object.entries(rawGameSettings)) {
          if (
            k !== "rendering" &&
            (typeof v === "boolean" || typeof v === "number" || typeof v === "string")
          ) {
            savedGameSettings[k] = v;
          }
        }
        savedGameSettings.rendering = true;

        const stateType: RLStateType =
          cfg.stateType === "numeric" || cfg.state_type === "numeric"
            ? "numeric"
            : cfg.stateType === "discrete" || cfg.state_type === "discrete"
              ? "discrete"
              : (modelConfig.stateType ?? "discrete");
        const savedVariables = resolveSavedVariables(cfg, gameConfig);
        const savedFeatures = resolveSavedFeatures(cfg, gameConfig);
        const savedStates =
          learningMode === "reinforcement"
            ? resolveSavedStates(cfg, gameConfig, stateType)
            : undefined;
        const savedActions =
          Array.isArray(cfg.actions) && cfg.actions.length > 0
            ? cfg.actions.map(String)
            : [...(gameConfig.actions ?? [])];
        const savedClasses =
          Array.isArray(cfg.classes) && cfg.classes.length > 0
            ? cfg.classes.map(String)
            : savedActions;
        const savedFeatureNames = Array.isArray(cfg.features) ? cfg.features.map(String) : [];
        const savedEncoder = resolveSavedEncoder(cfg);
        const savedStateEncoder = resolveSavedStateEncoder(cfg);

        const rlCfg = asObj(cfg.rl);
        const tickMs =
          typeof rlCfg.tickMs === "number" && rlCfg.tickMs > 0
            ? rlCfg.tickMs
            : (gameConfig.rl?.tickMs ?? 50);

        if (!cancelled) {
          setState({
            loading: false,
            notFound: false,
            file,
            learningMode,
            gameConfig,
            modelConfig,
            artifactJson,
            artifactBytes,
            savedEncoder,
            savedStateEncoder,
            savedClasses,
            savedFeatureNames,
            savedGameSettings,
            savedVariables,
            savedFeatures,
            savedStates,
            savedActions,
            tickMs,
          });
        }
      } catch {
        if (!cancelled) setState({ ...INITIAL_STATE, loading: false, notFound: true });
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [id]);

  return state;
}
