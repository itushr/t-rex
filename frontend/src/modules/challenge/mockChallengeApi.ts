import type { ChallengeData } from "./types";

const IMMITATION_CHALLENGE: ChallengeData = {
  _id: "chg_immitation_trex_001",
  frontendId: 1,
  slug: "immitation-t-rex",
  title: "Immitation T-Rex",
  difficulty: "easy",
  type: "immitation",
  acceptance_ratio: 68.4,
  like_count: 142,
  dislike_count: 9,
  models: ["random_forest_classifier", "decision_tree_classifier"],
  problem: `Make T-Rex learn to play the T-Rex runner game by watching user gameplay recordings. Your model will be trained on the provided datasets and evaluated against prerecorded & live obstacle sequences.

### Objective
Configure input **features**, choose valid **actions**, and tune your supervised classifier **parameters** so the dino consistently clears obstacles without crashing.

### Details
- **Type:** Immitation (Supervised Learning)
- **Allowed Models:** Random Forest Classifier, Decision Tree Classifier
- **Evaluation:** Average survival score across 5 hidden seeds

### Constraints
- **Training time limit:** \`1 min\`
- **Autoplay time limit:** \`1 min\`
- **Feature scope:** Only allowed observations listed in \`Variables\` may be referenced directly.

> **Tip:** Derived features like \`time_to_impact\` often help tree-based models generalize across increasing speeds.`,
  variables: {
    speed: { desc: "Current horizontal running speed", type: "number" },
    dino_x: { desc: "Dino horizontal anchor position", type: "number" },
    dino_y: { desc: "Dino vertical elevation above ground", type: "number" },
    jumping: { desc: "1 if dino is currently airborne, else 0", type: "boolean" },
    ducking: { desc: "1 if dino is currently ducking, else 0", type: "boolean" },
    obstacle1_x: { desc: "X coordinate of the nearest obstacle (-1 if none)", type: "number" },
    obstacle1_y: { desc: "Y coordinate of the nearest obstacle", type: "number" },
    obstacle1_width: { desc: "Width of the nearest obstacle", type: "number" },
    obstacle1_height: { desc: "Height of the nearest obstacle", type: "number" },
    obstacle1_type: { desc: "Category string of nearest obstacle", type: "string" },
    obstacle2_x: { desc: "X coordinate of the second obstacle (-1 if none)", type: "number" },
  },
  solution_template: [
    {
      type: "features",
      status: "open",
      options: [
        {
          key: "obstacle1_y",
          title: "obstacle1_y",
          desc: "Height elevation of nearest obstacle",
          show: true,
          lock: true,
          allowed_values: [],
          default: "obstacle1_y",
        },
        {
          key: "speed",
          title: "speed",
          desc: "Current horizontal running speed",
          show: true,
          lock: false,
          allowed_values: [],
          default: "speed",
        },
        {
          key: "obstacle1_dist",
          title: "obstacle1_dist",
          desc: "Horizontal distance from dino to the nearest obstacle",
          show: true,
          lock: false,
          allowed_values: [],
          default: "obstacle1_x < 0 ? -1 : max(0, obstacle1_x - dino_x)",
        },
        {
          key: "time_to_impact",
          title: "time_to_impact",
          desc: "Estimated frames until collision with nearest obstacle",
          show: true,
          lock: false,
          allowed_values: [],
          default: "obstacle1_x < 0 || speed <= 0 ? -1 : obstacle1_dist / speed",
        },
      ],
    },
    {
      type: "actions",
      status: "open",
      options: [
        {
          key: "stand",
          title: "Stand",
          desc: "Keep running upright (always required)",
          show: true,
          lock: true,
          allowed_values: [true],
          default: true,
        },
        {
          key: "jump",
          title: "Jump",
          desc: "Leap over low ground obstacles",
          show: true,
          lock: false,
          allowed_values: [true, false],
          default: true,
        },
        {
          key: "duck",
          title: "Duck",
          desc: "Crouch under high-flying pterodactyls or drop faster",
          show: true,
          lock: false,
          allowed_values: [true, false],
          default: true,
        },
      ],
    },
    {
      type: "game_config",
      status: "test_only",
      options: [
        {
          key: "speed",
          title: "Game Speed",
          desc: "Simulation speed multiplier used during local test runs",
          show: true,
          lock: false,
          allowed_values: [],
          default: 1.0,
          range: [0.5, 5],
          step: 0.5,
        },
        {
          key: "cactus",
          title: "Cactus",
          desc: "Spawn ground cactus obstacles",
          show: true,
          lock: true,
          allowed_values: [true],
          default: true,
        },
        {
          key: "bird",
          title: "Bird",
          desc: "Spawn flying pterodactyl obstacles",
          show: true,
          lock: false,
          allowed_values: [true, false],
          default: true,
        },
        {
          key: "night_mode",
          title: "Night Mode",
          desc: "Cycle day/night visual palette during preview",
          show: true,
          lock: false,
          allowed_values: [true, false],
          default: false,
        },
      ],
    },
    {
      type: "parameters",
      status: "open",
      options: [
        {
          key: "model",
          title: "Model",
          desc: "Choose an allowed supervised classifier for this challenge",
          show: true,
          lock: false,
          allowed_values: ["random_forest_classifier", "decision_tree_classifier"],
          default: null,
        },
        {
          key: "maxDepth",
          title: "Max Depth",
          desc: "Maximum depth of tree splits (0 = unlimited)",
          show: true,
          lock: false,
          allowed_values: [],
          default: 10,
          range: [1, 24],
          step: 1,
          integer: true,
        },
        {
          key: "criterion",
          title: "Split Criterion",
          desc: "Impurity measure used to evaluate tree splits",
          show: true,
          lock: false,
          allowed_values: ["gini", "entropy"],
          default: "gini",
        },
        {
          key: "classWeight",
          title: "Class Weight",
          desc: "Locked to balanced to counter sparse jump frames",
          show: true,
          lock: true,
          allowed_values: ["balanced", "none"],
          default: "balanced",
        },
      ],
    },
  ],
};

const REINFORCEMENT_CHALLENGE: ChallengeData = {
  _id: "chg_reinforcement_trex_002",
  frontendId: 2,
  slug: "reinforcement-t-rex",
  title: "Reinforcement T-Rex",
  difficulty: "medium",
  type: "reinforcement",
  acceptance_ratio: 44.2,
  like_count: 98,
  dislike_count: 14,
  models: ["q_learning", "dqn"],
  problem: `Train an autonomous T-Rex agent from scratch using Reinforcement Learning without any human gameplay demonstrations.

### Objective
Design compact **states**, craft an effective **reward** shaping policy, and configure your RL agent **parameters** so it reaches a score of **500+** within the training budget.

### Details
- **Type:** Reinforcement Learning
- **Allowed Models:** Q-Learning, DQN
- **Evaluation:** Mean score over 5 deterministic test episodes

### Constraints
- **Training time limit:** \`1 min\`
- **Autoplay time limit:** \`1 min\`
- **State variables:** Only variables defined in \`Variables\` are permitted in expressions.`,
  variables: {
    speed: { desc: "Current horizontal running speed", type: "number" },
    dino_x: { desc: "Dino horizontal anchor position", type: "number" },
    dino_y: { desc: "Dino vertical elevation above ground", type: "number" },
    jumping: { desc: "1 if airborne, else 0", type: "boolean" },
    ducking: { desc: "1 if ducking, else 0", type: "boolean" },
    crashed: { desc: "1 if dino collided with an obstacle", type: "boolean" },
    obstacle1_x: { desc: "X coordinate of nearest obstacle (-1 if none)", type: "number" },
    obstacle1_y: { desc: "Y coordinate of nearest obstacle", type: "number" },
    obstacle1_width: { desc: "Width of nearest obstacle", type: "number" },
    obstacle1_type: { desc: "Type string of nearest obstacle", type: "string" },
    obstacle1_type_id: { desc: "Numeric category ID of nearest obstacle", type: "number" },
  },
  solution_template: [
    {
      type: "states",
      status: "open",
      options: [
        {
          key: "tti_bucket",
          title: "tti_bucket",
          desc: "Discretized time-to-impact bucket for nearest obstacle",
          show: true,
          lock: false,
          allowed_values: [],
          default: {
            discrete: [
              { when: "obstacle1_x < 0", value: "none" },
              {
                when: "speed > 0 && (max(0, obstacle1_x - dino_x) / speed) < 0.2",
                value: "near",
              },
              {
                when: "speed > 0 && (max(0, obstacle1_x - dino_x) / speed) < 0.4",
                value: "mid",
              },
            ],
            default: "far",
          },
        },
        {
          key: "jumping",
          title: "jumping",
          desc: "Whether the dino is currently mid-air",
          show: true,
          lock: false,
          allowed_values: [],
          default: "jumping",
        },
      ],
    },
    {
      type: "rewards",
      status: "open",
      options: [
        {
          key: "game_over",
          title: "Game Over",
          desc: "Terminal penalty on crashing into an obstacle",
          show: true,
          lock: true,
          allowed_values: [],
          default: { event: "game_over", points: -10, enabled: true },
        },
        {
          key: "obstacle_cleared",
          title: "Obstacle Cleared",
          desc: "Positive reward each time an obstacle is passed",
          show: true,
          lock: false,
          allowed_values: [],
          default: { event: "obstacle_cleared", points: 1, enabled: true },
        },
        {
          key: "jump_cost",
          title: "Jump Cost",
          desc: "Small penalty to discourage unnecessary jumping",
          show: true,
          lock: false,
          allowed_values: [],
          default: { event: "jump", points: -0.02, enabled: true },
        },
      ],
    },
    {
      type: "actions",
      status: "open",
      options: [
        {
          key: "stand",
          title: "Stand",
          desc: "Default forward running action",
          show: true,
          lock: true,
          allowed_values: [true],
          default: true,
        },
        {
          key: "jump",
          title: "Jump",
          desc: "Jump over ground obstacles",
          show: true,
          lock: false,
          allowed_values: [true, false],
          default: true,
        },
        {
          key: "duck",
          title: "Duck",
          desc: "Crouch under high obstacles",
          show: true,
          lock: false,
          allowed_values: [true, false],
          default: true,
        },
      ],
    },
    {
      type: "game_config",
      status: "read_only",
      options: [
        {
          key: "speed",
          title: "Game Speed",
          desc: "Fixed simulation speed for fair RL benchmarking",
          show: true,
          lock: true,
          allowed_values: [],
          default: 1.0,
        },
        {
          key: "cactus",
          title: "Cactus",
          desc: "Ground cactus obstacles enabled",
          show: true,
          lock: true,
          allowed_values: [true],
          default: true,
        },
        {
          key: "bird",
          title: "Bird",
          desc: "Flying obstacles enabled",
          show: true,
          lock: true,
          allowed_values: [true],
          default: true,
        },
      ],
    },
    {
      type: "parameters",
      status: "open",
      options: [
        {
          key: "model",
          title: "Model",
          desc: "Choose an allowed reinforcement learning algorithm",
          show: true,
          lock: false,
          allowed_values: ["q_learning", "dqn"],
          default: "q_learning",
        },
        {
          key: "gamma",
          title: "Discount Factor (γ)",
          desc: "Weight of future rewards",
          show: true,
          lock: false,
          allowed_values: [],
          default: 0.95,
          range: [0, 0.9999],
          step: 0.01,
        },
        {
          key: "epsilon",
          title: "Initial Epsilon (ε)",
          desc: "Starting exploration probability",
          show: true,
          lock: false,
          allowed_values: [],
          default: 1.0,
          range: [0, 1],
          step: 0.05,
        },
      ],
    },
  ],
};

// Minimal fixture demonstrating graceful handling of missing optional fields
const SPARSE_CHALLENGE: ChallengeData = {
  _id: "chg_sparse_003",
  frontendId: 3,
  slug: "minimal-dino-challenge",
  title: "Minimal Dino Challenge",
  difficulty: "hard",
  type: "immitation",
  // Intentionally missing acceptance_ratio, like_count, dislike_count
  models: ["decision_tree_classifier"],
  problem: `Solve the challenge using only a Decision Tree Classifier and a restricted observation set.`,
  variables: {
    speed: "Current running speed",
    obstacle1_x: "Nearest obstacle X position",
    dino_x: "Dino X position",
  },
  solution_template: [
    {
      type: "features",
      status: "open",
      options: [
        {
          key: "speed",
          title: "speed",
          show: true,
          lock: false,
          default: "speed",
        },
      ],
    },
    {
      type: "actions",
      status: "read_only",
      options: [
        { key: "stand", title: "Stand", show: true, lock: true, default: true },
        { key: "jump", title: "Jump", show: true, lock: true, default: true },
      ],
    },
    {
      type: "game_config",
      status: "hidden",
      options: [],
    },
    {
      type: "parameters",
      status: "open",
      options: [
        {
          key: "model",
          title: "Model",
          show: true,
          lock: true,
          allowed_values: ["decision_tree_classifier"],
          default: "decision_tree_classifier",
        },
      ],
    },
  ],
};

export const MOCK_FETCH_DELAY_MS = 3000;

export function fetchChallengeById(
  id: string,
  signal?: AbortSignal
): Promise<ChallengeData> {
  return new Promise((resolve, reject) => {
    const normalized = (id || "1").trim().toLowerCase();

    const timer = window.setTimeout(() => {
      if (signal?.aborted) {
        reject(new DOMException("Aborted", "AbortError"));
        return;
      }

      if (
        normalized === "2" ||
        normalized.includes("rl") ||
        normalized.includes("reinforce")
      ) {
        resolve(structuredClone(REINFORCEMENT_CHALLENGE));
        return;
      }

      if (normalized === "3" || normalized.includes("sparse") || normalized.includes("minimal")) {
        resolve(structuredClone(SPARSE_CHALLENGE));
        return;
      }

      // Default to imitation challenge (id === "1" or anything else)
      resolve({
        ...structuredClone(IMMITATION_CHALLENGE),
        slug: normalized || IMMITATION_CHALLENGE.slug,
      });
    }, MOCK_FETCH_DELAY_MS);

    signal?.addEventListener(
      "abort",
      () => {
        window.clearTimeout(timer);
        reject(new DOMException("Aborted", "AbortError"));
      },
      { once: true }
    );
  });
}
