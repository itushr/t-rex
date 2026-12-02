interface ForestTreeNode {
  id: number;
  feature?: string;
  threshold?: number;
  value?: number[];
  left?: ForestTreeNode | null;
  right?: ForestTreeNode | null;
  isLeaf?: boolean;
}

function predictSingleTree(node: ForestTreeNode, features: Record<string, number>): number[] | null {
  if (!node) return null;
  if (node.isLeaf || (!node.left && !node.right)) return node.value || null;
  if (node.feature && typeof node.threshold === "number") {
    const val = features[node.feature] ?? 0;
    if (val <= node.threshold) {
      return node.left ? predictSingleTree(node.left, features) : node.value || null;
    }
    return node.right ? predictSingleTree(node.right, features) : node.value || null;
  }
  return node.value || null;
}

export function predictForest(
  trees: ForestTreeNode[],
  features: Record<string, number>
): { prediction: number[] | null; votes: (number[] | null)[] } {
  if (!trees || trees.length === 0) return { prediction: null, votes: [] };
  const votes = trees.map((tree) => predictSingleTree(tree, features));
  const validVotes = votes.filter((v): v is number[] => Array.isArray(v) && v.length > 0);
  if (validVotes.length === 0) return { prediction: null, votes };

  const len = validVotes[0].length;
  const avg = new Array(len).fill(0);
  for (const v of validVotes) {
    for (let i = 0; i < len; i++) {
      avg[i] += v[i];
    }
  }
  for (let i = 0; i < len; i++) {
    avg[i] = Number((avg[i] / validVotes.length).toFixed(4));
  }
  return { prediction: avg, votes };
}
