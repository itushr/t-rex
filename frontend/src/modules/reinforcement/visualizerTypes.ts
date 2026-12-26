import type { DerivedValue } from "../../components/modules/derivedTypes";

export interface EpisodeScorePoint {
  episode: number;
  score: number;
}

export interface StepPredictionSnapshot {
  stateKey: string;
  predictedAction: string;
  executedAction: string;
}

export interface GameStateSnapshot {
  stateKey: string;
  totalReward: number;
  state: Record<string, DerivedValue>;
  variables: Record<string, DerivedValue>;
  observations: Record<string, DerivedValue>;
  prediction: StepPredictionSnapshot | null;
}
