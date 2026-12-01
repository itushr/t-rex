export interface QTableEntry<A extends string = string> {
  stateKey: string;
  values: Record<A, number>;
  bestAction: A;
  bestValue: number;
}

export type RewardConfig = Record<string, number | undefined>;

export interface RLConfig<A extends string = string> {
  alpha: number;
  gamma: number;
  rewards: Record<string, number>;
  enabledRewards: Record<string, boolean>;
  actions: A[];
  stateDefs?: { key: string; label: string; desc: string; type: string }[];
  availableActions?: { key: A; label: string }[];
}
