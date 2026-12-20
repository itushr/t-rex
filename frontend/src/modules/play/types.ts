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

export type InputTarget =
  | {
      type: "control";
      control: string;
      mode: "trigger" | "hold";
      releaseControl?: string;
      whenGameOver?: "restart";
      whenPaused?: "resume";
    }
  | {
      type: "lifecycle";
      command: LifecycleCommand;
      onlyWhenStatus?: GameLifecycleStatus[];
    };

export interface KeyboardBinding {
  codes: string[];
  target: InputTarget;
  preventDefault?: boolean;
}

export interface MouseBinding {
  /** Standard MouseEvent.button values (0 = left, 1 = middle, 2 = right). */
  buttons: number[];
  target: InputTarget;
  preventDefault?: boolean;
}

export type TouchGesture =
  | "tap"
  | "hold"
  | "swipe-up"
  | "swipe-down"
  | "swipe-left"
  | "swipe-right";

export type TouchZone = "any" | "left" | "right" | "top" | "bottom";

export interface TouchBinding {
  gesture: TouchGesture;
  zone?: TouchZone;
  target: InputTarget;
}

export interface PlayControlsConfig {
  keyboard?: KeyboardBinding[];
  mouse?: MouseBinding[];
  touch?: TouchBinding[];
}

export interface PlayCanvasConfig {
  background?: string;
  pixelated?: boolean;
  invertClass?: string;
}

export interface PlayGameConfig {
  id: string;
  aliases?: string[];
  name: string;
  load: () => Promise<WasmGameInstance>;
  defaultSettings?: Record<string, boolean | number | string>;
  canvas?: PlayCanvasConfig;
  controls: PlayControlsConfig;
}
