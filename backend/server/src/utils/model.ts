const IMPLEMENTED_TRAIN_MODELS = new Set(["decision_tree"]);

const MODEL_TYPE_ALIASES: Record<string, string> = {
  decisiontree: "decision_tree",
  "decision-tree": "decision_tree",
  decision_tree: "decision_tree",
  dt: "decision_tree",
  randomforest: "random_forest",
  "random-forest": "random_forest",
  random_forest: "random_forest",
  rf: "random_forest",
  qlearning: "q_learning",
  "q-learning": "q_learning",
  q_learning: "q_learning",
  qtable: "q_learning",
  q_table: "q_learning",
  dqn: "dqn",
  deep_q_network: "dqn",
  q_network: "dqn",
  qnetwork: "dqn",
};

export class UnsupportedModelError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsupportedModelError";
  }
}

export function normalizeTrainModelType(rawModelType?: string | null): string {
  const raw = (rawModelType ?? "").trim().toLowerCase().replace(/[-\s]/g, "_");
  const normalized = MODEL_TYPE_ALIASES[raw] ?? MODEL_TYPE_ALIASES[raw.replace(/_/g, "")] ?? raw;

  if (!IMPLEMENTED_TRAIN_MODELS.has(normalized)) {
    const supported = Array.from(IMPLEMENTED_TRAIN_MODELS).sort().join(", ");
    throw new UnsupportedModelError(
      `Training for model '${rawModelType ?? ""}' is not implemented. Supported: ${supported}`
    );
  }

  return normalized;
}
