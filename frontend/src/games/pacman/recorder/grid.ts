/**
 * Grid-based spatial representation of the Pac-Man maze.
 * The board is quantized into a 28 x 31 tile grid (standard Pac-Man maze dimensions).
 *
 * Tile codes:
 * 0 = nothing (walkable empty corridor)
 * 1 = wall
 * 2 = egg (normal pellet)
 * 3 = corner dot (energizer / power bubble)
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
export const MAX_GRID_COL = GRID_COLS - 1;
export const MAX_GRID_ROW = GRID_ROWS - 1;
export const MAX_MANHATTAN_DIST = MAX_GRID_COL + MAX_GRID_ROW;
export const MAX_EUCLIDEAN_DIST = Math.hypot(MAX_GRID_COL, MAX_GRID_ROW);

const TILE_X_ORIGIN = 30;
const TILE_Y_ORIGIN = 26;
const TILE_X_STEP = (518 - 30) / 25; // 19.52 (exact BUBBLES_GAP)
const TILE_Y_STEP = (522 - 26) / 28; // 17.714... (29 lines across 26..522)

export interface ParsedBubble {
  key: string;
  x: number;
  y: number;
  row: number;
  col: number;
  isSuper: boolean;
  eaten: boolean;
}

export interface ReachableTargetInfo {
  col: number;
  row: number;
  dx: number;
  dy: number;
  manhattanDist: number;
  bfsDist: number;
  key: string;
}

export interface MazeTargetScan {
  nearestPellet: ReachableTargetInfo | null;
  nearestPowerPellet: ReachableTargetInfo | null;
  normalPelletsRemaining: number;
  normalPelletsTotal: number;
  powerPelletsRemaining: number;
  activeNormalKeys: string[];
  activePowerKeys: string[];
  normalTileSet: Set<string>;
  powerTileSet: Set<string>;
}

export function parseBubbleEntry(entry: unknown): ParsedBubble | null {
  if (typeof entry !== "string") return null;
  // Format from pacmanCore bubbles: "x,y;line;bubble;type;eaten"
  const parts = entry.split(";");
  if (parts.length < 5) return null;
  const coords = parts[0].split(",");
  if (coords.length < 2) return null;
  const x = Number(coords[0]);
  const y = Number(coords[1]);
  const line = Number(parts[1]);
  const bubbleCol = Number(parts[2]);
  if (Number.isNaN(x) || Number.isNaN(y)) return null;

  const row = !Number.isNaN(line) && line >= 1 && line <= 29 ? line : pixelToTile(x, y).row;
  const col = !Number.isNaN(bubbleCol) && bubbleCol >= 1 && bubbleCol <= 26 ? bubbleCol : pixelToTile(x, y).col;

  return {
    key: `${col},${row}`,
    x,
    y,
    row,
    col,
    isSuper: parts[3] === "s",
    eaten: parts[4] !== "0",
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

/**
 * Returns the adjacent tile coordinate for direction delta (dx, dy),
 * handling the horizontal wrap-around tunnel on row 14.
 */
export function stepTileWithTunnel(
  col: number,
  row: number,
  dx: number,
  dy: number
): { col: number; row: number } | null {
  const nextRow = row + dy;
  if (nextRow < 0 || nextRow >= GRID_ROWS) return null;
  let nextCol = col + dx;
  if (nextRow === 14) {
    nextCol = (nextCol + GRID_COLS) % GRID_COLS;
  } else if (nextCol < 0 || nextCol >= GRID_COLS) {
    return null;
  }
  return { col: nextCol, row: nextRow };
}

// Pre-computed static wall matrix (1 = wall, 0 = walkable path)
let cachedStaticMaze: number[][] | null = null;

export function getStaticMazeGrid(customWin?: any): number[][] {
  if (cachedStaticMaze) return cachedStaticMaze.map((row) => [...row]);

  const win = customWin || (typeof window !== "undefined" ? (window as any) : null);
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

function isGhostHouseInterior(col: number, row: number): boolean {
  return row >= 12 && row <= 15 && col >= 11 && col <= 16;
}

export type BfsDir = "UP" | "DOWN" | "LEFT" | "RIGHT";
export type BfsDirOrNone = BfsDir | "NONE";

export interface MazeShortestPathTable {
  grid: number[][];
  distTable: Int16Array;
  firstDirTable: Uint8Array;
  cols: number;
  rows: number;
  maxDist: number;
}

const BFS_DIR_DELTAS: ReadonlyArray<{ name: BfsDir; dx: number; dy: number }> = [
  { name: "UP", dx: 0, dy: -1 },
  { name: "DOWN", dx: 0, dy: 1 },
  { name: "LEFT", dx: -1, dy: 0 },
  { name: "RIGHT", dx: 1, dy: 0 },
];

const BFS_DIR_NAMES: readonly BfsDirOrNone[] = ["UP", "DOWN", "LEFT", "RIGHT", "NONE"];

export function isWalkableMazeTile(grid: number[][], col: number, row: number): boolean {
  if (row < 0 || row >= GRID_ROWS || col < 0 || col >= GRID_COLS) return false;
  if (isGhostHouseInterior(col, row)) return false;
  return grid[row]?.[col] === 0;
}

let cachedShortestPaths: MazeShortestPathTable | null = null;

/**
 * Precomputes all-pairs BFS shortest distances and first-step directions over
 * the static maze graph (respecting walls, ghost house walls, and row-14 wrap tunnel).
 */
export function getMazeShortestPathTable(customWin?: any): MazeShortestPathTable {
  if (cachedShortestPaths && cachedStaticMaze) {
    return cachedShortestPaths;
  }

  const grid = getStaticMazeGrid(customWin);
  const total = GRID_ROWS * GRID_COLS;
  const distTable = new Int16Array(total * total).fill(-1);
  const firstDirTable = new Uint8Array(total * total).fill(4);
  const queue = new Int16Array(total);
  let maxDist = 1;

  for (let sr = 0; sr < GRID_ROWS; sr++) {
    for (let sc = 0; sc < GRID_COLS; sc++) {
      if (!isWalkableMazeTile(grid, sc, sr)) continue;
      const sIdx = sr * GRID_COLS + sc;
      const offset = sIdx * total;
      distTable[offset + sIdx] = 0;

      let head = 0;
      let tail = 0;

      for (let d = 0; d < 4; d++) {
        const nxt = stepTileWithTunnel(sc, sr, BFS_DIR_DELTAS[d].dx, BFS_DIR_DELTAS[d].dy);
        if (!nxt || !isWalkableMazeTile(grid, nxt.col, nxt.row)) continue;
        const nIdx = nxt.row * GRID_COLS + nxt.col;
        if (distTable[offset + nIdx] === -1) {
          distTable[offset + nIdx] = 1;
          firstDirTable[offset + nIdx] = d;
          queue[tail++] = nIdx;
        }
      }

      while (head < tail) {
        const cur = queue[head++];
        const cr = Math.floor(cur / GRID_COLS);
        const cc = cur % GRID_COLS;
        const cd = distTable[offset + cur];
        const fdir = firstDirTable[offset + cur];

        for (let d = 0; d < 4; d++) {
          const nxt = stepTileWithTunnel(cc, cr, BFS_DIR_DELTAS[d].dx, BFS_DIR_DELTAS[d].dy);
          if (!nxt || !isWalkableMazeTile(grid, nxt.col, nxt.row)) continue;
          const nIdx = nxt.row * GRID_COLS + nxt.col;
          if (distTable[offset + nIdx] === -1) {
            distTable[offset + nIdx] = cd + 1;
            if (cd + 1 > maxDist) maxDist = cd + 1;
            firstDirTable[offset + nIdx] = fdir;
            queue[tail++] = nIdx;
          }
        }
      }
    }
  }

  const table: MazeShortestPathTable = {
    grid,
    distTable,
    firstDirTable,
    cols: GRID_COLS,
    rows: GRID_ROWS,
    maxDist,
  };

  if (cachedStaticMaze) {
    cachedShortestPaths = table;
  }
  return table;
}

export function queryMazeShortestPath(
  table: MazeShortestPathTable,
  fromCol: number,
  fromRow: number,
  toCol: number,
  toRow: number
): { dist: number; firstDir: BfsDirOrNone } {
  const total = table.cols * table.rows;
  let targetCol = toCol;
  let targetRow = toRow;
  let extra = 0;

  if (!isWalkableMazeTile(table.grid, targetCol, targetRow)) {
    if (isGhostHouseInterior(targetCol, targetRow)) {
      extra = Math.abs(targetCol - 14) + Math.abs(targetRow - 11);
      targetCol = 14;
      targetRow = 11;
    } else {
      return { dist: -1, firstDir: "NONE" };
    }
  }

  let srcCol = fromCol;
  let srcRow = fromRow;
  if (!isWalkableMazeTile(table.grid, srcCol, srcRow)) {
    if (isGhostHouseInterior(srcCol, srcRow)) {
      srcCol = 14;
      srcRow = 11;
    } else {
      return { dist: -1, firstDir: "NONE" };
    }
  }

  const sIdx = srcRow * table.cols + srcCol;
  const tIdx = targetRow * table.cols + targetCol;
  const d = table.distTable[sIdx * total + tIdx];
  if (d < 0) return { dist: -1, firstDir: "NONE" };

  const dirCode = table.firstDirTable[sIdx * total + tIdx];
  return { dist: d + extra, firstDir: BFS_DIR_NAMES[dirCode] ?? "NONE" };
}

const DIR_NAME_TO_DELTA: Record<BfsDir, { dx: number; dy: number }> = {
  UP: { dx: 0, dy: -1 },
  DOWN: { dx: 0, dy: 1 },
  LEFT: { dx: -1, dy: 0 },
  RIGHT: { dx: 1, dy: 0 },
};

/**
 * Reconstructs the exact sequence of walkable maze tiles along the BFS shortest path
 * from (fromCol, fromRow) to (toCol, toRow).
 */
export function reconstructMazeBfsPath(
  table: MazeShortestPathTable,
  fromCol: number,
  fromRow: number,
  toCol: number,
  toRow: number
): Array<{ col: number; row: number }> {
  const start = queryMazeShortestPath(table, fromCol, fromRow, toCol, toRow);
  if (start.dist < 0) return [];

  let curCol = isWalkableMazeTile(table.grid, fromCol, fromRow)
    ? fromCol
    : isGhostHouseInterior(fromCol, fromRow)
      ? 14
      : -1;
  let curRow = isWalkableMazeTile(table.grid, fromCol, fromRow)
    ? fromRow
    : isGhostHouseInterior(fromCol, fromRow)
      ? 11
      : -1;
  const goalCol = isWalkableMazeTile(table.grid, toCol, toRow)
    ? toCol
    : isGhostHouseInterior(toCol, toRow)
      ? 14
      : -1;
  const goalRow = isWalkableMazeTile(table.grid, toCol, toRow)
    ? toRow
    : isGhostHouseInterior(toCol, toRow)
      ? 11
      : -1;

  if (curCol < 0 || curRow < 0 || goalCol < 0 || goalRow < 0) return [];

  const path: Array<{ col: number; row: number }> = [{ col: curCol, row: curRow }];
  const maxSteps = start.dist + 2;

  for (let step = 0; step < maxSteps; step++) {
    if (curCol === goalCol && curRow === goalRow) break;
    const nextQ = queryMazeShortestPath(table, curCol, curRow, goalCol, goalRow);
    if (nextQ.dist <= 0 || nextQ.firstDir === "NONE") break;
    const delta = DIR_NAME_TO_DELTA[nextQ.firstDir];
    const nxt = stepTileWithTunnel(curCol, curRow, delta.dx, delta.dy);
    if (!nxt || !isWalkableMazeTile(table.grid, nxt.col, nxt.row)) break;
    path.push(nxt);
    curCol = nxt.col;
    curRow = nxt.row;
  }

  return path;
}

/**
 * Computes BFS shortest-path reachability from Pac-Man's current tile to all
 * active normal pellets and power pellets, handling wrap tunnels and unreachable cells.
 */
export function scanMazeTargets(
  staticGrid: number[][],
  pacCol: number,
  pacRow: number,
  bubblesArray: unknown[]
): MazeTargetScan {
  const normalTileSet = new Set<string>();
  const powerTileSet = new Set<string>();
  const activeNormalKeys: string[] = [];
  const activePowerKeys: string[] = [];
  const normalTargets = new Map<string, ParsedBubble>();
  const powerTargets = new Map<string, ParsedBubble>();

  let normalPelletsTotal = 0;
  for (const rawBubble of bubblesArray) {
    const b = parseBubbleEntry(rawBubble);
    if (!b) continue;
    if (!b.isSuper) normalPelletsTotal++;
    if (b.eaten) continue;
    if (b.isSuper) {
      powerTileSet.add(b.key);
      activePowerKeys.push(b.key);
      powerTargets.set(b.key, b);
    } else {
      normalTileSet.add(b.key);
      activeNormalKeys.push(b.key);
      normalTargets.set(b.key, b);
    }
  }

  let nearestPellet: ReachableTargetInfo | null = null;
  let nearestPowerPellet: ReachableTargetInfo | null = null;

  if (activeNormalKeys.length > 0 || activePowerKeys.length > 0) {
    const visited = new Uint8Array(GRID_ROWS * GRID_COLS);
    const queueCol = new Int16Array(GRID_ROWS * GRID_COLS);
    const queueRow = new Int16Array(GRID_ROWS * GRID_COLS);
    const queueDist = new Int16Array(GRID_ROWS * GRID_COLS);

    let head = 0;
    let tail = 0;
    const startIdx = pacRow * GRID_COLS + pacCol;
    visited[startIdx] = 1;
    queueCol[tail] = pacCol;
    queueRow[tail] = pacRow;
    queueDist[tail] = 0;
    tail++;

    const DIRS = [
      [0, -1],
      [0, 1],
      [-1, 0],
      [1, 0],
    ];

    while (head < tail) {
      const c = queueCol[head];
      const r = queueRow[head];
      const d = queueDist[head];
      head++;

      const key = `${c},${r}`;
      if (!nearestPellet && normalTargets.has(key)) {
        const dx = c - pacCol;
        const dy = r - pacRow;
        nearestPellet = {
          col: c,
          row: r,
          dx,
          dy,
          manhattanDist: Math.abs(dx) + Math.abs(dy),
          bfsDist: d,
          key,
        };
      }
      if (!nearestPowerPellet && powerTargets.has(key)) {
        const dx = c - pacCol;
        const dy = r - pacRow;
        nearestPowerPellet = {
          col: c,
          row: r,
          dx,
          dy,
          manhattanDist: Math.abs(dx) + Math.abs(dy),
          bfsDist: d,
          key,
        };
      }
      if (nearestPellet && nearestPowerPellet) break;

      for (let i = 0; i < 4; i++) {
        const nxt = stepTileWithTunnel(c, r, DIRS[i][0], DIRS[i][1]);
        if (!nxt) continue;
        if (staticGrid[nxt.row][nxt.col] === 1) continue;
        if (isGhostHouseInterior(nxt.col, nxt.row)) continue;
        const idx = nxt.row * GRID_COLS + nxt.col;
        if (visited[idx]) continue;
        visited[idx] = 1;
        queueCol[tail] = nxt.col;
        queueRow[tail] = nxt.row;
        queueDist[tail] = d + 1;
        tail++;
      }
    }
  }

  return {
    nearestPellet,
    nearestPowerPellet,
    normalPelletsRemaining: activeNormalKeys.length,
    normalPelletsTotal: Math.max(normalPelletsTotal, activeNormalKeys.length, 1),
    powerPelletsRemaining: activePowerKeys.length,
    activeNormalKeys,
    activePowerKeys,
    normalTileSet,
    powerTileSet,
  };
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
