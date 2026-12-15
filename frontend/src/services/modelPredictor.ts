import { apiUrl } from "../config/api";
import { authFetch } from "./guestAuth";
import { getModelDefinition } from "../constants/models";
import type { ModelPredictor } from "../types/model";

export interface LoadedModelPredictor {
  meta: any;
  features: string[];
  modelType: string;
  isRL: boolean;
  predict: ModelPredictor;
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
    const pfx = isPrivate ? "/api/private/onnx/models" : "/api/onnx/models";
    const metaRes = isPrivate
      ? await authFetch(`${pfx}/${modelName}/meta`)
      : await fetch(apiUrl(`${pfx}/${modelName}/meta`));
    if (!metaRes.ok) return null;

    const meta = await metaRes.json();
    const modelType: string = meta.model_type || "";
    const modelDef = getModelDefinition(modelType);
    const features: string[] = meta.features || [];

    let modelBytes: ArrayBuffer | undefined;
    if (modelDef?.requiresModelBinary !== false) {
      const modelRes = isPrivate
        ? await authFetch(`${pfx}/${modelName}`)
        : await fetch(apiUrl(`${pfx}/${modelName}`));
      if (!modelRes.ok) return null;
      modelBytes = await modelRes.arrayBuffer();
    }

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
