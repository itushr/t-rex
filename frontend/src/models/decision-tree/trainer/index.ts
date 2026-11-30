import { GameSample, TrainResult } from "@/types/train";
import { TreeNode } from "@/types/tree";
import { prepareTrainingData } from "./dataPrep";
import { buildCartTree, CartOptions } from "./cart";
import { predictTree } from "../model";

export interface DecisionTreeTrainResult extends TrainResult {
  tree: TreeNode;
  model_type: "decision_tree";
}

export function trainDecisionTree(
  samples: GameSample[],
  features: string[],
  options?: CartOptions
): DecisionTreeTrainResult {
  const prep = prepareTrainingData(samples, features);
  const tree = buildCartTree(prep.rows, prep.features, prep.actions, options);

  let correct = 0;
  for (const row of prep.rows) {
    const probs = predictTree(tree as any, row.features);
    let predAction = prep.actions[0];
    if (probs && probs.length > 0) {
      let maxP = -1;
      for (let i = 0; i < prep.actions.length; i++) {
        if ((probs[i] ?? 0) > maxP) { maxP = probs[i]; predAction = prep.actions[i]; }
      }
    }
    if (predAction === row.action) correct++;
  }

  const accuracy = Number(((correct / (prep.rows.length || 1)) * 100).toFixed(2));
  const ts = new Date().toISOString().replace(/[-:T.]/g, "").slice(0, 14);
  const model_name = `model_${ts}_decision_tree`;

  return {
    model_name,
    model_type: "decision_tree",
    accuracy,
    samples: prep.rows.length,
    features: prep.features,
    actions: prep.actions,
    tree,
  };
}

export default trainDecisionTree;
