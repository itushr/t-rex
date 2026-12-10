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

export interface PacmanDqnRewardConfig {
  complete_level: number;
  death_penalty: number;
  eat_ghost: number;
  collect_power_pellet: number;
  collect_pellet: number;
  egg_closer: number;
  egg_farther: number;
  normal_ghost_closer: number;
  normal_ghost_farther: number;
  scared_ghost_closer: number;
  living_step: number;
  wall_collision: number;
  reverse_penalty: number;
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

export interface PacmanDqnRLConfig {
  alpha: number;
  gamma: number;
  dqnLr?: number;
  batchSize?: number;
  hiddenUnits?: number;
  targetSyncSteps?: number;
  epsilonDecay?: number;
  rewards: PacmanDqnRewardConfig;
  enabledRewards: Record<keyof PacmanDqnRewardConfig, boolean>;
  actions: PacmanRLAction[];
  availableActions?: { key: PacmanRLAction; label: string }[];
}
