import * as ort from "onnxruntime-web";
import type { CreatePredictorOptions, ModelPredictor } from "@/types/model";
import type { RLModelSavePayload } from "@/types/rl";
import { savePrivateRLModel } from "@/services/privateApi";
import { getGameDefinition } from "@/constants/games";
import { DEFAULT_DQN_FEATURE_DIM, encodeStateVector } from "./model";

ort.env.wasm.wasmPaths = "/ort/";

export { DQNModelVisualizer } from "./visualizers/model";
export { DQNPlaybackVisualizer } from "./visualizers/playback";
export { getDQNVisualizerTabs } from "./visualizers/dqnVisualizerTabs";
export { DQNInspectContent } from "./visualizers/DQNInspectContent";
export { getDQNConfigTabs } from "./config/dqnConfigTabs";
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
  const actions: string[] =
    Array.isArray(opts.meta?.actions) && opts.meta.actions.length > 0
      ? opts.meta.actions
      : ["none", "jump", "duck"];
  const features: string[] = Array.isArray(opts.meta?.features) ? opts.meta.features : [];
  const normalization = opts.meta?.normalization || {};
  const isOrderedNumeric =
    normalization?.mode === "ordered_numeric" && features.length > 0;
  const inputDim = Number(
    opts.meta?.input_dim ||
      opts.meta?.layer_shape?.[0] ||
      (isOrderedNumeric ? features.length : DEFAULT_DQN_FEATURE_DIM)
  );
  const gameDef = opts.meta?.game_id ? getGameDefinition(opts.meta.game_id) : undefined;
  const adapter = gameDef?.adapter;

  return async ({ engine, rawFeatures, validActions }) => {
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

    let tensorVec: Float32Array;
    if (isOrderedNumeric) {
      const ordered = new Float32Array(inputDim);
      const safeObs = obs ?? {};
      for (let i = 0; i < inputDim; i++) {
        const featKey = features[i];
        const v = featKey ? Number(safeObs[featKey] ?? 0) : 0;
        ordered[i] = Number.isFinite(v) ? v : 0;
      }
      tensorVec = ordered;
    } else {
      let filteredObs = obs ?? {};
      if (features.length > 0 && obs) {
        filteredObs = {};
        for (const featKey of features) {
          if (featKey in obs) filteredObs[featKey] = obs[featKey];
        }
      }
      tensorVec = new Float32Array(encodeStateVector(filteredObs, undefined, inputDim));
    }

    const inputTensor = new ort.Tensor("float32", tensorVec, [1, inputDim]);
    const results = await session.run({ [inputName]: inputTensor });
    const qValues = results[outputName].data as Float32Array | number[];

    const allowedSet =
      Array.isArray(validActions) && validActions.length > 0
        ? new Set(validActions.map((a) => String(a).toLowerCase()))
        : null;

    let bestAction = validActions?.[0] ?? actions[0] ?? "none";
    let maxQ = -Infinity;
    for (let i = 0; i < actions.length; i++) {
      const act = actions[i];
      if (allowedSet && !allowedSet.has(act.toLowerCase())) continue;
      const q = Number(qValues[i] ?? -Infinity);
      if (Number.isFinite(q) && q > maxQ) {
        maxQ = q;
        bestAction = act;
      }
    }
    return bestAction;
  };
}

export async function saveDQNModel(payload: RLModelSavePayload): Promise<any> {
  const policy =
    payload.policy && typeof payload.policy === "object"
      ? {
          ...payload.policy,
          ...(payload.normalization ? { normalization: payload.normalization } : {}),
        }
      : payload.policy;

  return savePrivateRLModel(
    {
      model_name: payload.modelName,
      model_type: "dqn",
      game_id: payload.gameId,
      policy,
      actions: payload.actions,
      features: payload.features || [],
      tries: payload.tries,
    },
    "/api/private/models/save-rl"
  );
}
