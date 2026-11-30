import { GameSample, TrainResult } from "@/types/train";
import { trainDecisionTree } from "./decision-tree";
import { trainRandomForest } from "./random-forest";

export type InBrowserTrainResult = TrainResult & {
  tree?: any;
  trees?: any[];
  model_type: string;
  n_estimators?: number;
};

export function trainBrowserModel(
  modelType: string,
  samples: GameSample[],
  features: string[],
  options?: any
): InBrowserTrainResult {
  const norm = modelType.toLowerCase().replace(/-/g, "_");
  if (norm === "random_forest" || norm === "randomforest") {
    return trainRandomForest(samples, features, options);
  }
  return trainDecisionTree(samples, features, options);
}

export default trainBrowserModel;
