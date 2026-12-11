export type PacmanRLAction = "up" | "down" | "left" | "right";

export interface PacmanRewardConfig {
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
  dqnLr?: number;
  batchSize?: number;
  hiddenUnits?: number;
  targetSyncSteps?: number;
  epsilonDecay?: number;
  rewards: PacmanRewardConfig;
  enabledRewards: Record<keyof PacmanRewardConfig, boolean>;
  actions: PacmanRLAction[];
  stateDefs?: { key: string; label: string; desc: string; type: string }[];
  availableActions?: { key: PacmanRLAction; label: string }[];
}
