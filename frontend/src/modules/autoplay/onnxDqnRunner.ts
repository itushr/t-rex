import * as ort from "onnxruntime-web";

ort.env.wasm.wasmPaths = "/ort/";
if (typeof window !== "undefined") {
  (window as unknown as { ort?: typeof ort }).ort = ort;
}

export interface DqnStateEncoderConfig {
  input_dim: number;
  numeric_slots: Record<string, number>;
  token_slots: Record<string, number>;
  next_free: number;
}

export interface OnnxDqnPredictionResult {
  action: string;
  qValues: Record<string, number>;
}

function fnv1a32(str: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    const code = str.charCodeAt(i);
    if (code < 0x80) {
      hash ^= code;
      hash = Math.imul(hash, 0x01000193) >>> 0;
    } else {
      const encoded = new TextEncoder().encode(str[i]);
      for (const b of encoded) {
        hash ^= b;
        hash = Math.imul(hash, 0x01000193) >>> 0;
      }
    }
  }
  return hash >>> 0;
}

function parseBoolOrNumber(tok: string): number | null {
  const lower = tok.toLowerCase();
  if (lower === "true") return 1.0;
  if (lower === "false") return -1.0;
  const v = Number(tok);
  if (!Number.isFinite(v)) return null;
  return v / (1.0 + Math.abs(v));
}

export function encodeDqnStateKey(
  stateKey: string,
  encoder: DqnStateEncoderConfig
): Float32Array {
  const dim = Math.max(1, encoder.input_dim);
  const vec = new Float32Array(dim);
  const parts = stateKey.split("|");

  for (let slotIdx = 0; slotIdx < parts.length; slotIdx++) {
    const tok = parts[slotIdx].trim();
    if (!tok) continue;
    const num = parseBoolOrNumber(tok);
    if (num !== null) {
      const slotKey = String(slotIdx);
      const featIdx = encoder.numeric_slots[slotKey];
      if (typeof featIdx === "number" && featIdx >= 0 && featIdx < dim) {
        vec[featIdx] = num;
      } else if (encoder.next_free >= dim) {
        vec[fnv1a32(`num:${slotIdx}`) % dim] = num;
      }
    } else {
      const key = `${slotIdx}:${tok}`;
      const featIdx = encoder.token_slots[key];
      if (typeof featIdx === "number" && featIdx >= 0 && featIdx < dim) {
        vec[featIdx] = 1.0;
      } else if (encoder.next_free >= dim) {
        vec[fnv1a32(key) % dim] = 1.0;
      }
    }
  }

  return vec;
}

export class OnnxDqnRunner {
  private readonly session: ort.InferenceSession;
  private readonly inputName: string;
  private readonly actionOutputName: string;
  private readonly qOutputName: string | null;
  private readonly classes: string[];
  private readonly encoder: DqnStateEncoderConfig;
  private disposed = false;

  private constructor(
    session: ort.InferenceSession,
    classes: string[],
    encoder: DqnStateEncoderConfig
  ) {
    this.session = session;
    this.inputName = session.inputNames[0];
    this.actionOutputName =
      session.outputNames.find((n) => n === "action_index") ?? session.outputNames[0];
    this.qOutputName =
      session.outputNames.find((n) => n === "q_values") ??
      (session.outputNames.length > 1 ? session.outputNames[1] : null);
    this.classes = classes;
    this.encoder = encoder;
  }

  static async create(
    modelBytes: Uint8Array,
    classes: string[],
    encoder: DqnStateEncoderConfig
  ): Promise<OnnxDqnRunner> {
    const session = await ort.InferenceSession.create(modelBytes, {
      executionProviders: ["wasm"],
    });
    return new OnnxDqnRunner(session, classes, encoder);
  }

  async predict(
    stateKey: string,
    validActions: readonly string[]
  ): Promise<OnnxDqnPredictionResult> {
    if (this.disposed) {
      return { action: "", qValues: {} };
    }

    const vec = encodeDqnStateKey(stateKey, this.encoder);
    const tensor = new ort.Tensor("float32", vec, [1, vec.length]);
    const outputs = await this.session.run({ [this.inputName]: tensor });

    const qValues: Record<string, number> = {};
    if (this.qOutputName && outputs[this.qOutputName]) {
      const qData = outputs[this.qOutputName].data;
      for (let i = 0; i < this.classes.length && i < qData.length; i++) {
        qValues[this.classes[i]] = Number(qData[i]) || 0;
      }
    }

    let predicted = "";
    const actionTensor = outputs[this.actionOutputName];
    if (actionTensor && actionTensor.data.length > 0) {
      const raw = actionTensor.data[0];
      if (typeof raw === "bigint" || typeof raw === "number") {
        const idx = Number(raw);
        if (Number.isInteger(idx) && idx >= 0 && idx < this.classes.length) {
          predicted = this.classes[idx];
        }
      } else {
        predicted = String(raw);
      }
    }

    if (validActions.length > 0 && (!predicted || !validActions.includes(predicted))) {
      let best = validActions[0];
      let bestQ = -Infinity;
      for (const candidate of validActions) {
        const q = qValues[candidate] ?? -Infinity;
        if (q > bestQ) {
          bestQ = q;
          best = candidate;
        }
      }
      predicted = best;
    }

    return { action: predicted, qValues };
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
