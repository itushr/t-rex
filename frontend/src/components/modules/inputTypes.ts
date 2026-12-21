import type { GameLifecycleStatus } from "./gameTypes";

export type LifecycleCommand = "start" | "pause" | "resume" | "restart" | "togglePause";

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

export interface ModuleControlsConfig {
  readonly keyboard?: readonly KeyboardBinding[];
  readonly mouse?: readonly MouseBinding[];
  readonly touch?: readonly TouchBinding[];
}
