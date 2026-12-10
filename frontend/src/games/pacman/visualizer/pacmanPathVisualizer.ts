import { create } from "zustand";
import {
  getMazeShortestPathTable,
  parseBubbleEntry,
  pixelToTile,
  queryMazeShortestPath,
  reconstructMazeBfsPath,
  tileToPixel,
} from "../recorder/grid";

export interface PacmanPathOverlayToggles {
  nearestEgg: boolean;
  nearestPowerButton: boolean;
  ghost1: boolean;
  ghost2: boolean;
  ghost3: boolean;
  ghost4: boolean;
}

export const DEFAULT_PACMAN_PATH_TOGGLES: PacmanPathOverlayToggles = {
  nearestEgg: false,
  nearestPowerButton: false,
  ghost1: false,
  ghost2: false,
  ghost3: false,
  ghost4: false,
};

interface PacmanVisualizerStore {
  toggles: PacmanPathOverlayToggles;
  setToggle: (key: keyof PacmanPathOverlayToggles, value: boolean) => void;
  togglePath: (key: keyof PacmanPathOverlayToggles) => void;
  setAll: (value: boolean) => void;
  reset: () => void;
}

export const usePacmanVisualizerStore = create<PacmanVisualizerStore>((set) => ({
  toggles: { ...DEFAULT_PACMAN_PATH_TOGGLES },
  setToggle: (key, value) =>
    set((s) => ({ toggles: { ...s.toggles, [key]: value } })),
  togglePath: (key) =>
    set((s) => ({ toggles: { ...s.toggles, [key]: !s.toggles[key] } })),
  setAll: (value) =>
    set({
      toggles: {
        nearestEgg: value,
        nearestPowerButton: value,
        ghost1: value,
        ghost2: value,
        ghost3: value,
        ghost4: value,
      },
    }),
  reset: () => set({ toggles: { ...DEFAULT_PACMAN_PATH_TOGGLES } }),
}));

export interface OverlayPathDescriptor {
  key: keyof PacmanPathOverlayToggles;
  label: string;
  badge: string;
  color: string;
  dashed: boolean;
  offsetPx: number;
  tiles: Array<{ col: number; row: number }>;
  dist: number;
  targetPx?: { x: number; y: number };
}

const GHOST_NAMES = ["blinky", "pinky", "inky", "clyde"] as const;
const GHOST_SLOT_KEYS: Array<"ghost1" | "ghost2" | "ghost3" | "ghost4"> = [
  "ghost1",
  "ghost2",
  "ghost3",
  "ghost4",
];
const GHOST_SLOT_COLORS = ["#ef4444", "#fb923c", "#22d3ee", "#c084fc"] as const;

export function computePacmanOverlayPaths(
  toggles: PacmanPathOverlayToggles,
  customWin?: any
): OverlayPathDescriptor[] {
  const win = customWin || (typeof window !== "undefined" ? (window as any) : null);
  if (!win || win.GAMEOVER) return [];

  const anyEnabled = Object.values(toggles).some(Boolean);
  if (!anyEnabled) return [];

  const px = typeof win.PACMAN_POSITION_X === "number" ? win.PACMAN_POSITION_X : 276;
  const py = typeof win.PACMAN_POSITION_Y === "number" ? win.PACMAN_POSITION_Y : 416;
  const pacTile = pixelToTile(px, py);
  const table = getMazeShortestPathTable(win);

  const result: OverlayPathDescriptor[] = [];

  // 1 & 3. Nearest normal egg + nearest power button
  if (toggles.nearestEgg || toggles.nearestPowerButton) {
    const bubbles: unknown[] = Array.isArray(win.BUBBLES_ARRAY) ? win.BUBBLES_ARRAY : [];
    let bestRegular: { col: number; row: number; dist: number; x: number; y: number } | null = null;
    let bestAnyEgg: { col: number; row: number; dist: number; x: number; y: number } | null = null;
    let bestPower: { col: number; row: number; dist: number; x: number; y: number } | null = null;

    for (let i = 0; i < bubbles.length; i++) {
      const b = parseBubbleEntry(bubbles[i]);
      if (!b || b.eaten) continue;
      const sp = queryMazeShortestPath(table, pacTile.col, pacTile.row, b.col, b.row);
      if (sp.dist < 0) continue;

      if (!bestAnyEgg || sp.dist < bestAnyEgg.dist) {
        bestAnyEgg = { col: b.col, row: b.row, dist: sp.dist, x: b.x, y: b.y };
      }
      if (b.isSuper) {
        if (!bestPower || sp.dist < bestPower.dist) {
          bestPower = { col: b.col, row: b.row, dist: sp.dist, x: b.x, y: b.y };
        }
      } else if (!bestRegular || sp.dist < bestRegular.dist) {
        bestRegular = { col: b.col, row: b.row, dist: sp.dist, x: b.x, y: b.y };
      }
    }

    const eggTarget = bestRegular ?? bestAnyEgg;
    if (toggles.nearestEgg && eggTarget) {
      const tiles = reconstructMazeBfsPath(table, pacTile.col, pacTile.row, eggTarget.col, eggTarget.row);
      if (tiles.length > 0) {
        result.push({
          key: "nearestEgg",
          label: "Nearest Egg",
          badge: "E",
          color: "#a3e635",
          dashed: false,
          offsetPx: -2,
          tiles,
          dist: eggTarget.dist,
          targetPx: { x: eggTarget.x, y: eggTarget.y },
        });
      }
    }

    if (toggles.nearestPowerButton && bestPower) {
      const tiles = reconstructMazeBfsPath(table, pacTile.col, pacTile.row, bestPower.col, bestPower.row);
      if (tiles.length > 0) {
        result.push({
          key: "nearestPowerButton",
          label: "Nearest Power Button",
          badge: "P",
          color: "#f472b6",
          dashed: false,
          offsetPx: 2,
          tiles,
          dist: bestPower.dist,
          targetPx: { x: bestPower.x, y: bestPower.y },
        });
      }
    }
  }

  // 2. Ghosts 1..4 sorted by ascending BFS shortest distance
  if (toggles.ghost1 || toggles.ghost2 || toggles.ghost3 || toggles.ghost4) {
    const activeGhosts: Array<{
      name: string;
      col: number;
      row: number;
      x: number;
      y: number;
      dist: number;
      scared: boolean;
    }> = [];

    for (const name of GHOST_NAMES) {
      if (win.PACMAN_GAME_CONFIG?.ghosts?.[name] === false) continue;
      const upper = name.toUpperCase();
      const cap = name[0].toUpperCase() + name.slice(1);
      const state = Number(win[`GHOST_${upper}_STATE`] || 0);
      const eaten = state === -1 || Boolean(win[`ghost${cap}Eaten`]);
      if (eaten) continue;

      const gx = Number(win[`GHOST_${upper}_POSITION_X`] || 0);
      const gy = Number(win[`GHOST_${upper}_POSITION_Y`] || 0);
      const gt = pixelToTile(gx, gy);
      const sp = queryMazeShortestPath(table, pacTile.col, pacTile.row, gt.col, gt.row);
      if (sp.dist < 0) continue;

      activeGhosts.push({
        name,
        col: gt.col,
        row: gt.row,
        x: gx,
        y: gy,
        dist: sp.dist,
        scared: state === 1,
      });
    }

    activeGhosts.sort((a, b) => a.dist - b.dist);

    for (let i = 0; i < Math.min(4, activeGhosts.length); i++) {
      const key = GHOST_SLOT_KEYS[i];
      if (!toggles[key]) continue;
      const g = activeGhosts[i];
      const tiles = reconstructMazeBfsPath(table, pacTile.col, pacTile.row, g.col, g.row);
      if (tiles.length > 0) {
        result.push({
          key,
          label: `Ghost ${i + 1}`,
          badge: `G${i + 1}`,
          color: g.scared ? "#38bdf8" : GHOST_SLOT_COLORS[i],
          dashed: g.scared,
          offsetPx: (i - 1.5) * 1.4,
          tiles,
          dist: g.dist,
          targetPx: { x: g.x, y: g.y },
        });
      }
    }
  }

  return result;
}

export function drawPacmanOverlayPaths(
  ctx: CanvasRenderingContext2D,
  toggles: PacmanPathOverlayToggles,
  customWin?: any
): void {
  const width = ctx.canvas?.width || 550;
  const height = ctx.canvas?.height || 550;
  ctx.clearRect(0, 0, width, height);

  const win = customWin || (typeof window !== "undefined" ? (window as any) : null);
  if (!win || win.GAMEOVER) return;

  const paths = computePacmanOverlayPaths(toggles, win);
  if (paths.length === 0) return;

  const px = typeof win.PACMAN_POSITION_X === "number" ? win.PACMAN_POSITION_X : 276;
  const py = typeof win.PACMAN_POSITION_Y === "number" ? win.PACMAN_POSITION_Y : 416;

  for (const item of paths) {
    if (item.tiles.length === 0) continue;

    ctx.save();
    ctx.strokeStyle = item.color;
    ctx.fillStyle = item.color;
    ctx.lineWidth = 2.4;
    ctx.lineJoin = "round";
    ctx.lineCap = "round";
    ctx.globalAlpha = 0.88;
    ctx.setLineDash(item.dashed ? [5, 4] : []);

    const off = item.offsetPx;
    ctx.beginPath();
    ctx.moveTo(px + off, py + off);

    for (let i = 0; i < item.tiles.length; i++) {
      const pt = tileToPixel(item.tiles[i].col, item.tiles[i].row);
      if (i > 0 && Math.abs(item.tiles[i].col - item.tiles[i - 1].col) > 1) {
        // Split stroke cleanly across row-14 horizontal wrap tunnel instead of cutting across board
        const exitX = item.tiles[i - 1].col === 0 ? 0 : width;
        const enterX = item.tiles[i].col === 0 ? 0 : width;
        ctx.lineTo(exitX, pt.y + off);
        ctx.moveTo(enterX, pt.y + off);
      }
      ctx.lineTo(pt.x + off, pt.y + off);
    }

    if (item.targetPx) {
      ctx.lineTo(item.targetPx.x + off, item.targetPx.y + off);
    }
    ctx.stroke();

    // Draw target marker halo & badge
    const end = item.targetPx
      ? { x: item.targetPx.x + off, y: item.targetPx.y + off }
      : tileToPixel(item.tiles[item.tiles.length - 1].col, item.tiles[item.tiles.length - 1].row);

    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(end.x, end.y, 7, 0, Math.PI * 2);
    ctx.lineWidth = 1.6;
    ctx.stroke();

    ctx.font = "bold 9px monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "bottom";
    ctx.fillText(item.badge, end.x, Math.max(10, end.y - 8));
    ctx.restore();
  }
}
