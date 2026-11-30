export type PacmanRLAction = "up" | "down" | "left" | "right";

export interface PacmanRewardConfig {
  survive: number;
  eat_pellet: number;
  eat_energizer: number;
  eat_ghost: number;
  ghost_penalty: number;
  move_toward_food: number;
  danger_proximity: number;
  wall_bump: number;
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
