import { GameSample, TrainResult } from "@/types/train";
import { TreeNode } from "@/types/tree";
import { prepareTrainingData } from "../../decision-tree/trainer/dataPrep";
import { buildCartTree, CartOptions } from "../../decision-tree/trainer/cart";
import { predictForest } from "../model";

export interface RandomForestTrainResult extends TrainResult {
  trees: TreeNode[];
  tree: TreeNode;
  model_type: "random_forest";
  n_estimators: number;
}

export interface RandomForestOptions extends CartOptions {
  n_estimators?: number;
}

function bootstrap<T>(arr: T[]): T[] {
  const res: T[] = [];
  for (let i = 0; i < arr.length; i++) {
    res.push(arr[Math.floor(Math.random() * arr.length)]);
  }
  return res;
}

export function trainRandomForest(
  samples: GameSample[],
  features: string[],
  options?: RandomForestOptions
): RandomForestTrainResult {
  const prep = prepareTrainingData(samples, features);
  const nEst = options?.n_estimators ?? 5;
  const maxFeats = options?.maxFeatures ?? Math.max(1, Math.round(Math.sqrt(prep.features.length)));
  const trees: TreeNode[] = [];

  for (let i = 0; i < nEst; i++) {
    const sampled = bootstrap(prep.rows);
    const tree = buildCartTree(sampled, prep.features, prep.actions, {
      ...options,
      maxFeatures: maxFeats,
    });
    trees.push(tree);
  }

  let correct = 0;
  for (const row of prep.rows) {
    const res = predictForest(trees as any, row.features);
    let predAction = prep.actions[0];
    if (res.prediction && res.prediction.length > 0) {
      let maxP = -1;
      for (let i = 0; i < prep.actions.length; i++) {
        if ((res.prediction[i] ?? 0) > maxP) {
          maxP = res.prediction[i]!;
          predAction = prep.actions[i];
        }
      }
    }
    if (predAction === row.action) correct++;
  }

  const accuracy = Number(((correct / (prep.rows.length || 1)) * 100).toFixed(2));
  const ts = new Date().toISOString().replace(/[-:T.]/g, "").slice(0, 14);
  const model_name = `model_${ts}_random_forest`;

  return {
    model_name,
    model_type: "random_forest",
    accuracy,
    samples: prep.rows.length,
    features: prep.features,
    actions: prep.actions,
    trees,
    tree: trees[0],
    n_estimators: trees.length,
  };
}

export default trainRandomForest;
