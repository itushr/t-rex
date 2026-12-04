import type { CreatePredictorOptions, ModelPredictor } from "@/types/model";
import type { RLModelSavePayload } from "@/types/rl";
import { savePrivateRLModel } from "@/services/privateApi";

export { DQNModelVisualizer } from "./visualizers/model";
export { DQNPlaybackVisualizer } from "./visualizers/playback";
export { DQNInspectModal } from "./visualizers/DQNInspectModal";
export { DQNInspectContent } from "./visualizers/DQNInspectContent";
export { DQNConfigContent } from "./config/DQNConfigContent";
export {
  DQNAgent,
  ReplayBuffer,
  createDQNAgent,
  encodeStateVector,
  formatStateKey,
  DEFAULT_DQN_FEATURE_DIM,
} from "./model";
export type { DQNAgentOptions, DQNTableEntry, DQNTelemetry } from "./model";

export function createDQNPredictor(opts: CreatePredictorOptions): ModelPredictor {
  const qTable: Record<string, Record<string, number>> =
    opts.meta?.q_table ||
    opts.meta?.policy?.qTableSnapshot ||
    opts.meta?.dqn_policy?.qTableSnapshot ||
    {};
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

export async function saveDQNModel(payload: RLModelSavePayload): Promise<any> {
  const qTable =
    payload.policy && typeof payload.policy === "object" && "qTableSnapshot" in payload.policy
      ? payload.policy.qTableSnapshot
      : payload.policy;

  return savePrivateRLModel(
    {
      model_name: payload.modelName,
      model_type: "dqn",
      game_id: payload.gameId,
      policy: payload.policy,
      q_table: qTable || {},
      actions: payload.actions,
      features: payload.features || [],
      tries: payload.tries,
    },
    "/api/private/models/save-rl"
  );
}
