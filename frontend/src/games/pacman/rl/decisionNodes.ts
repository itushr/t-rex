export interface PacmanPathSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface PacmanDecisionNode {
  x: number;
  y: number;
  canU: boolean;
  canD: boolean;
  canL: boolean;
  canR: boolean;
  degree: number;
}

export const PACMAN_ALIGN_TOL = 2;
export const PACMAN_NODE_TOL = 1;
export const PACMAN_MOVE_STEP = 2;

export const DEFAULT_PACMAN_PATHS: readonly string[] = [
  // CENTER
  "128,416-422,416",
  "30,98-518,98",
  "2,258-186,258",
  "362,258-548,258",
  "186,204-362,204",
  "186,310-362,310",
  "30,522-518,522",
  "238,258-314,258",
  "276,204-276,258",
  // LEFT
  "128,26-128,470",
  "30,26-244,26",
  "30,26-30,150",
  "30,150-128,150",
  "244,26-244,98",
  "186,204-186,364",
  "30,364-244,364",
  "244,364-244,416",
  "30,364-30,416",
  "30,416-70,416",
  "70,416-70,470",
  "30,470-128,470",
  "30,470-30,522",
  "244,150-244,204",
  "186,150-244,150",
  "186,98-186,150",
  "244,470-244,522",
  "186,470-244,470",
  "186,416-186,470",
  // RIGHT
  "422,26-422,470",
  "304,26-518,26",
  "518,26-518,150",
  "304,26-304,98",
  "422,150-518,150",
  "362,204-362,364",
  "304,364-518,364",
  "304,364-304,416",
  "518,364-518,416",
  "480,416-518,416",
  "480,416-480,470",
  "422,470-518,470",
  "518,470-518,522",
  "304,150-304,204",
  "304,150-362,150",
  "362,98-362,150",
  "304,470-304,522",
  "304,470-362,470",
  "362,416-362,470",
];

function parsePathSegments(rawPaths: readonly string[]): PacmanPathSegment[] {
  const segs: PacmanPathSegment[] = [];
  for (const raw of rawPaths) {
    const parts = String(raw).split("-");
    if (parts.length !== 2) continue;
    const [sx1, sy1] = parts[0].split(",").map(Number);
    const [sx2, sy2] = parts[1].split(",").map(Number);
    if ([sx1, sy1, sx2, sy2].some(Number.isNaN)) continue;
    segs.push({
      x1: Math.min(sx1, sx2),
      y1: Math.min(sy1, sy2),
      x2: Math.max(sx1, sx2),
      y2: Math.max(sy1, sy2),
    });
  }
  return segs;
}

function isPointOnSegments(x: number, y: number, segs: PacmanPathSegment[]): boolean {
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    if (x >= s.x1 && x <= s.x2 && y >= s.y1 && y <= s.y2) return true;
  }
  return false;
}

export function extractDecisionNodesFromPaths(
  rawPaths: readonly string[] = DEFAULT_PACMAN_PATHS
): { segments: PacmanPathSegment[]; nodes: PacmanDecisionNode[] } {
  const segments = parsePathSegments(rawPaths);
  const candidateKeys = new Set<string>();

  for (const s of segments) {
    candidateKeys.add(`${s.x1},${s.y1}`);
    candidateKeys.add(`${s.x2},${s.y2}`);
  }

  for (let i = 0; i < segments.length; i++) {
    const a = segments[i];
    const aHoriz = a.y1 === a.y2;
    for (let j = 0; j < segments.length; j++) {
      const b = segments[j];
      const bVert = b.x1 === b.x2;
      if (aHoriz && bVert && b.x1 >= a.x1 && b.x1 <= a.x2 && a.y1 >= b.y1 && a.y1 <= b.y2) {
        candidateKeys.add(`${b.x1},${a.y1}`);
      }
    }
  }

  const nodes: PacmanDecisionNode[] = [];
  for (const key of candidateKeys) {
    const [x, y] = key.split(",").map(Number);
    const canR = isPointOnSegments(x + PACMAN_MOVE_STEP, y, segments);
    const canL = isPointOnSegments(x - PACMAN_MOVE_STEP, y, segments);
    // Ghost house top door (276, 204) is one-way upward out of house only
    const canD = !(x === 276 && y === 204) && isPointOnSegments(x, y + PACMAN_MOVE_STEP, segments);
    const canU = isPointOnSegments(x, y - PACMAN_MOVE_STEP, segments);

    const degree = (canU ? 1 : 0) + (canD ? 1 : 0) + (canL ? 1 : 0) + (canR ? 1 : 0);
    const hasPerpTurn = (canL || canR) && (canU || canD);
    if (hasPerpTurn || degree === 1) {
      nodes.push({ x, y, canU, canD, canL, canR, degree });
    }
  }

  nodes.sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x));
  return { segments, nodes };
}

const DEFAULT_CACHE = extractDecisionNodesFromPaths(DEFAULT_PACMAN_PATHS);
let runtimeCache: {
  sourceRef: any;
  length: number;
  segments: PacmanPathSegment[];
  nodes: PacmanDecisionNode[];
} | null = null;

export function getPacmanMazeGraph(customWin?: any): {
  segments: PacmanPathSegment[];
  nodes: PacmanDecisionNode[];
} {
  const win = customWin || (typeof window !== "undefined" ? (window as any) : null);
  const rawPaths = Array.isArray(win?.PATHS) && win.PATHS.length > 0 ? (win.PATHS as string[]) : null;
  if (!rawPaths) return DEFAULT_CACHE;

  if (runtimeCache && runtimeCache.sourceRef === rawPaths && runtimeCache.length === rawPaths.length) {
    return runtimeCache;
  }

  const extracted = extractDecisionNodesFromPaths(rawPaths);
  runtimeCache = {
    sourceRef: rawPaths,
    length: rawPaths.length,
    ...extracted,
  };
  return runtimeCache;
}

export function getPacmanDecisionNodes(customWin?: any): PacmanDecisionNode[] {
  return getPacmanMazeGraph(customWin).nodes;
}

/**
 * Finds the closest decision node strictly between (xPrev, yPrev) (exclusive)
 * and (xNext, yNext) (inclusive) along an axis-aligned move within alignTol.
 */
export function findCrossedDecisionNode(
  nodes: PacmanDecisionNode[],
  xPrev: number,
  yPrev: number,
  xNext: number,
  yNext: number,
  alignTol = PACMAN_ALIGN_TOL
): PacmanDecisionNode | null {
  let best: PacmanDecisionNode | null = null;
  let bestDist = Infinity;

  if (yNext === yPrev && xNext !== xPrev) {
    const movingRight = xNext > xPrev;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (Math.abs(n.y - yPrev) > alignTol) continue;
      const inRange = movingRight
        ? n.x > xPrev && n.x <= xNext
        : n.x < xPrev && n.x >= xNext;
      if (!inRange) continue;
      const dist = Math.abs(n.x - xPrev);
      if (dist < bestDist) {
        bestDist = dist;
        best = n;
      }
    }
  } else if (xNext === xPrev && yNext !== yPrev) {
    const movingDown = yNext > yPrev;
    for (let i = 0; i < nodes.length; i++) {
      const n = nodes[i];
      if (Math.abs(n.x - xPrev) > alignTol) continue;
      const inRange = movingDown
        ? n.y > yPrev && n.y <= yNext
        : n.y < yPrev && n.y >= yNext;
      if (!inRange) continue;
      const dist = Math.abs(n.y - yPrev);
      if (dist < bestDist) {
        bestDist = dist;
        best = n;
      }
    }
  }

  return best;
}

export function findDecisionNodeAt(
  nodes: PacmanDecisionNode[],
  x: number,
  y: number,
  alignTol = PACMAN_NODE_TOL
): PacmanDecisionNode | null {
  let best: PacmanDecisionNode | null = null;
  let bestDist = Infinity;
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const dx = Math.abs(x - n.x);
    const dy = Math.abs(y - n.y);
    if (dx <= alignTol && dy <= alignTol) {
      const dist = dx + dy;
      if (dist < bestDist) {
        bestDist = dist;
        best = n;
      }
    }
  }
  return best;
}

/**
 * Evaluates legal directions (canU/canD/canL/canR) using the exact same
 * decision nodes & alignment tolerance as movement snapping so T-junctions
 * always expose their perpendicular opening when snapped.
 */
export function getAlignedPacmanMoves(
  customWin?: any,
  overrideX?: number,
  overrideY?: number,
  alignTol = PACMAN_NODE_TOL
): { canU: boolean; canD: boolean; canL: boolean; canR: boolean; node: PacmanDecisionNode | null } {
  const win = customWin || (typeof window !== "undefined" ? (window as any) : null);
  const px = typeof overrideX === "number"
    ? overrideX
    : (typeof win?.PACMAN_POSITION_X === "number" ? win.PACMAN_POSITION_X : 276);
  const py = typeof overrideY === "number"
    ? overrideY
    : (typeof win?.PACMAN_POSITION_Y === "number" ? win.PACMAN_POSITION_Y : 416);

  const { segments, nodes } = getPacmanMazeGraph(win);
  const node = findDecisionNodeAt(nodes, px, py, alignTol);
  if (node) {
    return {
      canU: node.canU,
      canD: node.canD,
      canL: node.canL,
      canR: node.canR,
      node,
    };
  }

  const probe = (nx: number, ny: number, isDown: boolean): boolean => {
    if (isDown && Math.abs(px - 276) <= alignTol && Math.abs(py - 204) <= alignTol) {
      return false;
    }
    return isPointOnSegments(nx, ny, segments);
  };

  return {
    canU: probe(px, py - PACMAN_MOVE_STEP, false),
    canD: probe(px, py + PACMAN_MOVE_STEP, true),
    canL: probe(px - PACMAN_MOVE_STEP, py, false),
    canR: probe(px + PACMAN_MOVE_STEP, py, false),
    node: null,
  };
}
