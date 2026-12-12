import {
  BfsDirOrNone,
  GRID_COLS,
  GRID_ROWS,
  MAX_EUCLIDEAN_DIST,
  MAX_GRID_COL,
  MAX_GRID_ROW,
  MAX_MANHATTAN_DIST,
  getMazeShortestPathTable,
  getStaticMazeGrid,
  isWalkableMazeTile,
  parseBubbleEntry,
  pixelToTile,
  queryMazeShortestPath,
  scanMazeTargets,
  stepTileWithTunnel,
} from "./grid";
import { PACMAN_FEATURES } from "./features";

export {
  GRID_COLS,
  GRID_ROWS,
  PACMAN_FEATURES,
  getMazeShortestPathTable,
  getStaticMazeGrid,
  isWalkableMazeTile,
  parseBubbleEntry,
  pixelToTile,
  queryMazeShortestPath,
  scanMazeTargets,
  stepTileWithTunnel,
};

export interface PacmanFeatureSample {
  // Wall / legal-move flags
  can_u: number;
  can_d: number;
  can_l: number;
  can_r: number;

  // Closest active egg via BFS
  closest_egg_side_u: number;
  closest_egg_side_d: number;
  closest_egg_side_l: number;
  closest_egg_side_r: number;
  closest_egg_distance: number;

  // Sorted ghosts (1 = nearest, 4 = farthest by BFS shortest distance)
  ghost1_side_u: number;
  ghost1_side_d: number;
  ghost1_side_l: number;
  ghost1_side_r: number;
  ghost1_shortest_distance: number;
  ghost1_direction: number;
  ghost1_scared: number;

  ghost2_side_u: number;
  ghost2_side_d: number;
  ghost2_side_l: number;
  ghost2_side_r: number;
  ghost2_shortest_distance: number;
  ghost2_direction: number;
  ghost2_scared: number;

  ghost3_side_u: number;
  ghost3_side_d: number;
  ghost3_side_l: number;
  ghost3_side_r: number;
  ghost3_shortest_distance: number;
  ghost3_direction: number;
  ghost3_scared: number;

  ghost4_side_u: number;
  ghost4_side_d: number;
  ghost4_side_l: number;
  ghost4_side_r: number;
  ghost4_shortest_distance: number;
  ghost4_direction: number;
  ghost4_scared: number;
}

const ORDERED_FEATURE_IDS = PACMAN_FEATURES.map((f) => f.id);

export const PACMAN_FEATURE_NORMALIZATION = {
  mode: "ordered_numeric" as const,
  gridCols: GRID_COLS,
  gridRows: GRID_ROWS,
  maxCol: MAX_GRID_COL,
  maxRow: MAX_GRID_ROW,
  maxManhattan: MAX_MANHATTAN_DIST,
  maxEuclidean: Number(MAX_EUCLIDEAN_DIST.toFixed(4)),
  featureOrder: ORDERED_FEATURE_IDS,
};

const DIR_DELTAS: Record<number, { dx: number; dy: number }> = {
  1: { dx: 1, dy: 0 }, // right
  2: { dx: 0, dy: 1 }, // down
  3: { dx: -1, dy: 0 }, // left
  4: { dx: 0, dy: -1 }, // up
};

function clampNorm(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return 0;
  return Number(Math.max(min, Math.min(max, val)).toFixed(5));
}

function encodeSideOneHot(side: BfsDirOrNone): { u: number; d: number; l: number; r: number } {
  return {
    u: side === "UP" ? 1 : 0,
    d: side === "DOWN" ? 1 : 0,
    l: side === "LEFT" ? 1 : 0,
    r: side === "RIGHT" ? 1 : 0,
  };
}

function isGhostEaten(win: any, name: string, state: number): boolean {
  const cap = name[0].toUpperCase() + name.slice(1);
  return state === -1 || Boolean(win[`ghost${cap}Eaten`]);
}

export function extractCurrentPacmanFeatures(customWin?: any): PacmanFeatureSample {
  const win = customWin || (typeof window !== "undefined" ? (window as any) : {});

  const px = typeof win.PACMAN_POSITION_X === "number" ? win.PACMAN_POSITION_X : 276;
  const py = typeof win.PACMAN_POSITION_Y === "number" ? win.PACMAN_POSITION_Y : 416;
  const pacTile = pixelToTile(px, py);

  const table = getMazeShortestPathTable(win);
  const maxBfsDist = Math.max(1, table.maxDist);

  // Direction mapping in pacmanCore: 1=Right, 2=Down, 3=Left, 4=Up
  const canMove = (dirCode: number, dx: number, dy: number): number => {
    if (typeof win.canMovePacman === "function") {
      try {
        return win.canMovePacman(dirCode) ? 1 : 0;
      } catch {
        // Fallback to static grid below
      }
    }
    const nxt = stepTileWithTunnel(pacTile.col, pacTile.row, dx, dy);
    if (!nxt) return 0;
    return isWalkableMazeTile(table.grid, nxt.col, nxt.row) ? 1 : 0;
  };

  const can_u = canMove(4, 0, -1);
  const can_d = canMove(2, 0, 1);
  const can_l = canMove(3, -1, 0);
  const can_r = canMove(1, 1, 0);

  // Closest active egg (normal pellet or super pellet) via precomputed BFS shortest path
  const bubblesArray = Array.isArray(win.BUBBLES_ARRAY) ? win.BUBBLES_ARRAY : [];
  let bestEggDist = Infinity;
  let bestEggSide: BfsDirOrNone = "NONE";

  for (let i = 0; i < bubblesArray.length; i++) {
    const b = parseBubbleEntry(bubblesArray[i]);
    if (!b || b.eaten) continue;
    const sp = queryMazeShortestPath(table, pacTile.col, pacTile.row, b.col, b.row);
    if (sp.dist >= 0 && sp.dist < bestEggDist) {
      bestEggDist = sp.dist;
      bestEggSide = sp.firstDir;
    }
  }

  const eggSideOneHot = encodeSideOneHot(bestEggSide);
  const closest_egg_distance = Number.isFinite(bestEggDist)
    ? clampNorm(bestEggDist / maxBfsDist, 0, 1)
    : 1;

  // Compute BFS distance, side wrt Pac-Man, approaching vs away direction, and scared state for each ghost
  const rawGhosts = [
    {
      name: "blinky",
      x: win.GHOST_BLINKY_POSITION_X ?? 276,
      y: win.GHOST_BLINKY_POSITION_Y ?? 204,
      dir: Number(win.GHOST_BLINKY_DIRECTION ?? 1),
      state: Number(win.GHOST_BLINKY_STATE ?? 0),
    },
    {
      name: "pinky",
      x: win.GHOST_PINKY_POSITION_X ?? 276,
      y: win.GHOST_PINKY_POSITION_Y ?? 258,
      dir: Number(win.GHOST_PINKY_DIRECTION ?? 2),
      state: Number(win.GHOST_PINKY_STATE ?? 0),
    },
    {
      name: "inky",
      x: win.GHOST_INKY_POSITION_X ?? 238,
      y: win.GHOST_INKY_POSITION_Y ?? 258,
      dir: Number(win.GHOST_INKY_DIRECTION ?? 3),
      state: Number(win.GHOST_INKY_STATE ?? 0),
    },
    {
      name: "clyde",
      x: win.GHOST_CLYDE_POSITION_X ?? 314,
      y: win.GHOST_CLYDE_POSITION_Y ?? 258,
      dir: Number(win.GHOST_CLYDE_DIRECTION ?? 4),
      state: Number(win.GHOST_CLYDE_STATE ?? 0),
    },
  ];

  const evaluatedGhosts = rawGhosts.map((g) => {
    const gTile = pixelToTile(Number(g.x), Number(g.y));
    const disabled = win.PACMAN_GAME_CONFIG?.ghosts?.[g.name] === false;
    const eaten = disabled || isGhostEaten(win, g.name, g.state);
    const scared = g.state === 1 && !eaten ? 1 : 0;

    const sp = queryMazeShortestPath(table, pacTile.col, pacTile.row, gTile.col, gTile.row);
    const validDist = sp.dist >= 0 ? sp.dist : maxBfsDist;
    // Place eaten eyes returning home after active/scared ghosts so slot 1 is always nearest live ghost
    const sortKey = eaten ? maxBfsDist + 100 + validDist : validDist;

    let direction = 0; // 1 = approaching Pac-Man, 0 = moving away
    if (!eaten && sp.dist >= 0) {
      const delta = DIR_DELTAS[g.dir];
      if (delta) {
        const nxt = stepTileWithTunnel(gTile.col, gTile.row, delta.dx, delta.dy);
        if (nxt && isWalkableMazeTile(table.grid, nxt.col, nxt.row)) {
          const nxtSp = queryMazeShortestPath(table, pacTile.col, pacTile.row, nxt.col, nxt.row);
          if (nxtSp.dist >= 0) {
            direction = nxtSp.dist < sp.dist ? 1 : 0;
          }
        } else {
          // Fallback to heading dot product when inside ghost house
          const dot = delta.dx * (pacTile.col - gTile.col) + delta.dy * (pacTile.row - gTile.row);
          direction = dot > 0 ? 1 : 0;
        }
      }
    }

    const side = eaten ? encodeSideOneHot("NONE") : encodeSideOneHot(sp.firstDir);
    const shortest_distance = eaten ? 1 : clampNorm(validDist / maxBfsDist, 0, 1);

    return {
      sortKey,
      side,
      shortest_distance,
      direction,
      scared,
    };
  });

  evaluatedGhosts.sort((a, b) => a.sortKey - b.sortKey);

  const g1 = evaluatedGhosts[0];
  const g2 = evaluatedGhosts[1];
  const g3 = evaluatedGhosts[2];
  const g4 = evaluatedGhosts[3];

  return {
    can_u,
    can_d,
    can_l,
    can_r,

    closest_egg_side_u: eggSideOneHot.u,
    closest_egg_side_d: eggSideOneHot.d,
    closest_egg_side_l: eggSideOneHot.l,
    closest_egg_side_r: eggSideOneHot.r,
    closest_egg_distance,

    ghost1_side_u: g1.side.u,
    ghost1_side_d: g1.side.d,
    ghost1_side_l: g1.side.l,
    ghost1_side_r: g1.side.r,
    ghost1_shortest_distance: g1.shortest_distance,
    ghost1_direction: g1.direction,
    ghost1_scared: g1.scared,

    ghost2_side_u: g2.side.u,
    ghost2_side_d: g2.side.d,
    ghost2_side_l: g2.side.l,
    ghost2_side_r: g2.side.r,
    ghost2_shortest_distance: g2.shortest_distance,
    ghost2_direction: g2.direction,
    ghost2_scared: g2.scared,

    ghost3_side_u: g3.side.u,
    ghost3_side_d: g3.side.d,
    ghost3_side_l: g3.side.l,
    ghost3_side_r: g3.side.r,
    ghost3_shortest_distance: g3.shortest_distance,
    ghost3_direction: g3.direction,
    ghost3_scared: g3.scared,

    ghost4_side_u: g4.side.u,
    ghost4_side_d: g4.side.d,
    ghost4_side_l: g4.side.l,
    ghost4_side_r: g4.side.r,
    ghost4_shortest_distance: g4.shortest_distance,
    ghost4_direction: g4.direction,
    ghost4_scared: g4.scared,
  };
}

export function pacmanObservationToVector(obs: Record<string, any>): number[] {
  return ORDERED_FEATURE_IDS.map((key) => {
    const val = Number(obs?.[key] ?? 0);
    return Number.isFinite(val) ? val : 0;
  });
}
