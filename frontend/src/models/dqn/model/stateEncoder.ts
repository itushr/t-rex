export const DEFAULT_DQN_FEATURE_DIM = 64;

const NUMERIC_SLOT_LIMIT = 40;

function fnv1aHash(str: string, seed = 2166136261): number {
  let h = seed >>> 0;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h;
}

const ORDINAL_HINTS: Record<string, number> = {
  none: 0,
  safe: 0,
  far: 0.2,
  mid: 0.5,
  near: 0.65,
  close: 0.8,
  adjacent: 0.9,
  imminent: 1.0,
  danger: 1.0,
  high: 1.0,
  above: 0.5,
  centered: 0.0,
  below: -0.5,
  low: -1.0,
  rising: 1.0,
  gliding: 0.0,
  falling: -1.0,
};

function scaleContinuous(val: number): number {
  if (!Number.isFinite(val)) return 0;
  // Smooth log-like scaling that preserves linear sensitivity near 0 without saturating at 100..999
  return Math.max(-1, Math.min(1, Math.asinh(val / 10) / 6));
}

function addHashedSignal(
  vec: Float32Array,
  token: string,
  weight: number,
  offset: number,
  span: number
): void {
  if (span <= 0) return;
  const h1 = fnv1aHash(token, 2166136261);
  const h2 = fnv1aHash(token, 16777619);
  const idx1 = offset + (h1 % span);
  const idx2 = offset + (h2 % span);
  const sign1 = (h1 & 1) === 0 ? 1 : -1;
  const sign2 = (h2 & 1) === 0 ? 1 : -1;
  vec[idx1] += sign1 * weight;
  if (idx2 !== idx1) {
    vec[idx2] += sign2 * weight * 0.7;
  }
}

export function encodeStateVector<S = any>(
  observation: S,
  customVectorizer?: (state: S) => number[],
  targetDim = DEFAULT_DQN_FEATURE_DIM
): number[] {
  if (customVectorizer) {
    const raw = customVectorizer(observation);
    const out = new Array<number>(targetDim).fill(0);
    const len = Math.min(raw.length, targetDim);
    for (let i = 0; i < len; i++) {
      const val = Number(raw[i]);
      out[i] = Number.isFinite(val) ? Math.max(-5, Math.min(5, val)) : 0;
    }
    return out;
  }

  const vec = new Float32Array(targetDim);

  if (Array.isArray(observation)) {
    const len = Math.min(observation.length, targetDim);
    for (let i = 0; i < len; i++) {
      vec[i] = scaleContinuous(Number(observation[i]));
    }
    return Array.from(vec);
  }

  if (observation && typeof observation === "object") {
    const obj = observation as Record<string, unknown>;
    const sortedKeys = Object.keys(obj).sort();
    const numSlotCap = Math.min(NUMERIC_SLOT_LIMIT, Math.floor(targetDim * 0.65));
    const catOffset = numSlotCap;
    const catSpan = Math.max(1, targetDim - catOffset);

    let numSlot = 0;
    for (const key of sortedKeys) {
      const val = obj[key];
      if (typeof val === "number") {
        const scaled = scaleContinuous(val);
        if (numSlot < numSlotCap) {
          vec[numSlot] = scaled;
          numSlot += 1;
        } else {
          addHashedSignal(vec, `num:${key}`, scaled, catOffset, catSpan);
        }
      } else if (typeof val === "boolean") {
        const sign = val ? 1.0 : -1.0;
        if (numSlot < numSlotCap) {
          vec[numSlot] = sign;
          numSlot += 1;
        } else {
          addHashedSignal(vec, `bool:${key}`, sign, catOffset, catSpan);
        }
      } else if (val !== null && val !== undefined) {
        const strVal = String(val);
        addHashedSignal(vec, `cat:${key}=${strVal}`, 1.0, catOffset, catSpan);
        if (strVal in ORDINAL_HINTS) {
          addHashedSignal(vec, `ord:${key}`, ORDINAL_HINTS[strVal], catOffset, catSpan);
        }
      }
    }

    // L2-normalize only the categorical hash section so direct continuous slots retain exact magnitudes
    let catNormSq = 0;
    for (let i = catOffset; i < targetDim; i++) {
      catNormSq += vec[i] * vec[i];
    }
    if (catNormSq > 1) {
      const invNorm = 1 / Math.sqrt(catNormSq);
      for (let i = catOffset; i < targetDim; i++) {
        vec[i] = Number((vec[i] * invNorm).toFixed(5));
      }
    }
  } else if (observation !== null && observation !== undefined) {
    addHashedSignal(vec, `raw:${String(observation)}`, 1.0, 0, targetDim);
  }

  return Array.from(vec);
}

function quantizeForDisplay(val: unknown): string {
  if (typeof val === "number") {
    if (!Number.isFinite(val)) return "0";
    if (Number.isInteger(val) && Math.abs(val) <= 20) return String(val);
    if (Math.abs(val) >= 20) return String(Math.round(val / 15) * 15);
    return String(Math.round(val * 2) / 2);
  }
  return String(val);
}

export function formatStateKey<S = any>(
  observation: S,
  customSerializer?: (state: S) => string
): string {
  if (customSerializer) return customSerializer(observation);
  if (typeof observation === "string") return observation;
  if (Array.isArray(observation)) return observation.slice(0, 6).map(quantizeForDisplay).join("|");
  if (observation && typeof observation === "object") {
    const entries = Object.entries(observation as Record<string, unknown>);
    const summary = entries
      .filter(([, v]) => v !== null && v !== undefined)
      .slice(0, 5)
      .map(([k, v]) => `${k}:${quantizeForDisplay(v)}`);
    return summary.join(" | ") || "empty";
  }
  return String(observation ?? "unknown");
}
