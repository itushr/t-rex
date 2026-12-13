import type { CreatePredictorOptions, ModelPredictor } from "@/types/model";
import type { RLModelSavePayload } from "@/types/rl";
import { savePrivateRLModel } from "@/services/privateApi";

export { QLearningModelVisualizer } from "./visualizers/model";
export { QLearningPlaybackVisualizer } from "./visualizers/playback";
export { getQVisualizerTabs } from "./visualizers/qVisualizerTabs";
export { QTableContent } from "./visualizers/QTableContent";
export { getQConfigTabs } from "./config/qConfigTabs";
export { QLearningAgent, summarizeQTable, createQLearningAgent } from "./model";
export { NStepBuffer } from "./model/nStepBuffer";
export type { Transition } from "./model/nStepBuffer";
export type { QAgentOptions, QTableEntry, QPolicySummary } from "./model";
export { qLearningAdapter } from "./adapter";
export type { QLearningAdapter } from "./adapter";

export function createQLearningPredictor(opts: CreatePredictorOptions): ModelPredictor {
  const qTable: Record<string, Record<string, number>> =
    opts.meta?.q_table || opts.meta?.policy || {};
  const extractRLState = opts.extractRLState;
  const serializeRLState = opts.serializeRLState;

  return ({ engine }) => {
    if (!extractRLState || !serializeRLState) return "none";
    const state = extractRLState(engine);
    const key = serializeRLState(state);
    const qvals = qTable[key];
    if (!qvals) return "none";
    let bestAction = "none";
    let maxQ = -Infinity;
    for (const [act, val] of Object.entries(qvals)) {
      if (val > maxQ) {
        maxQ = val;
        bestAction = act;
      }
    }
    return bestAction;
  };
}

export async function saveQLearningModel(payload: RLModelSavePayload): Promise<any> {
  return savePrivateRLModel(
    {
      model_name: payload.modelName,
      model_type: "q_learning",
      game_id: payload.gameId,
      policy: payload.policy,
      q_table: payload.policy,
      actions: payload.actions,
      features: payload.features || [],
      tries: payload.tries,
    },
    "/api/private/models/save-rl"
  );
}
