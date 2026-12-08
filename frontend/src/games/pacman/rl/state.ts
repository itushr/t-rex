import {
  extractCurrentPacmanFeatures,
  getStaticMazeGrid,
  pacmanObservationToVector,
  pixelToTile,
  scanMazeTargets,
  type PacmanFeatureSample,
} from "../recorder";

export type GhostDistBucket = "safe" | "near" | "danger";
export type GhostDirBucket = "none" | "up" | "down" | "left" | "right";
export type FoodDirBucket = "up" | "down" | "left" | "right";
export type FoodDistBucket = "adjacent" | "near" | "far";

export interface PacmanRLState {
  legal_up: boolean;
  legal_down: boolean;
  legal_left: boolean;
  legal_right: boolean;
  ghost_dist: GhostDistBucket;
  ghost_dir: GhostDirBucket;
  food_dir: FoodDirBucket;
  food_dist: FoodDistBucket;
  // Raw coordinates & metrics for exact event/reward computation
  px: number;
  py: number;
  col: number;
  row: number;
  normal_pellets_remaining: number;
  power_pellets_remaining: number;
  pellets_remaining: number;
  active_normal_keys: string[];
  active_power_keys: string[];
  nearest_pellet_bfs_dist: number;
  nearest_pellet_key: string | null;
  nearest_danger_ghost_dist: number;
  nearest_vuln_ghost_dist: number;
  ghost_states: number[];
  lives_raw: number;
  level_raw: number;
  is_dead: boolean;
  is_level_complete: boolean;
  food_dist_raw: number;
  ghost_dist_raw: number;
  recorder: PacmanFeatureSample;
}

export function extractPacmanRLState(customWin?: any): PacmanRLState {
  const win = customWin || (typeof window !== "undefined" ? (window as any) : {});

  const px = typeof win.PACMAN_POSITION_X === "number" ? win.PACMAN_POSITION_X : 276;
  const py = typeof win.PACMAN_POSITION_Y === "number" ? win.PACMAN_POSITION_Y : 416;
  const pacTile = pixelToTile(px, py);

  const staticGrid = getStaticMazeGrid(win);
  const bubblesArray = Array.isArray(win.BUBBLES_ARRAY) ? win.BUBBLES_ARRAY : [];
  const scan = scanMazeTargets(staticGrid, pacTile.col, pacTile.row, bubblesArray);
  const recorder = extractCurrentPacmanFeatures(win);

  const legal_up = recorder.adj_up_wall === 0;
  const legal_down = recorder.adj_down_wall === 0;
  const legal_left = recorder.adj_left_wall === 0;
  const legal_right = recorder.adj_right_wall === 0;

  const ghostList = [
    {
      x: win.GHOST_BLINKY_POSITION_X ?? 276,
      y: win.GHOST_BLINKY_POSITION_Y ?? 204,
      state: Number(win.GHOST_BLINKY_STATE ?? 0),
    },
    {
      x: win.GHOST_PINKY_POSITION_X ?? 276,
      y: win.GHOST_PINKY_POSITION_Y ?? 258,
      state: Number(win.GHOST_PINKY_STATE ?? 0),
    },
    {
      x: win.GHOST_INKY_POSITION_X ?? 238,
      y: win.GHOST_INKY_POSITION_Y ?? 258,
      state: Number(win.GHOST_INKY_STATE ?? 0),
    },
    {
      x: win.GHOST_CLYDE_POSITION_X ?? 314,
      y: win.GHOST_CLYDE_POSITION_Y ?? 258,
      state: Number(win.GHOST_CLYDE_STATE ?? 0),
    },
  ];

  let minDangerDist = Infinity;
  let minVulnDist = Infinity;
  let ghostDx = 0;
  let ghostDy = 0;

  for (const g of ghostList) {
    const gTile = pixelToTile(g.x, g.y);
    const dx = gTile.col - pacTile.col;
    const dy = gTile.row - pacTile.row;
    const dist = Math.hypot(dx, dy);

    if (g.state === 0) {
      if (dist < minDangerDist) {
        minDangerDist = dist;
        ghostDx = dx;
        ghostDy = dy;
      }
    } else if (g.state === 1) {
      if (dist < minVulnDist) {
        minVulnDist = dist;
      }
    }
  }

  let ghost_dist: GhostDistBucket = "safe";
  let ghost_dir: GhostDirBucket = "none";

  if (minDangerDist <= 3.0) {
    ghost_dist = "danger";
  } else if (minDangerDist <= 6.0) {
    ghost_dist = "near";
  }

  if (ghost_dist !== "safe") {
    if (Math.abs(ghostDx) >= Math.abs(ghostDy)) {
      ghost_dir = ghostDx > 0 ? "right" : "left";
    } else {
      ghost_dir = ghostDy > 0 ? "down" : "up";
    }
  }

  const target = scan.nearestPellet || scan.nearestPowerPellet;
  let food_dir: FoodDirBucket = "up";
  let food_dist: FoodDistBucket = "far";
  const foodDx = target?.dx ?? 0;
  const foodDy = target?.dy ?? 0;
  const targetBfs = target?.bfsDist ?? Infinity;

  if (target) {
    if (Math.abs(foodDx) >= Math.abs(foodDy)) {
      food_dir = foodDx >= 0 ? "right" : "left";
    } else {
      food_dir = foodDy >= 0 ? "down" : "up";
    }
    if (targetBfs <= 2) food_dist = "adjacent";
    else if (targetBfs <= 7) food_dist = "near";
  }

  const levelRaw = Math.max(1, Number(win.LEVEL ?? 1));
  const livesRaw = Number(win.LIFES ?? 0);
  const totalPelletsLeft = scan.normalPelletsRemaining + scan.powerPelletsRemaining;
  const isDead = Boolean(win.PACMAN_DEAD || win.GAMEOVER);
  const levelCompleting =
    Boolean(win.LEVEL_NEXT_TIMER !== undefined && win.LEVEL_NEXT_TIMER !== -1) ||
    (bubblesArray.length > 0 && totalPelletsLeft === 0 && !win.GAMEOVER);

  return {
    legal_up,
    legal_down,
    legal_left,
    legal_right,
    ghost_dist,
    ghost_dir,
    food_dir,
    food_dist,
    px,
    py,
    col: pacTile.col,
    row: pacTile.row,
    normal_pellets_remaining: scan.normalPelletsRemaining,
    power_pellets_remaining: scan.powerPelletsRemaining,
    pellets_remaining: totalPelletsLeft,
    active_normal_keys: scan.activeNormalKeys,
    active_power_keys: scan.activePowerKeys,
    nearest_pellet_bfs_dist: scan.nearestPellet ? scan.nearestPellet.bfsDist : -1,
    nearest_pellet_key: scan.nearestPellet ? scan.nearestPellet.key : null,
    nearest_danger_ghost_dist: minDangerDist,
    nearest_vuln_ghost_dist: minVulnDist,
    ghost_states: ghostList.map((g) => g.state),
    lives_raw: livesRaw,
    level_raw: levelRaw,
    is_dead: isDead,
    is_level_complete: levelCompleting,
    food_dist_raw: scan.nearestPellet ? scan.nearestPellet.bfsDist : 999,
    ghost_dist_raw: Number.isFinite(minDangerDist) ? minDangerDist : 999,
    recorder,
  };
}

export function pacmanStateToFeatureVector(stateOrObs: any, featureOrder?: string[]): number[] {
  const obs =
    stateOrObs && typeof stateOrObs === "object" && "recorder" in stateOrObs
      ? (stateOrObs as PacmanRLState).recorder
      : stateOrObs || {};
  if (Array.isArray(featureOrder) && featureOrder.length > 0) {
    return featureOrder.map((k) => {
      const v = Number((obs as Record<string, any>)[k] ?? 0);
      return Number.isFinite(v) ? v : 0;
    });
  }
  return pacmanObservationToVector(obs);
}

export function serializePacmanState(state: PacmanRLState): string {
  const moves =
    [
      state.legal_up ? "U" : "",
      state.legal_down ? "D" : "",
      state.legal_left ? "L" : "",
      state.legal_right ? "R" : "",
    ]
      .filter(Boolean)
      .join("") || "NONE";

  return `${moves}|${state.ghost_dist}|${state.ghost_dir}|${state.food_dir}|${state.food_dist}`;
}
