import * as ort from "onnxruntime-web";
import type { CreatePredictorOptions, ModelPredictor } from "@/types/model";
import type { RLModelSavePayload } from "@/types/rl";
import { savePrivateRLModel } from "@/services/privateApi";
import { getGameDefinition } from "@/constants/games";
import { DEFAULT_DQN_FEATURE_DIM, encodeStateVector } from "./model";

ort.env.wasm.wasmPaths = "/ort/";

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

export async function createDQNPredictor(opts: CreatePredictorOptions): Promise<ModelPredictor> {
  if (!opts.modelBytes) {
    throw new Error("ONNX binary is required for DQN inference");
  }

  const session = await ort.InferenceSession.create(opts.modelBytes);
  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];
  const actions: string[] = Array.isArray(opts.meta?.actions) && opts.meta.actions.length > 0
    ? opts.meta.actions
    : ["none", "jump", "duck"];
  const inputDim = Number(
    opts.meta?.input_dim || opts.meta?.layer_shape?.[0] || DEFAULT_DQN_FEATURE_DIM
  );
  const gameDef = opts.meta?.game_id ? getGameDefinition(opts.meta.game_id) : undefined;
  const adapter = gameDef?.adapter;

  return async ({ engine, rawFeatures }) => {
    let obs: Record<string, any> | undefined;
    if (rawFeatures && typeof rawFeatures === "object") {
      const { action: _action, ...rest } = rawFeatures;
      obs = rest;
    } else if (adapter?.snapshot && engine) {
      const snap = adapter.snapshot(engine, "none");
      if (snap && typeof snap === "object") {
        const { action: _action, ...rest } = snap as Record<string, any>;
        obs = rest;
      }
    }

    const encoded = encodeStateVector(obs ?? {}, undefined, inputDim);
    const inputTensor = new ort.Tensor("float32", new Float32Array(encoded), [1, inputDim]);
    const results = await session.run({ [inputName]: inputTensor });
    const qValues = results[outputName].data as Float32Array | number[];

    let bestAction = actions[0] ?? "none";
    let maxQ = -Infinity;
    for (let i = 0; i < actions.length; i++) {
      const q = Number(qValues[i] ?? -Infinity);
      if (Number.isFinite(q) && q > maxQ) {
        maxQ = q;
        bestAction = actions[i];
      }
    }
    return bestAction;
  };
}

export async function saveDQNModel(payload: RLModelSavePayload): Promise<any> {
  return savePrivateRLModel(
    {
      model_name: payload.modelName,
      model_type: "dqn",
      game_id: payload.gameId,
      policy: payload.policy,
      actions: payload.actions,
      features: payload.features || [],
      tries: payload.tries,
    },
    "/api/private/models/save-rl"
  );
}
