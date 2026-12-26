import type { ModuleWasmConfig, RLStateType } from "./gameTypes";

export type ModelLearningType = "reinforcement" | "supervised" | "unsupervised";
export type ModelParamPrimitive = boolean | number | string;

export interface ModelParamChoice {
  readonly value: string;
  readonly desc: string;
}

export interface ModelParamField {
  readonly default: ModelParamPrimitive;
  readonly type: "number" | "toggle" | "select";
  readonly label?: string;
  readonly subtitle?: string;
  readonly range?: readonly [number | undefined, number | undefined];
  readonly step?: number | "any";
  readonly integer?: boolean;
  readonly options?: readonly ModelParamChoice[];
}

export type ModelParamEntry = ModelParamPrimitive | ModelParamField;
export type ModelParamsSchema = Readonly<Record<string, ModelParamEntry>>;

export interface ModelTableVisualizerData {
  readonly type: "table";
  readonly source: "getInspectData" | "serializePolicy";
  readonly rowsPath?: string;
  readonly keyColumn?: { readonly field: string; readonly label?: string };
  readonly valueColumns?: { readonly field: string; readonly highlightField?: string };
  readonly summary?: Readonly<Record<string, string>>;
}

export type ModelVisualizerData = ModelTableVisualizerData;

export interface ModelVisualizerTabSpec {
  readonly tabName: string;
  readonly data: ModelVisualizerData;
}

export interface ModuleModelSaveConfig {
  readonly modelType: string;
  readonly endpoint: string;
}

export interface ModuleModelConfig {
  readonly id: string;
  readonly name: string;
  readonly type: ModelLearningType;
  readonly stateType?: RLStateType;
  readonly aliases?: readonly string[];
  readonly wasm?: ModuleWasmConfig | null;
  readonly params?: ModelParamsSchema;
  readonly visualizer?: Readonly<Record<string, ModelVisualizerTabSpec>>;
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

export interface WasmImitationPrediction {
  action: string;
  probabilities: Record<string, number>;
  path: number[];
}

export interface WasmImitationModelInstance {
  id: string;
  params: Record<string, boolean | number | string | string[]>;
  isFitted: boolean;
  actions: () => string[];
  features: () => string[];
  fit: (dataset: unknown) => Record<string, unknown>;
  fitCsv: (csv: string, targetCol?: string) => Record<string, unknown>;
  predict: (
    features: Record<string, boolean | number | string> | Float32Array | number[],
    validActions?: string[]
  ) => string;
  predictDetail: (
    features: Record<string, boolean | number | string>,
    validActions?: string[]
  ) => WasmImitationPrediction;
  updateConfig: (config: Record<string, unknown>) => void;
  getInspectData: () => Record<string, unknown>;
  serializeModel: () => Record<string, unknown>;
  loadModel: (model: Record<string, unknown> | string) => string | undefined;
  reset: () => void;
  destroy: () => void;
}

export type WasmModelInstance = WasmRLAgentInstance | WasmImitationModelInstance;
