import * as ort from "onnxruntime-web";
import type { CreatePredictorOptions, ModelPredictor } from "../types/model";

ort.env.wasm.wasmPaths = "/ort/";
if (typeof window !== "undefined") {
  (window as any).ort = ort;
}

export async function createOnnxPredictor(opts: CreatePredictorOptions): Promise<ModelPredictor> {
  if (!opts.modelBytes) {
    throw new Error("ONNX model binary is required");
  }
  const session = await ort.InferenceSession.create(opts.modelBytes);
  const features: string[] = opts.meta?.features || [];
  const inputName = session.inputNames[0];
  const outputName = session.outputNames[0];

  return async ({ featureVector, rawFeatures }) => {
    const vec = featureVector
      || new Float32Array(features.map((f) => Number(rawFeatures?.[f] ?? 0.0)));
    const tensor = new ort.Tensor("float32", vec, [1, vec.length]);
    const results = await session.run({ [inputName]: tensor });
    return String(results[outputName].data[0]).toLowerCase();
  };
}
