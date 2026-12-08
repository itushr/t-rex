import type { DinoAction, RLConfig } from "./types";

export interface StateDef {
  key: string;
  label: string;
  desc: string;
  type: string;
}

export const FIXED_DINO_STATES: StateDef[] = [
  { key: "tti_bucket", label: "tti_bucket", desc: "none / 0-8 / 9-14 / 15-20 / 21-28 / 29+ (dx / speed frames)", type: "categorical" },
  { key: "obstacle_zone", label: "obstacle_zone", desc: "ground_low / ground_tall / air_mid / air_high", type: "categorical" },
  { key: "obstacle_width", label: "obstacle_width", desc: "narrow (single) / wide (cluster)", type: "categorical" },
  { key: "next_gap", label: "next_gap", desc: "tight / clear", type: "categorical" },
];

export const AVAILABLE_ACTIONS: { key: DinoAction; label: string }[] = [
  { key: "none", label: "NOOP (Run)" },
  { key: "jump", label: "Jump" },
  { key: "duck", label: "Duck" },
];

export const DEFAULT_RL_CONFIG: RLConfig = {
  alpha: 0.1,
  gamma: 0.95,
  background: false,
  rewards: {
    crash_penalty: -10.0,
    clear_obstacle: 1.0,
    survive: 0.0,
    action_cost: -0.02,
  },
  enabledRewards: {
    crash_penalty: true,
    clear_obstacle: true,
    survive: true,
    action_cost: true,
  },
  actions: ["none", "jump", "duck"],
  stateDefs: FIXED_DINO_STATES,
  availableActions: AVAILABLE_ACTIONS,
};
