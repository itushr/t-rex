import type { FeatureEntryDraft } from "../immitation/featureTypes";
import type { RewardRuleDraft } from "../reinforcement/rewardTypes";
import type { StateEntryDraft } from "../reinforcement/stateTypes";

export type ChallengeDifficulty = "easy" | "medium" | "hard";

export type ChallengeType = "immitation" | "reinforcement";

export type ImmitationSolutionTab =
  | "features"
  | "actions"
  | "parameters"
  | "game_config";

export type ReinforcementSolutionTab =
  | "states"
  | "rewards"
  | "actions"
  | "game_config"
  | "parameters";

export type SolutionTabType = ImmitationSolutionTab | ReinforcementSolutionTab;

export type SolutionTabStatus = "open" | "test_only" | "read_only" | "hidden";

export interface SolutionOption {
  key?: string;
  title: string;
  desc?: string | null;
  show?: boolean;
  lock?: boolean;
  allowed_values?: unknown[] | null;
  allowed?: unknown[] | null;
  default?: unknown | null;
  range?: [number | undefined, number | undefined];
  step?: number | "any";
  integer?: boolean;
}

export interface SolutionTemplateTab {
  type: SolutionTabType;
  status: SolutionTabStatus;
  options?: SolutionOption[] | null;
}

export type VariableMeta =
  | string
  | {
      desc?: string;
      type?: string;
    };

export interface ChallengeTestDataset {
  title: string;
}

export interface ChallengeData {
  _id: string;
  frontendId?: number | null;
  slug?: string | null;
  title?: string | null;
  game?: string | null;
  difficulty?: ChallengeDifficulty | null;
  type: ChallengeType;
  problem?: string | null;
  acceptance_ratio?: number | null;
  like_count?: number | null;
  dislike_count?: number | null;
  play_count?: number | null;
  gameplay_time_limit?: number | null;
  training_time_limit?: number | null;
  models?: string[] | null;
  solution_template?: SolutionTemplateTab[] | null;
  variables?: Record<string, VariableMeta> | null;
  test_datasets?: ChallengeTestDataset[] | null;
}

export interface ChallengeFileItem {
  id: string;
  challenge_id: string;
  user_id: string;
  display_name: string;
  game: string;
  type: "dataset" | "model";
  config: Record<string, unknown>;
  timestamp: string;
}

export type SelectedDatasetRef =
  | { source: "user"; id: string; title: string }
  | { source: "test"; index: number; title: string };

export interface LoadedAutoplayModel {
  file: ChallengeFileItem;
  artifactBytes: Uint8Array | null;
  artifactJson: string | null;
  autoStartFast: boolean;
}

export interface SubmissionChip {
  label: string;
}

export interface SubmissionStepItem {
  id: string;
  status: "active" | "done" | "error";
  active: string;
  done: string;
  chips: SubmissionChip[];
}

export interface ChallengeSubmissionRecord {
  jobId: string;
  status: "running" | "done" | "error";
  playCount: number;
  gameplayTimeLimitSec: number;
  startedAt: number;
  elapsedMs: number;
  steps: SubmissionStepItem[];
  scores: number[];
  avgScore?: number;
  bestScore?: number;
  limiting?: string;
  error?: string;
  modelName?: string;
}

export interface ChallengeTestResult {
  score: number;
  scores: number[];
  limiting: string;
  elapsedMs: number;
  gameplayTimeLimitSec: number;
  file: ChallengeFileItem;
  url: string;
  metrics?: Record<string, unknown>;
  createdAt: number;
}

export interface AllowedVariableInfo {
  name: string;
  desc?: string;
  type?: string;
}

export interface ChallengeFeatureDraft extends FeatureEntryDraft {
  raw?: string;
  desc?: string;
  locked?: boolean;
}

export interface ChallengeStateDraft extends StateEntryDraft {
  desc?: string;
  locked?: boolean;
}

export interface ChallengeRewardDraft extends RewardRuleDraft {
  title?: string;
  desc?: string;
  locked?: boolean;
}

export interface ChallengeSolutionDraft {
  features: ChallengeFeatureDraft[];
  states: ChallengeStateDraft[];
  rewards: ChallengeRewardDraft[];
  actions: Record<string, boolean>;
  gameConfig: Record<string, unknown>;
  selectedModel: string;
  parameters: Record<string, unknown>;
}
