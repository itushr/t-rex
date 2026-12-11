import type { GameStatus } from "../games/types";

export type RewardConfig = Record<string, number | undefined>;

export interface RLConfig<A extends string = string> {
  alpha: number;
  gamma: number;
  background?: boolean;
  epsilonEnabled?: boolean;
  selectedFeatures?: string[];
  gameConfig?: Record<string, any>;
  rewards: Record<string, number>;
  enabledRewards: Record<string, boolean>;
  actions: A[];
  stateDefs?: { key: string; label: string; desc: string; type: string }[];
  featureDefs?: { id: string; label: string; desc: string; category?: string }[];
  availableActions?: { key: A; label: string }[];
  [key: string]: any;
}

export interface RLTransition<S = any, A extends string = string> {
  state: S;
  action: A;
  reward: number;
  nextState: S;
  nextValidActions: A[];
  done: boolean;
}

export interface RLScorePoint {
  episode: number;
  score: number;
}

export interface RLStepPrediction {
  executedAction: string;
  predictedAction: string;
  stateKey?: string;
  recorderSnapshot: Record<string, any> | null;
  timestamp: number;
}

export interface RLInspectData {
  entries: any[];
  epsilon?: number;
  scoreHistory?: RLScorePoint[];
  scoreLabel?: string;
  getRecorderSnapshot?: () => Record<string, any> | null;
  getCurrentStateKey?: () => string | null;
  getLastPrediction?: () => RLStepPrediction | null;
  pausePerPrediction?: boolean;
  setPausePerPrediction?: (enabled: boolean) => void;
  [key: string]: any;
}

export interface RLAgentInstance<S = any, A extends string = string> {
  updateConfig: (cfg: RLConfig<A>) => void;
  selectAction: (state: S, validActions: A[]) => A;
  getLastPredictedAction?: () => A | null;
  recordStep: (transition: RLTransition<S, A>) => void;
  endEpisode: (terminalPenalty: number, meta?: { won?: boolean; score?: number }) => void;
  setScore?: (score: number) => void;
  getInspectData: () => RLInspectData;
  serializePolicy: () => Record<string, any>;
  reset: () => void;
}

export interface RLAgentInitOptions<S = any, A extends string = string> {
  actions: A[];
  alpha: number;
  gamma: number;
  nStep?: number;
  epsilon?: number;
  minEpsilon?: number;
  epsilonDecay?: number;
  epsilonEnabled?: boolean;
  dropDeadFrame?: boolean;
  serializeState?: (state: S) => string;
  toFeatureVector?: (state: S, featureOrder?: string[]) => number[];
  stateSize?: number;
  featureOrder?: string[];
  normalization?: Record<string, any>;
}

export interface RLConfigContentProps {
  draft: RLConfig<any>;
  onChangeDraft: (next: RLConfig<any>) => void;
  config: RLConfig<any>;
  activeTab?: string;
}

export interface GameConfigContentProps<T = Record<string, any>> {
  gameConfig: T;
  onChange: (next: T) => void;
}

export interface RLInspectModalProps {
  isOpen: boolean;
  onClose: () => void;
  inspectData: RLInspectData;
  gameId?: string;
  actions?: string[];
  stateHeader?: string;
  className?: string;
}

export interface RLModelSavePayload {
  modelName?: string;
  gameId: string;
  policy: any;
  actions: string[];
  features?: string[];
  normalization?: Record<string, any>;
  tries: number;
}

export interface RLMacroStepResult<S = any> {
  nextState: S;
  reward: number;
  done: boolean;
  substeps: number;
  stopReason?: string;
  snappedNode?: { x: number; y: number } | null;
  pelletsEaten?: number;
  powerEaten?: number;
  ghostsEaten?: number;
  won?: boolean;
  died?: boolean;
}

export interface RLBackgroundRunner<S = any, A extends string = string> {
  step: (dtMs: number) => void;
  stepAction?: (
    action: A,
    episodeCtx: Record<string, any>,
    cfg: RLConfig<A>,
    shouldBreakMidCorridor?: (win: any, episodeCtx: Record<string, any>) => boolean
  ) => RLMacroStepResult<S>;
  reset: () => void;
  destroy: () => void;
  getContext: () => any;
  applyGameConfig?: (gameConfig: Record<string, any>) => void;
  dispatchAction: (action: A) => void;
  isDead: () => boolean;
  isGameOver: () => boolean;
  isLevelComplete?: () => boolean;
  isPlaying: () => boolean;
  getScore: () => number;
  extractState: () => S;
  getValidActions?: (state: S, allowedActions: A[]) => A[];
  calcStepReward?: (
    prevState: S,
    action: A,
    nextState: S,
    episodeCtx: Record<string, any>,
    cfg: RLConfig<A>
  ) => number;
  calcTerminalReward?: (episodeCtx: Record<string, any>, cfg: RLConfig<A>) => number;
  calcTerminalPenalty?: (cfg: RLConfig<A>) => number;
}

export interface GameRLEnvironment<S = any, A extends string = string> {
  defaultConfig: RLConfig<A>;
  defaultGameConfig?: Record<string, any>;
  applyGameConfig?: (gameConfig: Record<string, any>, instance?: any) => void;
  stateHeader: string;
  tickMs?: number;
  nStep?: number;
  restartDelayMs?: number;
  maxEpisodeSteps?: number;
  epsilon?: number;
  minEpsilon?: number;
  epsilonDecay?: number;
  epsilonEnabled?: boolean;
  dropDeadFrame?: boolean;
  shouldStep?: (
    prevState: S | null,
    prevAction: A | null,
    currState: S,
    episodeCtx: Record<string, any>
  ) => boolean;
  stateSize?: number;
  featureOrder?: string[];
  normalization?: Record<string, any>;
  useEnvFeaturesForRecorder?: boolean;
  createBackgroundRunner?: (initialGameConfig?: Record<string, any>) => RLBackgroundRunner<S, A>;
  extractState: () => S;
  serializeState: (state: S) => string;
  toFeatureVector?: (state: S) => number[];
  getValidActions: (state: S, allowedActions: A[]) => A[];
  dispatchAction: (action: A) => void;
  step?: (
    action: A,
    episodeCtx?: Record<string, any>,
    cfg?: RLConfig<A>,
    shouldBreakMidCorridor?: (win: any, episodeCtx: Record<string, any>) => boolean
  ) => RLMacroStepResult<S>;
  calcStepReward: (
    prevState: S,
    action: A,
    nextState: S,
    episodeCtx: Record<string, any>,
    cfg: RLConfig<A>
  ) => number;
  calcTerminalPenalty: (cfg: RLConfig<A>) => number;
  calcTerminalReward?: (episodeCtx: Record<string, any>, cfg: RLConfig<A>) => number;
  getScore?: () => number;
  scoreLabel?: string;
  isPlaying: (gameStatus: GameStatus) => boolean;
  isDead: () => boolean;
  isGameOver: () => boolean;
  isLevelComplete?: () => boolean;
  onEpisodeStart?: (episodeCtx: Record<string, any>) => void;
  onSessionEnd?: () => void;
}
