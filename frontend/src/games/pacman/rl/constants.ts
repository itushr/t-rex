import type { PacmanRLAction, PacmanRLConfig } from "./types";

export const FIXED_PACMAN_STATES = [
  { key: "wall_mask", label: "wall_mask", desc: "4-bit mask (U/D/L/R blocked, ~11-14 valid combos)", type: "categorical" },
  { key: "nearest_food_dir", label: "nearest_food_dir", desc: "UP / DOWN / LEFT / RIGHT along BFS shortest maze path", type: "categorical" },
  { key: "nearest_ghost_dir", label: "nearest_ghost_dir", desc: "NONE / UP / DOWN / LEFT / RIGHT within 6-tile threat radius", type: "categorical" },
  { key: "nearest_ghost_dist", label: "nearest_ghost_dist", desc: "critical (1-2 tiles) / near (3-5 tiles) / safe (6+ tiles)", type: "categorical" },
  { key: "ghost_scared", label: "ghost_scared", desc: "0 (lethal) / 1 (edible)", type: "categorical" },
];

export const AVAILABLE_PACMAN_ACTIONS: { key: PacmanRLAction; label: string }[] = [
  { key: "up", label: "Up" },
  { key: "down", label: "Down" },
  { key: "left", label: "Left" },
  { key: "right", label: "Right" },
];

export const DEFAULT_PACMAN_RL_CONFIG: PacmanRLConfig = {
  alpha: 0.1,
  gamma: 0.95,
  rewards: {
    death_penalty: -20.0,
    complete_level: 20.0,
    eat_ghost: 5.0,
    collect_power_pellet: 2.0,
    collect_pellet: 1.0,
    empty_step: -0.05,
    reverse_penalty: -0.1,
    wall_collision: -0.5,
  },
  enabledRewards: {
    death_penalty: true,
    complete_level: true,
    eat_ghost: true,
    collect_power_pellet: true,
    collect_pellet: true,
    empty_step: true,
    reverse_penalty: true,
    wall_collision: true,
  },
  actions: ["up", "down", "left", "right"],
  stateDefs: FIXED_PACMAN_STATES,
  availableActions: AVAILABLE_PACMAN_ACTIONS,
};
