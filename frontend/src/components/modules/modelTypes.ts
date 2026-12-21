import type { ModuleWasmConfig } from "./gameTypes";

export type ModelLearningType = "reinforcement" | "supervised" | "unsupervised";

export interface ModuleModelSaveConfig {
  readonly modelType: string;
  readonly endpoint: string;
}

export interface ModuleModelConfig {
  readonly id: string;
  readonly name: string;
  readonly type: ModelLearningType;
  readonly aliases?: readonly string[];
  readonly wasm?: ModuleWasmConfig | null;
  readonly params?: Readonly<Record<string, boolean | number | string>>;
  readonly save?: ModuleModelSaveConfig;
}

export interface WasmTransition {
  state: string;
  action: string;
  reward: number;
  nextState: string;
  nextValidActions?: string[];
  done?: boolean;
}

export interface WasmRLAgentInstance {
  id: string;
  params: Record<string, boolean | number | string | string[]>;
  predict: (state: string, validActions?: string[]) => string;
  selectAction: (state: string, validActions?: string[]) => string;
  getLastPredictedAction: () => string | null;
  recordStep: (transition: WasmTransition) => void;
  endEpisode: (terminalReward: number) => void;
  updateConfig: (config: Record<string, unknown>) => void;
  getInspectData: () => Record<string, unknown>;
  serializePolicy: () => Record<string, unknown>;
  loadPolicy: (policy: Record<string, unknown> | string) => string | undefined;
  reset: () => void;
  destroy: () => void;
}
