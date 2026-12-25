import { DECISION_TREE_MODEL } from "./models/decision-tree";
import { Q_LEARNING_MODEL } from "./models/q-learning";

export const MODELS = {
  "q-learning": Q_LEARNING_MODEL,
  "decision-tree": DECISION_TREE_MODEL,
} as const;
