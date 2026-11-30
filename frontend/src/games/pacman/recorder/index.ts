import { extractPacmanGrid, pixelToTile, GRID_COLS, GRID_ROWS } from "./grid";
import { PACMAN_FEATURES } from "./features";

export { extractPacmanGrid, pixelToTile, PACMAN_FEATURES, GRID_COLS, GRID_ROWS };

export interface PacmanFeatureSample {
  pacman_tile_x: number;
  pacman_tile_y: number;
  pacman_dir: number;
  can_move_up: number;
  can_move_down: number;
  can_move_left: number;
  can_move_right: number;
  tile_up_type: number;
  tile_down_type: number;
  tile_left_type: number;
  tile_right_type: number;
  closest_ghost_dist: number;
  closest_ghost_state: number;
  closest_ghost_dx: number;
  closest_ghost_dy: number;
  blinky_dist: number;
  pinky_dist: number;
  inky_dist: number;
  clyde_dist: number;
  nearest_egg_dist: number;
  nearest_egg_dx: number;
  nearest_egg_dy: number;
  nearest_energizer_dist: number;
  pellets_remaining: number;
  pacman_x: number;
  pacman_y: number;
}

export function extractCurrentPacmanFeatures(customWin?: any): PacmanFeatureSample {
  const win = customWin || (typeof window !== "undefined" ? (window as any) : {});

  const px = typeof win.PACMAN_POSITION_X === "number" ? win.PACMAN_POSITION_X : 276;
  const py = typeof win.PACMAN_POSITION_Y === "number" ? win.PACMAN_POSITION_Y : 416;
  const pdir = typeof win.PACMAN_DIRECTION === "number" ? win.PACMAN_DIRECTION : 3;

  const pacTile = pixelToTile(px, py);
  const grid = extractPacmanGrid(win);

  // Legal actions (1=Right, 2=Down, 3=Left, 4=Up)
  const canMove = typeof win.canMovePacman === "function"
    ? (dir: number) => (win.canMovePacman(dir) ? 1 : 0)
    : (dir: number) => {
        let testCol = pacTile.col;
        let testRow = pacTile.row;
        if (dir === 1) testCol += 1;
        else if (dir === 2) testRow += 1;
        else if (dir === 3) testCol -= 1;
        else if (dir === 4) testRow -= 1;
        if (testRow < 0 || testRow >= GRID_ROWS || testCol < 0 || testCol >= GRID_COLS) return 0;
        return grid[testRow][testCol] === 1 ? 0 : 1;
      };

  const canRight = canMove(1);
  const canDown = canMove(2);
  const canLeft = canMove(3);
  const canUp = canMove(4);

  // Local tile types
  const getTile = (c: number, r: number) => {
    if (r < 0 || r >= GRID_ROWS || c < 0 || c >= GRID_COLS) return 1; // outside = wall
    return grid[r][c];
  };

  const tileUp = getTile(pacTile.col, pacTile.row - 1);
  const tileDown = getTile(pacTile.col, pacTile.row + 1);
  const tileLeft = getTile(pacTile.col - 1, pacTile.row);
  const tileRight = getTile(pacTile.col + 1, pacTile.row);

  // Ghosts
  const ghostList = [
    { name: "blinky", x: win.GHOST_BLINKY_POSITION_X ?? 276, y: win.GHOST_BLINKY_POSITION_Y ?? 204, state: win.GHOST_BLINKY_STATE ?? 0 },
    { name: "pinky", x: win.GHOST_PINKY_POSITION_X ?? 276, y: win.GHOST_PINKY_POSITION_Y ?? 258, state: win.GHOST_PINKY_STATE ?? 0 },
    { name: "inky", x: win.GHOST_INKY_POSITION_X ?? 238, y: win.GHOST_INKY_POSITION_Y ?? 258, state: win.GHOST_INKY_STATE ?? 0 },
    { name: "clyde", x: win.GHOST_CLYDE_POSITION_X ?? 314, y: win.GHOST_CLYDE_POSITION_Y ?? 258, state: win.GHOST_CLYDE_STATE ?? 0 },
  ];

  let closestDist = 999;
  let closestState = 0;
  let closestDx = 0;
  let closestDy = 0;
  const dists: Record<string, number> = {};

  for (const g of ghostList) {
    const gTile = pixelToTile(g.x, g.y);
    const dx = gTile.col - pacTile.col;
    const dy = gTile.row - pacTile.row;
    const dist = Math.hypot(dx, dy);
    dists[g.name] = Number(dist.toFixed(2));
    if (dist < closestDist) {
      closestDist = dist;
      closestState = g.state;
      closestDx = dx;
      closestDy = dy;
    }
  }

  // Collectibles (eggs & energizers)
  const bubblesArray = Array.isArray(win.BUBBLES_ARRAY) ? win.BUBBLES_ARRAY : [];
  let nearestEggDist = 999;
  let nearestEggDx = 0;
  let nearestEggDy = 0;
  let nearestEnergizerDist = 999;
  let pelletsRemaining = 0;

  for (const b of bubblesArray) {
    if (typeof b !== "string") continue;
    const parts = b.split(",");
    if (parts.length >= 4 && parts[3] === "0") {
      pelletsRemaining++;
      const bx = Number(parts[0]);
      const by = Number(parts[1]);
      const bTile = pixelToTile(bx, by);
      const dx = bTile.col - pacTile.col;
      const dy = bTile.row - pacTile.row;
      const dist = Math.hypot(dx, dy);

      if (parts[2] === "s") {
        if (dist < nearestEnergizerDist) {
          nearestEnergizerDist = dist;
        }
      } else {
        if (dist < nearestEggDist) {
          nearestEggDist = dist;
          nearestEggDx = dx;
          nearestEggDy = dy;
        }
      }
    }
  }

  return {
    pacman_tile_x: pacTile.col,
    pacman_tile_y: pacTile.row,
    pacman_dir: pdir,
    can_move_up: canUp,
    can_move_down: canDown,
    can_move_left: canLeft,
    can_move_right: canRight,
    tile_up_type: tileUp,
    tile_down_type: tileDown,
    tile_left_type: tileLeft,
    tile_right_type: tileRight,
    closest_ghost_dist: Number(closestDist.toFixed(2)),
    closest_ghost_state: closestState,
    closest_ghost_dx: closestDx,
    closest_ghost_dy: closestDy,
    blinky_dist: dists.blinky ?? 999,
    pinky_dist: dists.pinky ?? 999,
    inky_dist: dists.inky ?? 999,
    clyde_dist: dists.clyde ?? 999,
    nearest_egg_dist: nearestEggDist === 999 ? -1 : Number(nearestEggDist.toFixed(2)),
    nearest_egg_dx: nearestEggDx,
    nearest_egg_dy: nearestEggDy,
    nearest_energizer_dist: nearestEnergizerDist === 999 ? -1 : Number(nearestEnergizerDist.toFixed(2)),
    pellets_remaining: pelletsRemaining,
    pacman_x: px,
    pacman_y: py,
  };
}
