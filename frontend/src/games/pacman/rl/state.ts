import { extractCurrentPacmanFeatures, pacmanObservationToVector } from "../recorder";
import {
  BfsDir,
  BfsDirOrNone,
  GRID_COLS,
  GRID_ROWS,
  getMazeShortestPathTable,
  isWalkableMazeTile,
  parseBubbleEntry,
  pixelToTile,
  queryMazeShortestPath,
  tileToPixel,
} from "../recorder/grid";

export type GhostDistBin = "critical" | "near" | "safe";

export interface PacmanRLState {
  // Core 5 discrete state features for Q-learning
  wall_mask: string;
  nearest_food_dir: BfsDir;
  nearest_ghost_dir: BfsDirOrNone;
  nearest_ghost_dist: GhostDistBin;
  ghost_scared: 0 | 1;

  // Legal move flags for action masking
  legal_up: boolean;
  legal_down: boolean;
  legal_left: boolean;
  legal_right: boolean;

  // Tile / center / junction tracking for shouldStep & reward shaping
  px: number;
  py: number;
  col: number;
  row: number;
  at_tile_center: boolean;
  at_junction: boolean;
  nearest_lethal_ghost_bfs: number;
  nearest_scared_ghost_bfs: number;
  closest_egg_bfs: number;

  // Delta reward tracking
  active_normal_keys: Set<string>;
  active_power_keys: Set<string>;
  ghost_states: number[];
  lives_raw: number;
  level_raw: number;
  is_dead: boolean;
  is_level_complete: boolean;

  // Lazy DQN feature source (avoids extracting 69 features on every 15ms poll)
  _win?: any;
  recorder?: any;
}

const THREAT_RADIUS_TILES = 6;
const CRITICAL_DIST_TILES = 2;
const NEAR_DIST_TILES = 5;
const GHOST_NAMES = ["blinky", "pinky", "inky", "clyde"] as const;
const TILE_CENTER_TOLERANCE_PX = 3.0;
const DIR_TO_CODE: Record<BfsDir, number> = { UP: 0, DOWN: 1, LEFT: 2, RIGHT: 3 };
const CANONICAL_DIRS: BfsDir[] = ["UP", "DOWN", "LEFT", "RIGHT"];

function getCanMove(win: any, dirCode: 1 | 2 | 3 | 4, fallbackCol: number, fallbackRow: number): boolean {
  if (typeof win.canMovePacman === "function") {
    try {
      return Boolean(win.canMovePacman(dirCode));
    } catch {
      // fall back to static grid check
    }
  }
  const table = getMazeShortestPathTable(win);
  if (dirCode === 4) return isWalkableMazeTile(table.grid, fallbackCol, fallbackRow - 1);
  if (dirCode === 2) return isWalkableMazeTile(table.grid, fallbackCol, fallbackRow + 1);
  if (dirCode === 3) return isWalkableMazeTile(table.grid, (fallbackCol - 1 + GRID_COLS) % GRID_COLS, fallbackRow);
  return isWalkableMazeTile(table.grid, (fallbackCol + 1) % GRID_COLS, fallbackRow);
}

function isGhostEatenState(win: any, name: string): boolean {
  const cap = name[0].toUpperCase() + name.slice(1);
  return Number(win[`GHOST_${name.toUpperCase()}_STATE`] || 0) === -1 || Boolean(win[`ghost${cap}Eaten`]);
}

export function extractPacmanRLState(customWin?: any): PacmanRLState {
  const win = customWin || (typeof window !== "undefined" ? (window as any) : null);
  if (!win) {
    return {
      wall_mask: "1111",
      nearest_food_dir: "LEFT",
      nearest_ghost_dir: "NONE",
      nearest_ghost_dist: "safe",
      ghost_scared: 0,
      legal_up: false,
      legal_down: false,
      legal_left: false,
      legal_right: false,
      px: 0,
      py: 0,
      col: 14,
      row: 23,
      at_tile_center: false,
      at_junction: false,
      nearest_lethal_ghost_bfs: 999,
      nearest_scared_ghost_bfs: 999,
      closest_egg_bfs: 999,
      active_normal_keys: new Set(),
      active_power_keys: new Set(),
      ghost_states: [0, 0, 0, 0],
      lives_raw: 3,
      level_raw: 1,
      is_dead: false,
      is_level_complete: false,
    };
  }

  const px = Number(win.PACMAN_POSITION_X || 276);
  const py = Number(win.PACMAN_POSITION_Y || 416);
  const pacTile = pixelToTile(px, py);
  const col = Math.max(0, Math.min(GRID_COLS - 1, pacTile.col));
  const row = Math.max(0, Math.min(GRID_ROWS - 1, pacTile.row));

  const table = getMazeShortestPathTable(win);
  const grid = table.grid;

  const gridOpenUp = isWalkableMazeTile(grid, col, row - 1);
  const gridOpenDown = isWalkableMazeTile(grid, col, row + 1);
  const gridOpenLeft = isWalkableMazeTile(grid, (col - 1 + GRID_COLS) % GRID_COLS, row);
  const gridOpenRight = isWalkableMazeTile(grid, (col + 1) % GRID_COLS, row);

  const canUp = getCanMove(win, 4, col, row);
  const canDown = getCanMove(win, 2, col, row);
  const canLeft = getCanMove(win, 3, col, row);
  const canRight = getCanMove(win, 1, col, row);

  // Align junction check with actual engine turn windows so wall_mask & legal turns agree at intersections
  const canOpenCount = (canUp ? 1 : 0) + (canDown ? 1 : 0) + (canLeft ? 1 : 0) + (canRight ? 1 : 0);
  const perpMatchesGrid =
    canUp === gridOpenUp && canDown === gridOpenDown && canLeft === gridOpenLeft && canRight === gridOpenRight;
  const center = tileToPixel(col, row);
  const at_tile_center =
    Math.abs(px - center.x) <= TILE_CENTER_TOLERANCE_PX && Math.abs(py - center.y) <= TILE_CENTER_TOLERANCE_PX;
  const at_junction = perpMatchesGrid && canOpenCount >= 3;

  const wall_mask = `${canUp ? "0" : "1"}${canDown ? "0" : "1"}${canLeft ? "0" : "1"}${canRight ? "0" : "1"}`;

  // Active pellets & power capsules
  const active_normal_keys = new Set<string>();
  const active_power_keys = new Set<string>();
  let nearest_food_dir: BfsDir | null = null;
  let bestFoodDist = Infinity;

  const bubbles: unknown[] = Array.isArray(win.BUBBLES_ARRAY) ? win.BUBBLES_ARRAY : [];
  for (let i = 0; i < bubbles.length; i++) {
    const parsed = parseBubbleEntry(bubbles[i]);
    if (!parsed || parsed.eaten) continue;

    if (parsed.isSuper) {
      active_power_keys.add(parsed.key);
    } else {
      active_normal_keys.add(parsed.key);
    }

    const sp = queryMazeShortestPath(table, col, row, parsed.col, parsed.row);
    if (sp.dist >= 0 && sp.dist < bestFoodDist) {
      bestFoodDist = sp.dist;
      if (sp.firstDir !== "NONE") {
        nearest_food_dir = sp.firstDir;
      }
    }
  }

  // Fallback to first legal move if Pac-Man is mid-tunnel or board is nearly clear
  if (!nearest_food_dir) {
    const fallbackFlags: Record<BfsDir, boolean> = {
      UP: canUp,
      DOWN: canDown,
      LEFT: canLeft,
      RIGHT: canRight,
    };
    nearest_food_dir = CANONICAL_DIRS.find((d) => fallbackFlags[d]) ?? "LEFT";
  }

  // Ghosts: find nearest active/scared ghost along BFS shortest maze paths
  const ghost_states: number[] = [0, 0, 0, 0];
  let nearestGhostBfs = Infinity;
  let nearestGhostDir: BfsDirOrNone = "NONE";
  let nearestGhostScared: 0 | 1 = 0;
  let nearest_lethal_ghost_bfs = 999;
  let nearest_scared_ghost_bfs = 999;

  for (let i = 0; i < GHOST_NAMES.length; i++) {
    const name = GHOST_NAMES[i];
    if (win.PACMAN_GAME_CONFIG?.ghosts?.[name] === false) {
      ghost_states[i] = -1;
      continue;
    }
    const upper = name.toUpperCase();
    const state = Number(win[`GHOST_${upper}_STATE`] || 0);
    ghost_states[i] = state;

    if (state === -1 || isGhostEatenState(win, name)) continue;

    const gx = Number(win[`GHOST_${upper}_POSITION_X`] || 0);
    const gy = Number(win[`GHOST_${upper}_POSITION_Y`] || 0);
    const gt = pixelToTile(gx, gy);
    const sp = queryMazeShortestPath(table, col, row, gt.col, gt.row);
    if (sp.dist < 0) continue;

    if (state === 0 && sp.dist < nearest_lethal_ghost_bfs) {
      nearest_lethal_ghost_bfs = sp.dist;
    }
    if (state === 1 && sp.dist < nearest_scared_ghost_bfs) {
      nearest_scared_ghost_bfs = sp.dist;
    }

    if (sp.dist < nearestGhostBfs) {
      nearestGhostBfs = sp.dist;
      nearestGhostDir = sp.firstDir;
      nearestGhostScared = state === 1 ? 1 : 0;
    }
  }

  const nearest_ghost_dist: GhostDistBin =
    nearestGhostBfs <= CRITICAL_DIST_TILES
      ? "critical"
      : nearestGhostBfs <= NEAR_DIST_TILES
        ? "near"
        : "safe";
  const nearest_ghost_dir: BfsDirOrNone =
    nearestGhostBfs < THREAT_RADIUS_TILES ? nearestGhostDir : "NONE";

  const is_level_complete =
    bubbles.length > 0 && active_normal_keys.size === 0 && active_power_keys.size === 0;

  return {
    wall_mask,
    nearest_food_dir,
    nearest_ghost_dir,
    nearest_ghost_dist,
    ghost_scared: nearestGhostBfs < THREAT_RADIUS_TILES ? nearestGhostScared : 0,
    legal_up: canUp,
    legal_down: canDown,
    legal_left: canLeft,
    legal_right: canRight,
    px,
    py,
    col,
    row,
    at_tile_center,
    at_junction,
    nearest_lethal_ghost_bfs,
    nearest_scared_ghost_bfs,
    closest_egg_bfs: Number.isFinite(bestFoodDist) ? bestFoodDist : 999,
    active_normal_keys,
    active_power_keys,
    ghost_states,
    lives_raw: Number(win.LIFES ?? 3),
    level_raw: Number(win.LEVEL ?? 1),
    is_dead: Boolean(win.PACMAN_DEAD || win.GAMEOVER),
    is_level_complete,
    _win: win,
  };
}

export function serializePacmanState(state: PacmanRLState): string {
  return `${state.wall_mask}|${state.nearest_food_dir}|${state.nearest_ghost_dir}|${state.nearest_ghost_dist}|${state.ghost_scared}`;
}

export function pacmanStateToFeatureVector(stateOrObs: any, featureOrder?: string[]): number[] {
  if (!stateOrObs || typeof stateOrObs !== "object") return [];

  let obs = stateOrObs.recorder;
  if (!obs) {
    obs = stateOrObs._win ? extractCurrentPacmanFeatures(stateOrObs._win) : stateOrObs;
    if (stateOrObs._win) stateOrObs.recorder = obs;
  }

  if (featureOrder && featureOrder.length > 0) {
    return featureOrder.map((key) => {
      const val = Number(obs?.[key] ?? 0);
      return Number.isFinite(val) ? val : 0;
    });
  }
  return pacmanObservationToVector(obs);
}

export function getBfsDirIndex(dir: BfsDir): number {
  return DIR_TO_CODE[dir];
}
