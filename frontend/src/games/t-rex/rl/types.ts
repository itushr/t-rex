export type DinoAction = "jump" | "duck" | "none";

export interface RewardConfig {
  crash_penalty: number;
  clear_obstacle: number;
  survive: number;
  action_cost: number;
}

export interface RLConfig {
  alpha: number;
  gamma: number;
  background?: boolean;
  rewards: RewardConfig;
  enabledRewards: Record<keyof RewardConfig, boolean>;
  actions: DinoAction[];
  stateDefs?: { key: string; label: string; desc: string; type: string }[];
  availableActions?: { key: any; label: string }[];
}
