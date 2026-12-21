export const Q_LEARNING_MODEL = {
  id: "q-learning",
  name: "Q-Learning",
  type: "reinforcement",
  aliases: ["q_learning", "qlearning", "q-table", "q_table"],
  wasm: {
    path: "q-learning/q-learning.js",
    factory: "createQLearningAgent",
  },
  params: {
    alpha: 0.15,
    gamma: 0.95,
    epsilon: 1.0,
    minEpsilon: 0.05,
    epsilonDecay: 0.995,
    epsilonEnabled: true,
    nStep: 8,
    dropDeadFrame: true,
  },
  save: {
    modelType: "q_learning",
    endpoint: "/api/private/models/save-rl",
  },
} as const;
