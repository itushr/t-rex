export const DEFAULT_DQN_FEATURE_DIM = 48;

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

function addHashedSignal(vec: Float32Array, token: string, weight: number, dim: number): void {
  const h1 = fnv1aHash(token, 2166136261);
  const h2 = fnv1aHash(token, 16777619);
  const idx1 = h1 % dim;
  const idx2 = h2 % dim;
  const sign1 = (h1 & 1) === 0 ? 1 : -1;
  const sign2 = (h2 & 1) === 0 ? 1 : -1;
  vec[idx1] += sign1 * weight;
  if (idx2 !== idx1) {
    vec[idx2] += sign2 * weight * 0.7;
  }
}

export function encodeStateVector<S = any>(
  state: S,
  customVectorizer?: (state: S) => number[],
  targetDim = DEFAULT_DQN_FEATURE_DIM
): number[] {
  if (customVectorizer) {
    const raw = customVectorizer(state);
    const out = new Array<number>(targetDim).fill(0);
    const len = Math.min(raw.length, targetDim);
    for (let i = 0; i < len; i++) {
      const val = Number(raw[i]);
      out[i] = Number.isFinite(val) ? Math.max(-5, Math.min(5, val)) : 0;
    }
    return out;
  }

  const vec = new Float32Array(targetDim);

  if (Array.isArray(state)) {
    const len = Math.min(state.length, targetDim);
    for (let i = 0; i < len; i++) {
      const val = Number(state[i]);
      vec[i] = Number.isFinite(val) ? Math.tanh(val / 10) : 0;
    }
    return Array.from(vec);
  }

  if (state && typeof state === "object") {
    const entries = Object.entries(state as Record<string, unknown>);
    for (const [key, val] of entries) {
      if (typeof val === "boolean") {
        addHashedSignal(vec, `bool:${key}`, val ? 1.0 : -1.0, targetDim);
      } else if (typeof val === "number") {
        const scaled = Number.isFinite(val) ? Math.tanh(val / 25) : 0;
        addHashedSignal(vec, `num:${key}`, scaled, targetDim);
      } else if (val !== null && val !== undefined) {
        const strVal = String(val);
        addHashedSignal(vec, `cat:${key}=${strVal}`, 1.0, targetDim);
        if (strVal in ORDINAL_HINTS) {
          addHashedSignal(vec, `ord:${key}`, ORDINAL_HINTS[strVal], targetDim);
        }
      }
    }
  } else if (state !== null && state !== undefined) {
    addHashedSignal(vec, `raw:${String(state)}`, 1.0, targetDim);
  }

  // L2-normalize to keep activation magnitudes bounded and stable
  let normSq = 0;
  for (let i = 0; i < targetDim; i++) {
    normSq += vec[i] * vec[i];
  }
  if (normSq > 0) {
    const invNorm = 1 / Math.sqrt(normSq);
    for (let i = 0; i < targetDim; i++) {
      vec[i] = Number((vec[i] * invNorm).toFixed(5));
    }
  }

  return Array.from(vec);
}

export function formatStateKey<S = any>(
  state: S,
  customSerializer?: (state: S) => string
): string {
  if (customSerializer) return customSerializer(state);
  if (typeof state === "string") return state;
  if (Array.isArray(state)) return state.join("|");
  if (state && typeof state === "object") {
    return Object.entries(state as Record<string, unknown>)
      .filter(([, v]) => typeof v !== "number")
      .map(([k, v]) => `${k}:${String(v)}`)
      .join("|");
  }
  return String(state ?? "unknown");
}
