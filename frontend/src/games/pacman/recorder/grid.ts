/**
 * Grid-based spatial representation of the Pac-Man maze.
 * The board is quantized into a 28 x 31 tile grid (standard Pac-Man maze dimensions).
 * 
 * Tile codes:
 * 0 = nothing (walkable empty corridor)
 * 1 = wall
 * 2 = egg (normal pellet)
 * 3 = corner dot (energizer / super bubble)
 * 4 = pinky
 * 5 = blinky
 * 6 = inky
 * 7 = me (Pac-Man)
 * 8 = blue turned ghost (frightened)
 * 9 = clyde
 * 10 = eyes returning to house
 */

export const GRID_COLS = 28;
export const GRID_ROWS = 31;

export function pixelToTile(x: number, y: number): { col: number; row: number } {
  const col = Math.max(0, Math.min(GRID_COLS - 1, Math.round((x - 30) / 18.0) + 1));
  const row = Math.max(0, Math.min(GRID_ROWS - 1, Math.round((y - 26) / 16.5) + 1));
  return { col, row };
}

export function tileToPixel(col: number, row: number): { x: number; y: number } {
  const x = 30 + (col - 1) * 18.0;
  const y = 26 + (row - 1) * 16.5;
  return { x, y };
}

// Pre-computed static wall matrix (1 = wall, 0 = walkable path)
let cachedStaticMaze: number[][] | null = null;

export function getStaticMazeGrid(): number[][] {
  if (cachedStaticMaze) return cachedStaticMaze.map((row) => [...row]);

  const win = typeof window !== "undefined" ? (window as any) : null;
  const rawPaths: string[] = Array.isArray(win?.PATHS) ? win.PATHS : [];

  const parsedPaths: Array<{ x1: number; y1: number; x2: number; y2: number }> = [];
  for (const p of rawPaths) {
    const parts = String(p).split("-");
    if (parts.length === 2) {
      const [x1, y1] = parts[0].split(",").map(Number);
      const [x2, y2] = parts[1].split(",").map(Number);
      if (!isNaN(x1) && !isNaN(y1) && !isNaN(x2) && !isNaN(y2)) {
        parsedPaths.push({
          x1: Math.min(x1, x2),
          y1: Math.min(y1, y2),
          x2: Math.max(x1, x2),
          y2: Math.max(y1, y2),
        });
      }
    }
  }

  const grid: number[][] = [];
  for (let r = 0; r < GRID_ROWS; r++) {
    const row: number[] = [];
    for (let c = 0; c < GRID_COLS; c++) {
      const { x, y } = tileToPixel(c, r);
      // Tolerance check against corridor line segments
      const inCorridor = parsedPaths.length > 0
        ? parsedPaths.some((p) => x >= p.x1 - 8 && x <= p.x2 + 8 && y >= p.y1 - 8 && y <= p.y2 + 8)
        : (c > 0 && c < GRID_COLS - 1 && r > 0 && r < GRID_ROWS - 1);
      row.push(inCorridor ? 0 : 1);
    }
    grid.push(row);
  }

  // Ensure side tunnels (row 15) are open
  grid[15][0] = 0;
  grid[15][GRID_COLS - 1] = 0;

  if (parsedPaths.length > 0) {
    cachedStaticMaze = grid;
  }
  return grid.map((r) => [...r]);
}

export function extractPacmanGrid(customWin?: any): number[][] {
  const win = customWin || (typeof window !== "undefined" ? (window as any) : null);
  const grid = getStaticMazeGrid();

  if (!win) return grid;

  // 1. Overlay active Pellets (2 = egg, 3 = corner dot)
  const bubblesArray = Array.isArray(win.BUBBLES_ARRAY) ? win.BUBBLES_ARRAY : [];
  for (const b of bubblesArray) {
    // Format: "x,y,type,eaten" where type='b' (egg) or 's' (corner dot), eaten='0' or '1'
    if (typeof b !== "string") continue;
    const parts = b.split(",");
    if (parts.length >= 4) {
      const bx = Number(parts[0]);
      const by = Number(parts[1]);
      const type = parts[2];
      const eaten = parts[3];
      if (eaten === "0") {
        const { col, row } = pixelToTile(bx, by);
        if (row >= 0 && row < GRID_ROWS && col >= 0 && col < GRID_COLS) {
          if (grid[row][col] !== 1) {
            grid[row][col] = type === "s" ? 3 : 2;
          }
        }
      }
    }
  }

  // 2. Overlay Ghosts (4=pinky, 5=blinky, 6=inky, 9=clyde, 8=frightened, 10=eyes)
  const ghostList = [
    { name: "pinky", x: win.GHOST_PINKY_POSITION_X, y: win.GHOST_PINKY_POSITION_Y, state: win.GHOST_PINKY_STATE, id: 4 },
    { name: "blinky", x: win.GHOST_BLINKY_POSITION_X, y: win.GHOST_BLINKY_POSITION_Y, state: win.GHOST_BLINKY_STATE, id: 5 },
    { name: "inky", x: win.GHOST_INKY_POSITION_X, y: win.GHOST_INKY_POSITION_Y, state: win.GHOST_INKY_STATE, id: 6 },
    { name: "clyde", x: win.GHOST_CLYDE_POSITION_X, y: win.GHOST_CLYDE_POSITION_Y, state: win.GHOST_CLYDE_STATE, id: 9 },
  ];

  for (const g of ghostList) {
    if (typeof g.x === "number" && typeof g.y === "number") {
      const { col, row } = pixelToTile(g.x, g.y);
      if (row >= 0 && row < GRID_ROWS && col >= 0 && col < GRID_COLS) {
        if (g.state === 1) {
          grid[row][col] = 8; // blue / frightened
        } else if (g.state === 2) {
          grid[row][col] = 10; // eyes
        } else {
          grid[row][col] = g.id;
        }
      }
    }
  }

  // 3. Overlay Pac-Man (7 = me)
  const px = typeof win.PACMAN_POSITION_X === "number" ? win.PACMAN_POSITION_X : 276;
  const py = typeof win.PACMAN_POSITION_Y === "number" ? win.PACMAN_POSITION_Y : 416;
  const pacTile = pixelToTile(px, py);
  if (pacTile.row >= 0 && pacTile.row < GRID_ROWS && pacTile.col >= 0 && pacTile.col < GRID_COLS) {
    grid[pacTile.row][pacTile.col] = 7;
  }

  return grid;
}
