export type GameLifecycleStatus = "waiting" | "playing" | "paused" | "game_over";

export type LifecycleCommand = "start" | "pause" | "resume" | "restart" | "togglePause";

export interface WasmGameInstance {
  id: string;
  observations: Record<string, number | boolean | string>;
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
  readonly controls: PlayControlsConfig;
}
