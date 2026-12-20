export type GameLifecycleStatus = "waiting" | "playing" | "paused" | "game_over";

export type LifecycleCommand = "start" | "pause" | "resume" | "restart" | "togglePause";

export type DerivedValue = number | boolean | string;

export interface DerivedDiscreteCase {
  readonly when: string;
  readonly value: DerivedValue;
}

export interface DerivedDiscreteSpec {
  readonly discrete: readonly DerivedDiscreteCase[];
  readonly default: DerivedValue;
}

export type DerivedExprSpec = string | number | boolean | DerivedDiscreteSpec;
export type DerivedSpecMap = Readonly<Record<string, DerivedExprSpec>>;

export interface RewardRuleSpec {
  readonly event?: string;
  readonly when?: string;
  readonly points: number | string;
  readonly enabled?: boolean;
}

export type RewardPolicySpec =
  | readonly RewardRuleSpec[]
  | Readonly<Record<string, number | string | RewardRuleSpec>>;

export interface WasmGameInstance {
  id: string;
  observations: Record<string, DerivedValue>;
  observationKeys: () => string[];
  observationVector: () => Float32Array;
  setFeatures: (spec: DerivedSpecMap | string) => string | undefined;
  features: Record<string, DerivedValue>;
  featureKeys: () => string[];
  featureVector: () => Float32Array;
  setState: (spec: DerivedSpecMap | string) => string | undefined;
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

export interface InputAction {
  readonly control?: string;
  readonly mode?: "trigger" | "hold";
  readonly release?: string;
  readonly onGameOver?: "restart";
  readonly onPaused?: "resume";
  readonly lifecycle?: LifecycleCommand;
  readonly when?: readonly GameLifecycleStatus[];
}

export interface KeyboardBinding extends InputAction {
  readonly codes: readonly string[];
  readonly preventDefault?: boolean;
}

export interface MouseBinding extends InputAction {
  readonly buttons: readonly number[];
  readonly preventDefault?: boolean;
}

export type TouchGesture =
  | "tap"
  | "hold"
  | "swipe-up"
  | "swipe-down"
  | "swipe-left"
  | "swipe-right";

export type TouchZone = "any" | "left" | "right" | "top" | "bottom";

export interface TouchBinding extends InputAction {
  readonly gesture: TouchGesture;
  readonly zone?: TouchZone;
}

export interface PlayControlsConfig {
  readonly keyboard?: readonly KeyboardBinding[];
  readonly mouse?: readonly MouseBinding[];
  readonly touch?: readonly TouchBinding[];
}

export interface PlayCanvasConfig {
  readonly background?: string;
  readonly pixelated?: boolean;
  readonly invertClass?: string;
}

export interface PlayWasmConfig {
  readonly path: string;
  readonly factory: string;
}

export interface PlayGameConfig {
  readonly id: string;
  readonly aliases?: readonly string[];
  readonly name: string;
  readonly wasm?: PlayWasmConfig | null;
  readonly settings?: Readonly<Record<string, boolean | number | string>>;
  readonly canvas?: PlayCanvasConfig;
  readonly features?: DerivedSpecMap;
  readonly state?: DerivedSpecMap;
  readonly rewards?: RewardPolicySpec;
  readonly controls: PlayControlsConfig;
}
