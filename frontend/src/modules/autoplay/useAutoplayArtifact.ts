import { useEffect, useState } from "react";
import type {
  DerivedExprSpec,
  DerivedSpecEntry,
  DerivedSpecInput,
  DerivedSpecMap,
} from "../../components/modules/derivedTypes";
import { fetchDashboardFile, type DashboardFileResponse } from "../../components/modules/fileApi";
import { resolveGame } from "../../components/modules/gameLoader";
import type { ModuleGameConfig } from "../../components/modules/gameTypes";
import { resolveModel } from "../../components/modules/modelLoader";
import type { ModuleModelConfig } from "../../components/modules/modelTypes";

export type AutoplayLearningMode = "reinforcement" | "imitation";

export interface AutoplayArtifact {
  loading: boolean;
  notFound: boolean;
  file: DashboardFileResponse | null;
  learningMode: AutoplayLearningMode;
  gameConfig: ModuleGameConfig | undefined;
  modelConfig: ModuleModelConfig | undefined;
  artifactJson: string | null;
  savedGameSettings: Record<string, boolean | number | string>;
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
  savedGameSettings: {},
  savedFeatures: undefined,
  savedStates: undefined,
  savedActions: [],
  tickMs: 50,
};

function asObj(v: unknown): Record<string, unknown> {
  return v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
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
  return gameConfig.features;
}

function resolveSavedStates(
  cfg: Record<string, unknown>,
  gameConfig: ModuleGameConfig
): DerivedSpecInput | undefined {
  const raw = cfg.states;
  if (Array.isArray(raw)) return raw as DerivedSpecEntry[];
  if (!raw || typeof raw !== "object") return gameConfig.state;

  const map = raw as Record<string, DerivedExprSpec>;
  const order: string[] = [];
  if (Array.isArray(cfg.features)) {
    for (const k of cfg.features) {
      if (typeof k === "string" && k in map && !order.includes(k)) order.push(k);
    }
  }
  for (const k of Object.keys(gameConfig.state ?? {})) {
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

        const r2Res = await fetch(file.url);
        if (!r2Res.ok) throw new Error(`Model artifact fetch failed (${r2Res.status})`);
        const artifactJson = await r2Res.text();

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

        const learningMode: AutoplayLearningMode =
          modelConfig.type === "supervised" || cfg.learningType === "imitation"
            ? "imitation"
            : "reinforcement";

        const savedFeatures = resolveSavedFeatures(cfg, gameConfig);
        const savedStates = learningMode === "reinforcement" ? resolveSavedStates(cfg, gameConfig) : undefined;
        const savedActions =
          Array.isArray(cfg.actions) && cfg.actions.length > 0
            ? cfg.actions.map(String)
            : [...(gameConfig.actions ?? [])];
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
            savedGameSettings,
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
