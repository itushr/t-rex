import { apiUrl } from "../config/api";
import { fetchPrivateModelUrl } from "./privateApi";
import { getModelDefinition } from "../constants/models";
import type { ModelPredictor } from "../types/model";

export interface LoadedModelPredictor {
  meta: any;
  features: string[];
  modelType: string;
  isRL: boolean;
  predict: ModelPredictor;
}

async function fetchMetaAndModel(
  modelName: string,
  isPrivate: boolean
): Promise<{ meta: any; modelBytes?: ArrayBuffer } | null> {
  if (isPrivate) {
    const meta = await fetchPrivateModelUrl(modelName);
    const modelDef = getModelDefinition(meta?.model_type || "");
    const signedUrl = typeof meta?.url === "string" ? meta.url : "";
    if (!signedUrl) {
      if (modelDef?.requiresModelBinary !== false) return null;
      return { meta };
    }

    if (modelDef?.requiresModelBinary !== false) {
      const modelRes = await fetch(signedUrl);
      if (!modelRes.ok) return null;
      return { meta, modelBytes: await modelRes.arrayBuffer() };
    }

    if (!meta.q_table && !meta.policy) {
      const rlRes = await fetch(signedUrl);
      if (!rlRes.ok) return null;
      const rlPayload = await rlRes.json();
      meta.q_table = rlPayload?.q_table ?? {};
      meta.policy = rlPayload?.policy;
    }

    return { meta };
  }

  const encoded = encodeURIComponent(modelName);
  const metaRes = await fetch(apiUrl(`/api/onnx/models/${encoded}/meta`));
  if (!metaRes.ok) return null;

  const meta = await metaRes.json();
  const modelDef = getModelDefinition(meta?.model_type || "");

  let modelBytes: ArrayBuffer | undefined;
  if (modelDef?.requiresModelBinary !== false) {
    const modelRes = await fetch(apiUrl(`/api/onnx/models/${encoded}`));
    if (!modelRes.ok) return null;
    modelBytes = await modelRes.arrayBuffer();
  }

  return { meta, modelBytes };
}

export async function loadModelPredictor(
  modelName: string,
  isPrivate = false,
  rlContext?: {
    extractRLState?: (engine: any) => any;
    serializeRLState?: (state: any) => string;
    toFeatureVector?: (state: any) => number[];
  }
): Promise<LoadedModelPredictor | null> {
  try {
    const loaded = await fetchMetaAndModel(modelName, isPrivate);
    if (!loaded) return null;

    const { meta, modelBytes } = loaded;
    const modelType: string = meta.model_type || "";
    const modelDef = getModelDefinition(modelType);
    const features: string[] = meta.features || [];

    if (!modelDef?.createPredictor) return null;
    const predict = await modelDef.createPredictor({
      meta,
      modelBytes,
      extractRLState: rlContext?.extractRLState,
      serializeRLState: rlContext?.serializeRLState,
      toFeatureVector: rlContext?.toFeatureVector,
    });

    return {
      meta,
      features,
      modelType,
      isRL: modelDef.type === "reinforcement",
      predict,
    };
  } catch {
    return null;
  }
}
