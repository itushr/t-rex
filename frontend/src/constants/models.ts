import { ComponentType, lazy, LazyExoticComponent } from "react";
import type { CreatePredictorOptions, ModelPredictor } from "../types/model";
import type {
  RLAgentInitOptions,
  RLAgentInstance,
  RLConfigContentProps,
  RLInspectModalProps,
  RLModelSavePayload,
} from "../types/rl";
import { createDecisionTreePredictor } from "../models/decision-tree";
import { createRandomForestPredictor } from "../models/random-forest";
import {
  createQLearningAgent,
  createQLearningPredictor,
  saveQLearningModel,
} from "../models/q-learning";
import {
  createDQNAgent,
  createDQNPredictor,
  saveDQNModel,
} from "../models/dqn";

export type ModelLearningType = "supervised" | "unsupervised" | "reinforcement";
export type VisualizerType = "page" | "modal";

export interface ModelDefinition {
  id: string;
  aliases?: string[];
  name: string;
  type: ModelLearningType;
  category: "tree" | "ensemble" | "neural" | "reinforcement";
  description: string;
  supportsVisualization: boolean;
  visualizerType: VisualizerType;
  requiresModelBinary?: boolean;
  inputSource?: "state" | "recorder";
  defaultParams: Record<string, number | string | boolean>;
  modelVisualizer?: LazyExoticComponent<ComponentType<any>> | ComponentType<any>;
  playbackVisualizer?: LazyExoticComponent<ComponentType<any>> | ComponentType<any>;
  createPredictor?: (opts: CreatePredictorOptions) => Promise<ModelPredictor> | ModelPredictor;
  createRLAgent?: (opts: RLAgentInitOptions<any, any>) => RLAgentInstance<any, any>;
  configComponent?: LazyExoticComponent<ComponentType<RLConfigContentProps>> | ComponentType<RLConfigContentProps>;
  configTabs?: { id: string; label: string }[];
  inspectModalComponent?: LazyExoticComponent<ComponentType<RLInspectModalProps>> | ComponentType<RLInspectModalProps>;
  saveModel?: (payload: RLModelSavePayload) => Promise<any>;
}

export const GLOBAL_MODELS: ModelDefinition[] = [
  {
    id: "decision_tree",
    aliases: ["decisiontree", "dt"],
    name: "Decision Tree",
    type: "supervised",
    category: "tree",
    description: "Interpretable single tree decision model with SVG path extraction",
    supportsVisualization: true,
    visualizerType: "page",
    requiresModelBinary: true,
    defaultParams: { max_depth: 5, criterion: "gini" },
    modelVisualizer: lazy(() => import("../models/decision-tree/visualizers/model")),
    playbackVisualizer: lazy(() => import("../models/decision-tree/visualizers/playback")),
    createPredictor: createDecisionTreePredictor,
  },
  {
    id: "random_forest",
    aliases: ["randomforest", "rf"],
    name: "Random Forest",
    type: "supervised",
    category: "ensemble",
    description: "Ensemble of decision trees voting on predictions",
    supportsVisualization: true,
    visualizerType: "page",
    requiresModelBinary: true,
    defaultParams: { n_estimators: 10, max_depth: 5 },
    modelVisualizer: lazy(() => import("../models/random-forest/visualizers/model")),
    playbackVisualizer: lazy(() => import("../models/random-forest/visualizers/playback")),
    createPredictor: createRandomForestPredictor,
  },
  {
    id: "q_learning",
    aliases: ["q_table", "qtable", "qlearning"],
    name: "Q-Learning",
    type: "reinforcement",
    category: "reinforcement",
    description: "Tabular reinforcement learning policy",
    supportsVisualization: true,
    visualizerType: "modal",
    requiresModelBinary: false,
    defaultParams: { alpha: 0.1, gamma: 0.95, epsilon: 0.1 },
    modelVisualizer: lazy(() => import("../models/q-learning/visualizers/model")),
    playbackVisualizer: lazy(() => import("../models/q-learning/visualizers/playback")),
    configComponent: lazy(() => import("../models/q-learning/config/QConfigContent")),
    inspectModalComponent: lazy(() => import("../models/q-learning/visualizers/QTableModal")),
    createRLAgent: createQLearningAgent,
    createPredictor: createQLearningPredictor,
    saveModel: saveQLearningModel,
  },
  {
    id: "dqn",
    aliases: ["deep_q_network", "deepqnetwork", "q_network", "qnetwork"],
    name: "Deep Q-Network",
    type: "reinforcement",
    category: "neural",
    description: "Double-DQN neural policy powered by TensorFlow.js & experience replay",
    supportsVisualization: true,
    visualizerType: "modal",
    requiresModelBinary: false,
    inputSource: "recorder",
    defaultParams: { lr: 0.002, gamma: 0.95, batchSize: 32, hiddenUnits: 64, epsilonDecay: 0.93 },
    modelVisualizer: lazy(() => import("../models/dqn/visualizers/model")),
    playbackVisualizer: lazy(() => import("../models/dqn/visualizers/playback")),
    configComponent: lazy(() => import("../models/dqn/config/DQNConfigContent")),
    configTabs: [
      { id: "parameters", label: "Parameters" },
      { id: "rewards", label: "Rewards" },
      { id: "actions", label: "Actions" },
      { id: "inputs", label: "Recorder Inputs" },
    ],
    inspectModalComponent: lazy(() => import("../models/dqn/visualizers/DQNInspectModal")),
    createRLAgent: createDQNAgent,
    createPredictor: createDQNPredictor,
    saveModel: saveDQNModel,
  },
];

export const DEFAULT_SUPERVISED_MODEL_ID =
  GLOBAL_MODELS.find((m) => m.type === "supervised")?.id || GLOBAL_MODELS[0]?.id || "";

export const DEFAULT_RL_MODEL_ID =
  GLOBAL_MODELS.find((m) => m.type === "reinforcement")?.id || "";

export const DEFAULT_MODEL_ID = GLOBAL_MODELS[0]?.id || "";

export function getSupervisedModelIds(): string[] {
  return GLOBAL_MODELS.filter((m) => m.type === "supervised" || m.type === "unsupervised").map((m) => m.id);
}

export function getReinforcementModelIds(): string[] {
  return GLOBAL_MODELS.filter((m) => m.type === "reinforcement").map((m) => m.id);
}

export function normalizeModelId(id?: string): string {
  if (!id) return DEFAULT_MODEL_ID;
  const lower = id.toLowerCase().replace(/[-\s]/g, "_");
  const compact = lower.replace(/_/g, "");
  const match = GLOBAL_MODELS.find(
    (m) =>
      m.id.toLowerCase() === lower ||
      m.id.toLowerCase().replace(/_/g, "") === compact ||
      m.aliases?.some((a) => a.toLowerCase().replace(/[-\s]/g, "_") === lower || a.toLowerCase().replace(/[-_\s]/g, "") === compact)
  );
  return match ? match.id : lower;
}

export function getModelDefinition(id?: string): ModelDefinition | undefined {
  const norm = normalizeModelId(id);
  return GLOBAL_MODELS.find((m) => m.id === norm) || GLOBAL_MODELS[0];
}

export function getModelVisualizerType(id?: string): VisualizerType {
  return getModelDefinition(id)?.visualizerType || "page";
}

export function isModalVisualizer(id?: string): boolean {
  return getModelVisualizerType(id) === "modal";
}

export function getModelVisualizer(id?: string): LazyExoticComponent<ComponentType<any>> | ComponentType<any> | undefined {
  return getModelDefinition(id)?.modelVisualizer;
}

export function getPlaybackVisualizer(id?: string): LazyExoticComponent<ComponentType<any>> | ComponentType<any> | undefined {
  return getModelDefinition(id)?.playbackVisualizer;
}
