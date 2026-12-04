export interface GameSample {
  action?: string;
  [key: string]: any;
}

export interface FeatureOption {
  id: string;
  label: string;
  desc: string;
  category: string;
}

export interface TrainResult {
  id?: string;
  accuracy: number;
  samples: number;
  features: string[];
  actions: string[];
  model_name: string;
  display_name?: string;
}
