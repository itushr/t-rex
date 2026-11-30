import { pixelToTile } from "../recorder/grid";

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
  // Raw metrics for reward shaping
  food_dist_raw: number;
  ghost_dist_raw: number;
}

export function extractPacmanRLState(customWin?: any): PacmanRLState {
  const win = customWin || (typeof window !== "undefined" ? (window as any) : {});

  const px = typeof win.PACMAN_POSITION_X === "number" ? win.PACMAN_POSITION_X : 276;
  const py = typeof win.PACMAN_POSITION_Y === "number" ? win.PACMAN_POSITION_Y : 416;
  const pacTile = pixelToTile(px, py);

  // 1. Legal movement directions (1=Right, 2=Down, 3=Left, 4=Up)
  const canMove = typeof win.canMovePacman === "function"
    ? (dir: number) => Boolean(win.canMovePacman(dir))
    : () => true;

  const legal_right = canMove(1);
  const legal_down = canMove(2);
  const legal_left = canMove(3);
  const legal_up = canMove(4);

  // 2. Dangerous ghosts (state === 0)
  const ghostList = [
    { x: win.GHOST_BLINKY_POSITION_X ?? 276, y: win.GHOST_BLINKY_POSITION_Y ?? 204, state: win.GHOST_BLINKY_STATE ?? 0 },
    { x: win.GHOST_PINKY_POSITION_X ?? 276, y: win.GHOST_PINKY_POSITION_Y ?? 258, state: win.GHOST_PINKY_STATE ?? 0 },
    { x: win.GHOST_INKY_POSITION_X ?? 238, y: win.GHOST_INKY_POSITION_Y ?? 258, state: win.GHOST_INKY_STATE ?? 0 },
    { x: win.GHOST_CLYDE_POSITION_X ?? 314, y: win.GHOST_CLYDE_POSITION_Y ?? 258, state: win.GHOST_CLYDE_STATE ?? 0 },
  ];

  let minGhostDist = 999;
  let ghostDx = 0;
  let ghostDy = 0;

  for (const g of ghostList) {
    if (g.state === 0) {
      // only dangerous ghosts
      const gTile = pixelToTile(g.x, g.y);
      const dx = gTile.col - pacTile.col;
      const dy = gTile.row - pacTile.row;
      const dist = Math.hypot(dx, dy);
      if (dist < minGhostDist) {
        minGhostDist = dist;
        ghostDx = dx;
        ghostDy = dy;
      }
    }
  }

  let ghost_dist: GhostDistBucket = "safe";
  let ghost_dir: GhostDirBucket = "none";

  if (minGhostDist <= 2.5) {
    ghost_dist = "danger";
  } else if (minGhostDist <= 6.0) {
    ghost_dist = "near";
  }

  if (ghost_dist !== "safe") {
    if (Math.abs(ghostDx) >= Math.abs(ghostDy)) {
      ghost_dir = ghostDx > 0 ? "right" : "left";
    } else {
      ghost_dir = ghostDy > 0 ? "down" : "up";
    }
  }

  // 3. Closest food / pellet
  const bubblesArray = Array.isArray(win.BUBBLES_ARRAY) ? win.BUBBLES_ARRAY : [];
  let minFoodDist = 999;
  let foodDx = 0;
  let foodDy = 0;

  for (const b of bubblesArray) {
    if (typeof b !== "string") continue;
    const parts = b.split(",");
    if (parts.length >= 4 && parts[3] === "0") {
      const bx = Number(parts[0]);
      const by = Number(parts[1]);
      const bTile = pixelToTile(bx, by);
      const dx = bTile.col - pacTile.col;
      const dy = bTile.row - pacTile.row;
      const dist = Math.hypot(dx, dy);
      if (dist < minFoodDist) {
        minFoodDist = dist;
        foodDx = dx;
        foodDy = dy;
      }
    }
  }

  let food_dir: FoodDirBucket = "right";
  if (minFoodDist < 900) {
    if (Math.abs(foodDx) >= Math.abs(foodDy)) {
      food_dir = foodDx >= 0 ? "right" : "left";
    } else {
      food_dir = foodDy >= 0 ? "down" : "up";
    }
  }

  let food_dist: FoodDistBucket = "far";
  if (minFoodDist <= 1.5) {
    food_dist = "adjacent";
  } else if (minFoodDist <= 4.5) {
    food_dist = "near";
  }

  return {
    legal_up,
    legal_down,
    legal_left,
    legal_right,
    ghost_dist,
    ghost_dir,
    food_dir,
    food_dist,
    food_dist_raw: minFoodDist === 999 ? 20 : minFoodDist,
    ghost_dist_raw: minGhostDist === 999 ? 20 : minGhostDist,
  };
}

export function serializePacmanState(s: PacmanRLState): string {
  const u = s.legal_up ? "1" : "0";
  const d = s.legal_down ? "1" : "0";
  const l = s.legal_left ? "1" : "0";
  const r = s.legal_right ? "1" : "0";
  return `M:${u}${d}${l}${r}|G:${s.ghost_dist}-${s.ghost_dir}|F:${s.food_dist}-${s.food_dir}`;
}
