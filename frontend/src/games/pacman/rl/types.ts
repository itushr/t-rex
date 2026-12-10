export type PacmanRLAction = "up" | "down" | "left" | "right";

export interface PacmanRewardConfig {
  death_penalty: number;
  complete_level: number;
  eat_ghost: number;
  collect_power_pellet: number;
  collect_pellet: number;
  empty_step: number;
  reverse_penalty: number;
  wall_collision: number;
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
