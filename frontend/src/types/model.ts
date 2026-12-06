export interface ModelSummary {
  name: string;
  filename: string;
  game_id: string;
  model_type: string;
  features_count: number;
  actions: string[];
  size_bytes: number;
  modified: number;
}

export interface ModelInfo {
  model_name: string;
  model_type: string;
  game_id: string;
  n_estimators: number;
  features: string[];
  actions: string[];
}

export interface ModelSingleTreeResponse {
  model_name: string;
  model_type: string;
  tree_index: number;
  n_estimators: number;
  tree: any;
}

export interface GameplaySummary {
  name: string;
  filename: string;
  size_bytes: number;
  modified: number;
}

export interface ModelPredictInput {
  engine?: any;
  featureVector?: Float32Array;
  rawFeatures?: Record<string, any>;
  validActions?: string[];
}

export type ModelPredictor = (input: ModelPredictInput) => Promise<string> | string;

export interface CreatePredictorOptions {
  meta: any;
  modelBytes?: ArrayBuffer;
  extractRLState?: (engine: any) => any;
  serializeRLState?: (state: any) => string;
  toFeatureVector?: (state: any) => number[];
}
