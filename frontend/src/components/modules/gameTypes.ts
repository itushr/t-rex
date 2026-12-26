import type { DerivedSpecInput, DerivedSpecMap, DerivedValue, RewardPolicySpec } from "./derivedTypes";
import type { ModuleControlsConfig } from "./inputTypes";

export type {
  DerivedDiscreteCase,
  DerivedDiscreteSpec,
  DerivedExprSpec,
  DerivedSpecEntry,
  DerivedSpecInput,
  DerivedSpecMap,
  DerivedValue,
  RewardPolicySpec,
  RewardRuleSpec,
} from "./derivedTypes";

export type GameLifecycleStatus = "waiting" | "playing" | "paused" | "game_over";

export interface WasmGameInstance {
  id: string;
  observations: Record<string, DerivedValue>;
  observationKeys: () => string[];
  observationVector: () => Float32Array;
  setFeatures: (spec: DerivedSpecMap | string) => string | undefined;
  features: Record<string, DerivedValue>;
  featureKeys: () => string[];
  featureVector: () => Float32Array;
  setState: (spec: DerivedSpecInput | string) => string | undefined;
  state: Record<string, DerivedValue>;
  stateKeys: () => string[];
  stateKey: () => string;
  stateVector: () => Float32Array;
  setRewards: (spec: RewardPolicySpec | string) => string | undefined;
  reward: number;
  totalReward: number;
  consumeReward: () => number;
  resetReward: () => void;
  settings: Record<string, boolean | number | string>;
  controls: {
    action: (name: string, active?: boolean) => void;
    validActions: () => string[];
    [key: string]: unknown;
  };
  lifecycle: {
    start: () => void;
    pause: () => void;
    resume: () => void;
    restart: () => void;
    step: (dtMs: number) => void;
    status: () => GameLifecycleStatus;
  };
  onEvent: (name: string, cb: (payload: Record<string, unknown>) => void) => () => void;
  attachCanvas: (canvas: HTMLCanvasElement) => void;
  resize: (width: number, height: number) => void;
  render: () => void;
  destroy: () => void;
}

export interface ModuleCanvasConfig {
  readonly background?: string;
  readonly pixelated?: boolean;
  readonly invertClass?: string;
}

export interface ModuleWasmConfig {
  readonly path: string;
  readonly factory: string;
}

export interface ModuleGameRLConfig {
  readonly tickMs?: number;
  readonly restartDelayMs?: number;
}

export interface ModuleSettingMeta {
  readonly label?: string;
  readonly subtitle?: string;
  readonly range?: readonly [number | undefined, number | undefined];
  readonly step?: number | "any";
  readonly integer?: boolean;
}

export interface ModuleGameConfig {
  readonly id: string;
  readonly aliases?: readonly string[];
  readonly name: string;
  readonly thumbnail?: string;
  readonly wasm?: ModuleWasmConfig | null;
  readonly settings?: Readonly<Record<string, boolean | number | string>>;
  readonly settingsMeta?: Readonly<Record<string, ModuleSettingMeta>>;
  readonly canvas?: ModuleCanvasConfig;
  readonly actions?: readonly string[];
  readonly rl?: ModuleGameRLConfig;
  readonly features?: DerivedSpecMap;
  readonly state?: DerivedSpecMap;
  readonly rewards?: RewardPolicySpec;
  readonly controls: ModuleControlsConfig;
}
