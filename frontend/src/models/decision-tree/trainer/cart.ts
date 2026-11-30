import { TreeNode } from "@/types/tree";

export interface CartOptions {
  maxDepth?: number;
  minSamplesSplit?: number;
  minSamplesLeaf?: number;
  maxFeatures?: number;
}

interface Row { features: Record<string, number>; action: string; }

function calcGini(rows: Row[], actions: string[]): { impurity: number; counts: Record<string, number>; dist: Record<string, number>; best: string } {
  const counts: Record<string, number> = {}, dist: Record<string, number> = {};
  for (const a of actions) counts[a] = 0;
  for (const r of rows) counts[r.action] = (counts[r.action] || 0) + 1;
  const n = rows.length || 1;
  let sumSq = 0, maxCount = -1, best = actions[0] || "none";
  for (const a of actions) {
    const p = (counts[a] || 0) / n;
    sumSq += p * p;
    dist[a] = Number((p * 100).toFixed(1));
    if ((counts[a] || 0) > maxCount) { maxCount = counts[a]; best = a; }
  }
  return { impurity: Number((1 - sumSq).toFixed(3)), counts, dist, best };
}

export function buildCartTree(rows: Row[], features: string[], actions: string[], opts: CartOptions = {}): TreeNode {
  const maxDepth = opts.maxDepth ?? 8, minSplit = opts.minSamplesSplit ?? 4, minLeaf = opts.minSamplesLeaf ?? 2;
  let nextId = 0;

  function grow(subset: Row[], depth: number): TreeNode {
    const id = nextId++;
    const { impurity, counts, dist, best } = calcGini(subset, actions);
    const value = actions.map((a) => (counts[a] || 0) / (subset.length || 1));
    const baseNode = { id, depth, samples: subset.length, impurity, prediction: best, counts, distribution: dist, value };

    if (depth >= maxDepth || subset.length < minSplit || impurity <= 1e-4) {
      return { ...baseNode, is_leaf: true, isLeaf: true, condition: `Action: ${best.toUpperCase()}` };
    }

    let candFeats = features;
    if (opts.maxFeatures && opts.maxFeatures < features.length) {
      candFeats = [...features].sort(() => Math.random() - 0.5).slice(0, opts.maxFeatures);
    }

    let bestGain = 0, bestFeat = "", bestThresh = 0, bestLeft: Row[] = [], bestRight: Row[] = [];
    for (const f of candFeats) {
      const vals = Array.from(new Set(subset.map((r) => r.features[f]))).sort((a, b) => a - b);
      if (vals.length <= 1) continue;
      for (let i = 0; i < vals.length - 1; i++) {
        const thresh = (vals[i] + vals[i + 1]) / 2;
        const left: Row[] = [], right: Row[] = [];
        for (const r of subset) (r.features[f] <= thresh ? left : right).push(r);
        if (left.length < minLeaf || right.length < minLeaf) continue;
        const gLeft = calcGini(left, actions).impurity, gRight = calcGini(right, actions).impurity;
        const wGini = (left.length * gLeft + right.length * gRight) / subset.length;
        const gain = impurity - wGini;
        if (gain > bestGain) {
          bestGain = gain; bestFeat = f; bestThresh = thresh; bestLeft = left; bestRight = right;
        }
      }
    }

    if (bestGain <= 1e-5 || !bestFeat) {
      return { ...baseNode, is_leaf: true, isLeaf: true, condition: `Action: ${best.toUpperCase()}` };
    }

    const tRounded = Number(bestThresh.toFixed(2));
    const leftChild = grow(bestLeft, depth + 1), rightChild = grow(bestRight, depth + 1);
    return {
      ...baseNode, is_leaf: false, isLeaf: false, feature: bestFeat, threshold: tRounded,
      condition: `${bestFeat} <= ${tRounded}`, left: leftChild, right: rightChild,
    };
  }

  return grow(rows, 0);
}
