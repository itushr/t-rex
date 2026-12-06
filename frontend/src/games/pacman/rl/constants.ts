import type { PacmanRLAction, PacmanRLConfig } from "./types";

export const FIXED_PACMAN_STATES = [
  { key: "legal_moves", label: "legal_moves", desc: "Available open corridor directions (U, D, L, R)", type: "categorical" },
  { key: "ghost_dist", label: "ghost_dist", desc: "Proximity to closest dangerous ghost (safe / near / danger)", type: "categorical" },
  { key: "ghost_dir", label: "ghost_dir", desc: "Relative direction to closest dangerous ghost (none / up / down / left / right)", type: "categorical" },
  { key: "food_dir", label: "food_dir", desc: "Direction to closest reachable pellet (up / down / left / right)", type: "categorical" },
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
  gamma: 0.95,
  rewards: {
    collect_pellet: 10,
    collect_power_pellet: 25,
    eat_ghost: 50,
    complete_level: 200,
    move_closer_pellet: 1,
    move_farther_pellet: -1,
    death_penalty: -100,
    wall_collision: -5,
    stationary: -0.5,
    danger_proximity: -5,
    escape_ghost: 3,
    approach_vulnerable_ghost: 2,
  },
  enabledRewards: {
    collect_pellet: true,
    collect_power_pellet: true,
    eat_ghost: true,
    complete_level: true,
    move_closer_pellet: true,
    move_farther_pellet: true,
    death_penalty: true,
    wall_collision: true,
    stationary: true,
    danger_proximity: true,
    escape_ghost: true,
    approach_vulnerable_ghost: true,
  },
  actions: ["up", "down", "left", "right"],
  stateDefs: FIXED_PACMAN_STATES,
  availableActions: AVAILABLE_PACMAN_ACTIONS,
};
