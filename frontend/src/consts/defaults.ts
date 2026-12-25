export const DEFAULT_REINFORCEMENT_MODEL = "q-learning";
export const DEFAULT_IMITATION_MODEL = "decision-tree";

export const DEFAULTS = {
  reinforcementModel: DEFAULT_REINFORCEMENT_MODEL,
  imitationModel: DEFAULT_IMITATION_MODEL,
} as const;
