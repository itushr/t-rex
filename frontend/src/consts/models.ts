import { DECISION_TREE_MODEL } from "./models/decision-tree";
import { DQN_MODEL } from "./models/dqn";
import { Q_LEARNING_MODEL } from "./models/q-learning";
import { RANDOM_FOREST_MODEL } from "./models/random-forest";

export const MODELS = {
  "q-learning": Q_LEARNING_MODEL,
  dqn: DQN_MODEL,
  "decision-tree": DECISION_TREE_MODEL,
  "random-forest": RANDOM_FOREST_MODEL,
} as const;
