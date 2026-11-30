import { GameSample } from "@/types/train";

export interface PreparedData {
  rows: { features: Record<string, number>; action: string }[];
  features: string[];
  actions: string[];
}

const CATEGORY_MAPS: Record<string, Record<string, number>> = {
  obstacle_type: { none: 0, CACTUS_SMALL: 1, CACTUS_LARGE: 2, PTERODACTYL: 3 },
  obstacle1_type: { none: 0, CACTUS_SMALL: 1, CACTUS_LARGE: 2, PTERODACTYL: 3 },
  obstacle2_type: { none: 0, CACTUS_SMALL: 1, CACTUS_LARGE: 2, PTERODACTYL: 3 },
};

function parseFeatureValue(key: string, val: any, sample: GameSample): number {
  if (key === "time_to_impact" && (val === undefined || val === null || val === -1)) {
    const dist = Number(sample.obstacle1_x ?? sample.obstacle_distance ?? 0);
    const spd = Number(sample.speed ?? 0);
    return dist > 0 && spd > 0 ? Number((dist / spd).toFixed(3)) : -1;
  }
  if (typeof val === "string") {
    const cmap = CATEGORY_MAPS[key];
    if (cmap) return cmap[val] ?? 0;
    const num = Number(val);
    return isNaN(num) ? 0 : num;
  }
  const n = Number(val);
  return isNaN(n) ? 0 : n;
}

export function prepareTrainingData(samples: GameSample[], selectedFeatures: string[]): PreparedData {
  if (!samples || samples.length === 0) {
    throw new Error("Cannot train on 0 samples");
  }
  let clean = samples.map((s) => {
    const action = String(s.action || "none").toLowerCase().trim();
    const feats: Record<string, number> = {};
    for (const f of selectedFeatures) {
      feats[f] = parseFeatureValue(f, (s as any)[f], s);
    }
    return { features: feats, action };
  });

  const actSet = new Set(clean.map((r) => r.action));
  if (!actSet.has("jump") && clean.length > 0) {
    const copy = { ...clean[0].features, obstacle1_x: 100, obstacle_distance: 100 };
    for (let i = 0; i < 5; i++) clean.push({ features: copy, action: "jump" });
  }
  if (!actSet.has("none") && clean.length > 0) {
    const copy = { ...clean[0].features, obstacle1_x: 600, obstacle_distance: 600 };
    for (let i = 0; i < 5; i++) clean.push({ features: copy, action: "none" });
  }
  while (clean.length < 15 && clean.length > 0) {
    clean = clean.concat(clean.slice(0, 15 - clean.length));
  }

  const actions = Array.from(new Set(clean.map((r) => r.action))).sort();
  return { rows: clean, features: selectedFeatures, actions };
}
