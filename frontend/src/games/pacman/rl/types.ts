export type PacmanRLAction = "up" | "down" | "left" | "right";

export interface PacmanRewardConfig {
  collect_pellet: number;
  collect_power_pellet: number;
  eat_ghost: number;
  complete_level: number;
  move_closer_pellet: number;
  move_farther_pellet: number;
  death_penalty: number;
  wall_collision: number;
  stationary: number;
  danger_proximity: number;
  escape_ghost: number;
  approach_vulnerable_ghost: number;
}

export interface PacmanRLConfig {
  alpha: number;
  gamma: number;
  rewards: PacmanRewardConfig;
  enabledRewards: Record<keyof PacmanRewardConfig, boolean>;
  actions: PacmanRLAction[];
  stateDefs?: { key: string; label: string; desc: string; type: string }[];
  availableActions?: { key: PacmanRLAction; label: string }[];
}
