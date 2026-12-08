import type { DinoAction, RLConfig } from "./types";

export interface StateDef {
  key: string;
  label: string;
  desc: string;
  type: string;
}

export const FIXED_DINO_STATES: StateDef[] = [
  { key: "dino_motion", label: "dino_motion", desc: "ground / ducking / jump_up (vy<0) / jump_down (vy>=0)", type: "categorical" },
  { key: "tti_bucket", label: "tti_bucket", desc: "none / far / mid / close / imminent (speed-scaled TTI)", type: "categorical" },
  { key: "obst_type", label: "obst_type", desc: "cactus / bird_low / bird_mid / bird_high / none", type: "categorical" },
];

export const AVAILABLE_ACTIONS: { key: DinoAction; label: string }[] = [
  { key: "jump", label: "Jump" },
  { key: "duck", label: "Duck" },
  { key: "none", label: "None (Run)" },
];

export const DEFAULT_RL_CONFIG: RLConfig = {
  alpha: 0.15,
  gamma: 0.95,
  background: false,
  rewards: {
    crash_penalty: -1.0,
    clear_obstacle: 0.35,
    survive: 0.015,
    wasted_jump: -0.05,
    wrong_duck: -0.03,
    redundant_air_jump: -0.02,
    air_speed_drop: 0.0,
  },
  enabledRewards: {
    crash_penalty: true,
    clear_obstacle: true,
    survive: true,
    wasted_jump: true,
    wrong_duck: true,
    redundant_air_jump: true,
    air_speed_drop: true,
  },
  actions: ["jump", "duck", "none"],
  stateDefs: FIXED_DINO_STATES,
  availableActions: AVAILABLE_ACTIONS,
};
