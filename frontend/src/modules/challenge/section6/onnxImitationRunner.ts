import * as ort from "onnxruntime-web";

ort.env.wasm.wasmPaths = "/ort/";
if (typeof window !== "undefined") {
  (window as unknown as { ort?: typeof ort }).ort = ort;
}

export interface Section6FeatureEncoder {
  raw_features: string[];
  numeric_features: string[];
  categorical_features: string[];
  categories: Record<string, string[]>;
  encoded_features: string[];
}

export interface Section6Prediction {
  action: string;
  probabilities: Record<string, number>;
}

function toFiniteNumber(val: unknown): number {
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  if (typeof val === "boolean") return val ? 1 : 0;
  if (typeof val === "string") {
    const n = Number(val.trim());
    return Number.isFinite(n) ? n : 0;
  }
  return 0;
}

function encodeFeatureMap(
  map: Record<string, boolean | number | string>,
  encoder: Section6FeatureEncoder | null,
  fallbackFeatures: readonly string[]
): Float32Array {
  if (!encoder || encoder.encoded_features.length === 0) {
    const out = new Float32Array(fallbackFeatures.length);
    for (let i = 0; i < fallbackFeatures.length; i++) {
      out[i] = toFiniteNumber(map[fallbackFeatures[i]]);
    }
    return out;
  }

  const out = new Float32Array(encoder.encoded_features.length);
  let idx = 0;

  for (const feat of encoder.numeric_features) {
    out[idx++] = toFiniteNumber(map[feat]);
  }

  for (const feat of encoder.categorical_features) {
    const raw = map[feat];
    const strVal = raw === undefined || raw === null ? undefined : String(raw);
    const cats = encoder.categories[feat] ?? [];
    for (const cat of cats) {
      out[idx++] = strVal === cat ? 1 : 0;
    }
  }

  return out;
}

export class Section6OnnxImitationRunner {
  private readonly session: ort.InferenceSession;
  private readonly inputName: string;
  private readonly classOutputName: string;
  private readonly scoresOutputName: string | null;
  private readonly classes: string[];
  private readonly encoder: Section6FeatureEncoder | null;
  private readonly fallbackFeatures: string[];
  private disposed = false;

  private constructor(
    session: ort.InferenceSession,
    classes: string[],
    encoder: Section6FeatureEncoder | null,
    fallbackFeatures: string[]
  ) {
    this.session = session;
    this.inputName = session.inputNames[0];
    this.classOutputName =
      session.outputNames.find((n) => n === "class_index") ?? session.outputNames[0];
    this.scoresOutputName =
      session.outputNames.find((n) => n === "scores") ??
      (session.outputNames.length > 1 ? session.outputNames[1] : null);
    this.classes = classes;
    this.encoder = encoder;
    this.fallbackFeatures = fallbackFeatures;
  }

  static async create(
    modelBytes: Uint8Array,
    classes: string[],
    encoder: Section6FeatureEncoder | null,
    fallbackFeatures: string[]
  ): Promise<Section6OnnxImitationRunner> {
    const session = await ort.InferenceSession.create(modelBytes, {
      executionProviders: ["wasm"],
    });
    return new Section6OnnxImitationRunner(
      session,
      classes,
      encoder,
      fallbackFeatures
    );
  }

  async predict(
    featureMap: Record<string, boolean | number | string>,
    validActions: readonly string[]
  ): Promise<Section6Prediction> {
    if (this.disposed) {
      return { action: "", probabilities: {} };
    }

    const vec = encodeFeatureMap(featureMap, this.encoder, this.fallbackFeatures);
    const tensor = new ort.Tensor("float32", vec, [1, vec.length]);
    const outputs = await this.session.run({ [this.inputName]: tensor });

    const probabilities: Record<string, number> = {};
    if (this.scoresOutputName && outputs[this.scoresOutputName]) {
      const scoreData = outputs[this.scoresOutputName].data;
      for (let i = 0; i < this.classes.length && i < scoreData.length; i++) {
        probabilities[this.classes[i]] = Number(scoreData[i]) || 0;
      }
    }

    let predicted = "";
    const classTensor = outputs[this.classOutputName];
    if (classTensor && classTensor.data.length > 0) {
      const raw = classTensor.data[0];
      if (typeof raw === "bigint" || typeof raw === "number") {
        const idx = Number(raw);
        if (Number.isInteger(idx) && idx >= 0 && idx < this.classes.length) {
          predicted = this.classes[idx];
        }
      } else {
        predicted = String(raw);
      }
    }

    if (
      validActions.length > 0 &&
      (!predicted || !validActions.includes(predicted))
    ) {
      let best = validActions[0];
      let bestScore = -Infinity;
      for (const candidate of validActions) {
        const s = probabilities[candidate] ?? 0;
        if (s > bestScore) {
          bestScore = s;
          best = candidate;
        }
      }
      predicted = best;
    }

    return { action: predicted, probabilities };
  }

  async dispose(): Promise<void> {
    if (this.disposed) return;
    this.disposed = true;
    try {
      await this.session.release();
    } catch {
      // ignore release errors
    }
  }
}
