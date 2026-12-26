export const Q_LEARNING_MODEL = {
  id: "q-learning",
  name: "Q-Learning",
  type: "reinforcement",
  stateType: "discrete",
  aliases: ["q_learning", "qlearning", "q-table", "q_table"],
  wasm: {
    path: "q-learning/q-learning.js",
    factory: "createQLearningAgent",
  },
  params: {
    alpha: { default: 0.15, type: "number", label: "Learning Rate (α)", subtitle: "Step size for Q updates", range: [0.001, 1], step: "any" },
    gamma: { default: 0.95, type: "number", label: "Discount Factor (γ)", subtitle: "Future reward discount", range: [0, 0.9999], step: "any" },
    epsilon: { default: 1.0, type: "number", label: "Epsilon (ε)", subtitle: "Exploration probability", range: [0, 1], step: "any" },
    minEpsilon: { default: 0.05, type: "number", label: "Min Epsilon", subtitle: "Minimum exploration floor", range: [0, 1], step: "any" },
    epsilonDecay: { default: 0.995, type: "number", label: "Epsilon Decay", subtitle: "Decay multiplier per episode", range: [0, 1], step: "any" },
    epsilonEnabled: { default: true, type: "toggle", label: "Epsilon Exploration (ε)", subtitle: "Disable to run greedy policy (ε = 0)" },
    nStep: { default: 8, type: "number", label: "N-Step Horizon", subtitle: "Steps for multi-step return", range: [1, 64], step: 1, integer: true },
    dropDeadFrame: { default: true, type: "toggle", label: "Drop Dead Frame", subtitle: "Ignore terminal frame transition on crash" },
  },
  visualizer: {
    "q-table": {
      tabName: "Q Table",
      data: {
        type: "table",
        source: "getInspectData",
        rowsPath: "entries",
        keyColumn: { field: "stateKey", label: "State" },
        valueColumns: { field: "values", highlightField: "bestAction" },
        summary: {
          states: "summary.totalStates",
          "avg Q": "summary.averageMaxQ",
          ε: "summary.epsilon",
        },
      },
    },
  },
  save: {
    modelType: "q_learning",
    endpoint: "/api/models/save-rl",
  },
} as const;
