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

const TILE_X_ORIGIN = 30;
const TILE_Y_ORIGIN = 26;
const TILE_X_STEP = (518 - 30) / 25; // 19.52 (exact BUBBLES_GAP)
const TILE_Y_STEP = (522 - 26) / 28; // 17.714... (29 lines across 26..522)

export interface ParsedBubble {
  x: number;
  y: number;
  row: number;
  col: number;
  isSuper: boolean;
  eaten: boolean;
}

export function parseBubbleEntry(entry: unknown): ParsedBubble | null {
  if (typeof entry !== "string") return null;
  // Format from bubbles.js: "x,y;line;bubble;type;eaten"
  const parts = entry.split(";");
  if (parts.length < 5) return null;
  const coords = parts[0].split(",");
  if (coords.length < 2) return null;
  const x = Number(coords[0]);
  const y = Number(coords[1]);
  const line = Number(parts[1]);
  const bubbleCol = Number(parts[2]);
  if (Number.isNaN(x) || Number.isNaN(y)) return null;

  return {
    x,
    y,
    row: !Number.isNaN(line) && line >= 1 && line <= 29 ? line : pixelToTile(x, y).row,
    col: !Number.isNaN(bubbleCol) && bubbleCol >= 1 && bubbleCol <= 26 ? bubbleCol : pixelToTile(x, y).col,
    isSuper: parts[3] === "s",
    eaten: parts[4] === "1",
  };
}

export function pixelToTile(x: number, y: number): { col: number; row: number } {
  const col = Math.max(0, Math.min(GRID_COLS - 1, Math.round((x - TILE_X_ORIGIN) / TILE_X_STEP) + 1));
  const row = Math.max(0, Math.min(GRID_ROWS - 1, Math.round((y - TILE_Y_ORIGIN) / TILE_Y_STEP) + 1));
  return { col, row };
}

export function tileToPixel(col: number, row: number): { x: number; y: number } {
  const x = TILE_X_ORIGIN + (col - 1) * TILE_X_STEP;
  const y = TILE_Y_ORIGIN + (row - 1) * TILE_Y_STEP;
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
      if (!Number.isNaN(x1) && !Number.isNaN(y1) && !Number.isNaN(x2) && !Number.isNaN(y2)) {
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
      const inCorridor = parsedPaths.length > 0
        ? parsedPaths.some((p) => x >= p.x1 - 9 && x <= p.x2 + 9 && y >= p.y1 - 9 && y <= p.y2 + 9)
        : (c > 0 && c < GRID_COLS - 1 && r > 0 && r < GRID_ROWS - 1);
      row.push(inCorridor ? 0 : 1);
    }
    grid.push(row);
  }

  // Ensure side warp tunnels (row 14, y=258) are open
  grid[14][0] = 0;
  grid[14][GRID_COLS - 1] = 0;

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
  for (const rawBubble of bubblesArray) {
    const b = parseBubbleEntry(rawBubble);
    if (!b || b.eaten) continue;
    if (b.row >= 0 && b.row < GRID_ROWS && b.col >= 0 && b.col < GRID_COLS) {
      if (grid[b.row][b.col] !== 1) {
        grid[b.row][b.col] = b.isSuper ? 3 : 2;
      }
    }
  }

  // 2. Overlay Ghosts (4=pinky, 5=blinky, 6=inky, 9=clyde, 8=frightened, 10=eyes)
  const ghostList = [
    { x: win.GHOST_PINKY_POSITION_X, y: win.GHOST_PINKY_POSITION_Y, state: win.GHOST_PINKY_STATE, id: 4 },
    { x: win.GHOST_BLINKY_POSITION_X, y: win.GHOST_BLINKY_POSITION_Y, state: win.GHOST_BLINKY_STATE, id: 5 },
    { x: win.GHOST_INKY_POSITION_X, y: win.GHOST_INKY_POSITION_Y, state: win.GHOST_INKY_STATE, id: 6 },
    { x: win.GHOST_CLYDE_POSITION_X, y: win.GHOST_CLYDE_POSITION_Y, state: win.GHOST_CLYDE_STATE, id: 9 },
  ];

  for (const g of ghostList) {
    if (typeof g.x === "number" && typeof g.y === "number") {
      const { col, row } = pixelToTile(g.x, g.y);
      if (row >= 0 && row < GRID_ROWS && col >= 0 && col < GRID_COLS) {
        if (g.state === 1) {
          grid[row][col] = 8; // blue / frightened
        } else if (g.state === -1) {
          grid[row][col] = 10; // eaten eyes returning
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
