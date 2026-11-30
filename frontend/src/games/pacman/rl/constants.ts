import type { PacmanRLAction, PacmanRLConfig } from "./types";

export const FIXED_PACMAN_STATES = [
  { key: "legal_moves", label: "legal_moves", desc: "Available open corridor directions (U, D, L, R)", type: "categorical" },
  { key: "ghost_dist", label: "ghost_dist", desc: "Proximity to closest dangerous ghost (safe / near / danger)", type: "categorical" },
  { key: "ghost_dir", label: "ghost_dir", desc: "Relative direction to closest dangerous ghost (none / up / down / left / right)", type: "categorical" },
  { key: "food_dir", label: "food_dir", desc: "Direction to closest uneaten pellet (up / down / left / right)", type: "categorical" },
  { key: "food_dist", label: "food_dist", desc: "Proximity to closest food (adjacent / near / far)", type: "categorical" },
];

export const AVAILABLE_PACMAN_ACTIONS: { key: PacmanRLAction; label: string }[] = [
  { key: "up", label: "Up" },
  { key: "down", label: "Down" },
  { key: "left", label: "Left" },
  { key: "right", label: "Right" },
];

export const DEFAULT_PACMAN_RL_CONFIG: PacmanRLConfig = {
  alpha: 0.15,
  gamma: 0.90,
  rewards: {
    survive: 0.05,
    eat_pellet: 2.00,
    eat_energizer: 5.00,
    eat_ghost: 10.00,
    ghost_penalty: -20.00,
    move_toward_food: 0.20,
    danger_proximity: -1.50,
    wall_bump: -0.50,
  },
  enabledRewards: {
    survive: true,
    eat_pellet: true,
    eat_energizer: true,
    eat_ghost: true,
    ghost_penalty: true,
    move_toward_food: true,
    danger_proximity: true,
    wall_bump: true,
  },
  actions: ["up", "down", "left", "right"],
  stateDefs: FIXED_PACMAN_STATES,
  availableActions: AVAILABLE_PACMAN_ACTIONS,
};
