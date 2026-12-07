import {
  GRID_COLS,
  GRID_ROWS,
  MAX_EUCLIDEAN_DIST,
  MAX_GRID_COL,
  MAX_GRID_ROW,
  MAX_MANHATTAN_DIST,
  getStaticMazeGrid,
  parseBubbleEntry,
  pixelToTile,
  scanMazeTargets,
  stepTileWithTunnel,
} from "./grid";
import { PACMAN_FEATURES } from "./features";

export {
  GRID_COLS,
  GRID_ROWS,
  PACMAN_FEATURES,
  getStaticMazeGrid,
  parseBubbleEntry,
  pixelToTile,
  scanMazeTargets,
  stepTileWithTunnel,
};

export interface PacmanFeatureSample {
  // A. Pac-Man
  pacman_x: number;
  pacman_y: number;
  pacman_dir_up: number;
  pacman_dir_down: number;
  pacman_dir_left: number;
  pacman_dir_right: number;
  // B. Ghosts (blinky, pinky, inky, clyde)
  blinky_dx: number;
  blinky_dy: number;
  blinky_dir_up: number;
  blinky_dir_down: number;
  blinky_dir_left: number;
  blinky_dir_right: number;
  blinky_distance: number;
  blinky_vulnerable: number;
  blinky_active: number;
  pinky_dx: number;
  pinky_dy: number;
  pinky_dir_up: number;
  pinky_dir_down: number;
  pinky_dir_left: number;
  pinky_dir_right: number;
  pinky_distance: number;
  pinky_vulnerable: number;
  pinky_active: number;
  inky_dx: number;
  inky_dy: number;
  inky_dir_up: number;
  inky_dir_down: number;
  inky_dir_left: number;
  inky_dir_right: number;
  inky_distance: number;
  inky_vulnerable: number;
  inky_active: number;
  clyde_dx: number;
  clyde_dy: number;
  clyde_dir_up: number;
  clyde_dir_down: number;
  clyde_dir_left: number;
  clyde_dir_right: number;
  clyde_distance: number;
  clyde_vulnerable: number;
  clyde_active: number;
  // C. Nearby environment (UP, DOWN, LEFT, RIGHT)
  adj_up_wall: number;
  adj_up_pellet: number;
  adj_up_power_pellet: number;
  adj_up_ghost: number;
  adj_down_wall: number;
  adj_down_pellet: number;
  adj_down_power_pellet: number;
  adj_down_ghost: number;
  adj_left_wall: number;
  adj_left_pellet: number;
  adj_left_power_pellet: number;
  adj_left_ghost: number;
  adj_right_wall: number;
  adj_right_pellet: number;
  adj_right_power_pellet: number;
  adj_right_ghost: number;
  // D. Targets (nearest reachable normal pellet & power pellet)
  target_pellet_dx: number;
  target_pellet_dy: number;
  target_pellet_distance: number;
  target_power_pellet_dx: number;
  target_power_pellet_dy: number;
  target_power_pellet_distance: number;
  // E. Additional game information
  remaining_pellets: number;
  power_mode_active: number;
  power_mode_remaining: number;
  lives_remaining: number;
  current_level: number;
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

function clampNorm(val: number, min: number, max: number): number {
  if (!Number.isFinite(val)) return 0;
  return Number(Math.max(min, Math.min(max, val)).toFixed(5));
}

function readTimerRemain(timer: any): number {
  if (!timer || typeof timer.remain !== "function") return 0;
  try {
    const r = Number(timer.remain());
    return Number.isFinite(r) && r > 0 ? r : 0;
  } catch {
    return 0;
  }
}

export function extractCurrentPacmanFeatures(customWin?: any): PacmanFeatureSample {
  const win = customWin || (typeof window !== "undefined" ? (window as any) : {});

  const px = typeof win.PACMAN_POSITION_X === "number" ? win.PACMAN_POSITION_X : 276;
  const py = typeof win.PACMAN_POSITION_Y === "number" ? win.PACMAN_POSITION_Y : 416;
  const pdir = typeof win.PACMAN_DIRECTION === "number" ? win.PACMAN_DIRECTION : 3;
  const pacTile = pixelToTile(px, py);

  const staticGrid = getStaticMazeGrid(win);
  const bubblesArray = Array.isArray(win.BUBBLES_ARRAY) ? win.BUBBLES_ARRAY : [];
  const scan = scanMazeTargets(staticGrid, pacTile.col, pacTile.row, bubblesArray);

  // Direction mapping in pacmanCore: 1=Right, 2=Down, 3=Left, 4=Up
  const canMove =
    typeof win.canMovePacman === "function"
      ? (dirCode: number) => (win.canMovePacman(dirCode) ? 1 : 0)
      : (_dirCode: number, dx: number, dy: number) => {
          const nxt = stepTileWithTunnel(pacTile.col, pacTile.row, dx, dy);
          if (!nxt) return 0;
          return staticGrid[nxt.row][nxt.col] === 1 ? 0 : 1;
        };

  const ghosts = [
    {
      name: "blinky",
      x: win.GHOST_BLINKY_POSITION_X ?? 276,
      y: win.GHOST_BLINKY_POSITION_Y ?? 204,
      dir: Number(win.GHOST_BLINKY_DIRECTION ?? 1),
      state: Number(win.GHOST_BLINKY_STATE ?? 0),
      timer: win.GHOST_BLINKY_AFFRAID_TIMER,
    },
    {
      name: "pinky",
      x: win.GHOST_PINKY_POSITION_X ?? 276,
      y: win.GHOST_PINKY_POSITION_Y ?? 258,
      dir: Number(win.GHOST_PINKY_DIRECTION ?? 2),
      state: Number(win.GHOST_PINKY_STATE ?? 0),
      timer: win.GHOST_PINKY_AFFRAID_TIMER,
    },
    {
      name: "inky",
      x: win.GHOST_INKY_POSITION_X ?? 238,
      y: win.GHOST_INKY_POSITION_Y ?? 258,
      dir: Number(win.GHOST_INKY_DIRECTION ?? 3),
      state: Number(win.GHOST_INKY_STATE ?? 0),
      timer: win.GHOST_INKY_AFFRAID_TIMER,
    },
    {
      name: "clyde",
      x: win.GHOST_CLYDE_POSITION_X ?? 314,
      y: win.GHOST_CLYDE_POSITION_Y ?? 258,
      dir: Number(win.GHOST_CLYDE_DIRECTION ?? 4),
      state: Number(win.GHOST_CLYDE_STATE ?? 0),
      timer: win.GHOST_CLYDE_AFFRAID_TIMER,
    },
  ];

  const activeGhostTileSet = new Set<string>();
  const ghostFeatures: Record<string, number> = {};
  let powerModeActive = 0;
  let maxAffraidRemaining = 0;
  const maxAffraidDuration = Math.max(1, Number(win.GHOST_AFFRAID_TIME ?? 8500));

  for (const g of ghosts) {
    const gTile = pixelToTile(g.x, g.y);
    const dx = gTile.col - pacTile.col;
    const dy = gTile.row - pacTile.row;
    const isVulnerable = g.state === 1 ? 1 : 0;
    const isActive = g.state === -1 ? 0 : 1;

    if (isActive) {
      activeGhostTileSet.add(`${gTile.col},${gTile.row}`);
    }
    if (isVulnerable) {
      powerModeActive = 1;
      maxAffraidRemaining = Math.max(maxAffraidRemaining, readTimerRemain(g.timer));
    }

    ghostFeatures[`${g.name}_dx`] = clampNorm(dx / MAX_GRID_COL, -1, 1);
    ghostFeatures[`${g.name}_dy`] = clampNorm(dy / MAX_GRID_ROW, -1, 1);
    ghostFeatures[`${g.name}_dir_up`] = g.dir === 4 ? 1 : 0;
    ghostFeatures[`${g.name}_dir_down`] = g.dir === 2 ? 1 : 0;
    ghostFeatures[`${g.name}_dir_left`] = g.dir === 3 ? 1 : 0;
    ghostFeatures[`${g.name}_dir_right`] = g.dir === 1 ? 1 : 0;
    ghostFeatures[`${g.name}_distance`] = clampNorm(Math.hypot(dx, dy) / MAX_EUCLIDEAN_DIST, 0, 1);
    ghostFeatures[`${g.name}_vulnerable`] = isVulnerable;
    ghostFeatures[`${g.name}_active`] = isActive;
  }

  const adjSpecs = [
    { key: "up", dirCode: 4, dx: 0, dy: -1 },
    { key: "down", dirCode: 2, dx: 0, dy: 1 },
    { key: "left", dirCode: 3, dx: -1, dy: 0 },
    { key: "right", dirCode: 1, dx: 1, dy: 0 },
  ];

  const adjFeatures: Record<string, number> = {};
  for (const spec of adjSpecs) {
    const blocked = canMove(spec.dirCode, spec.dx, spec.dy) === 0 ? 1 : 0;
    const nxt = stepTileWithTunnel(pacTile.col, pacTile.row, spec.dx, spec.dy);
    const tileKey = nxt ? `${nxt.col},${nxt.row}` : "";
    const gridBlocked = !nxt || staticGrid[nxt.row][nxt.col] === 1 ? 1 : 0;

    adjFeatures[`adj_${spec.key}_wall`] = blocked || gridBlocked ? 1 : 0;
    adjFeatures[`adj_${spec.key}_pellet`] = tileKey && scan.normalTileSet.has(tileKey) ? 1 : 0;
    adjFeatures[`adj_${spec.key}_power_pellet`] = tileKey && scan.powerTileSet.has(tileKey) ? 1 : 0;
    adjFeatures[`adj_${spec.key}_ghost`] = tileKey && activeGhostTileSet.has(tileKey) ? 1 : 0;
  }

  const deadOrOver = Boolean(win.PACMAN_DEAD || win.GAMEOVER);
  const rawLives = Math.max(0, Number(win.LIFES ?? 0));
  const livesNorm = deadOrOver ? 0 : clampNorm((rawLives + 1) / 3, 0, 1);
  const levelNorm = clampNorm(Math.max(1, Number(win.LEVEL ?? 1)) / 10, 0, 1);

  return {
    // A. Pac-Man
    pacman_x: clampNorm(pacTile.col / MAX_GRID_COL, 0, 1),
    pacman_y: clampNorm(pacTile.row / MAX_GRID_ROW, 0, 1),
    pacman_dir_up: pdir === 4 ? 1 : 0,
    pacman_dir_down: pdir === 2 ? 1 : 0,
    pacman_dir_left: pdir === 3 ? 1 : 0,
    pacman_dir_right: pdir === 1 ? 1 : 0,

    // B. Ghosts
    ...(ghostFeatures as any),

    // C. Nearby Environment
    ...(adjFeatures as any),

    // D. Targets
    target_pellet_dx: scan.nearestPellet
      ? clampNorm(scan.nearestPellet.dx / MAX_GRID_COL, -1, 1)
      : 0,
    target_pellet_dy: scan.nearestPellet
      ? clampNorm(scan.nearestPellet.dy / MAX_GRID_ROW, -1, 1)
      : 0,
    target_pellet_distance: scan.nearestPellet
      ? clampNorm(scan.nearestPellet.manhattanDist / MAX_MANHATTAN_DIST, 0, 1)
      : 1,
    target_power_pellet_dx: scan.nearestPowerPellet
      ? clampNorm(scan.nearestPowerPellet.dx / MAX_GRID_COL, -1, 1)
      : 0,
    target_power_pellet_dy: scan.nearestPowerPellet
      ? clampNorm(scan.nearestPowerPellet.dy / MAX_GRID_ROW, -1, 1)
      : 0,
    target_power_pellet_distance: scan.nearestPowerPellet
      ? clampNorm(scan.nearestPowerPellet.manhattanDist / MAX_MANHATTAN_DIST, 0, 1)
      : 1,

    // E. Additional Game State
    remaining_pellets: clampNorm(scan.normalPelletsRemaining / scan.normalPelletsTotal, 0, 1),
    power_mode_active: powerModeActive,
    power_mode_remaining: powerModeActive ? clampNorm(maxAffraidRemaining / maxAffraidDuration, 0, 1) : 0,
    lives_remaining: livesNorm,
    current_level: levelNorm,
  };
}

export function pacmanObservationToVector(obs: Record<string, any>): number[] {
  return ORDERED_FEATURE_IDS.map((key) => {
    const val = Number(obs?.[key] ?? 0);
    return Number.isFinite(val) ? val : 0;
  });
}
