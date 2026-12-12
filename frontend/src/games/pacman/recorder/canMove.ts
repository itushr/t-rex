export interface PacmanCanMoveFlags {
  canU: boolean;
  canD: boolean;
  canL: boolean;
  canR: boolean;
}

interface ParsedPathSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export const PACMAN_LOOKAHEAD_PX = 6;
const PACMAN_STEP_PX = 2;

let cachedPathsRef: unknown = null;
let cachedPathsLen = -1;
let cachedSegments: ParsedPathSegment[] = [];

function getParsedSegments(win: any): ParsedPathSegment[] {
  const rawPaths = win?.PATHS;
  if (!Array.isArray(rawPaths) || rawPaths.length === 0) return [];
  if (rawPaths === cachedPathsRef && rawPaths.length === cachedPathsLen) {
    return cachedSegments;
  }

  const segs: ParsedPathSegment[] = [];
  for (let i = 0; i < rawPaths.length; i++) {
    const parts = String(rawPaths[i]).split("-");
    if (parts.length !== 2) continue;
    const [sx1, sy1] = parts[0].split(",").map(Number);
    const [sx2, sy2] = parts[1].split(",").map(Number);
    if (Number.isNaN(sx1) || Number.isNaN(sy1) || Number.isNaN(sx2) || Number.isNaN(sy2)) {
      continue;
    }
    segs.push({
      x1: Math.min(sx1, sx2),
      y1: Math.min(sy1, sy2),
      x2: Math.max(sx1, sx2),
      y2: Math.max(sy1, sy2),
    });
  }

  cachedPathsRef = rawPaths;
  cachedPathsLen = rawPaths.length;
  cachedSegments = segs;
  return segs;
}

/**
 * Exact equivalent of pacmanCore's `canMovePacman(direction)` evaluated at an
 * arbitrary coordinate (x, y) against `win.PATHS`.
 * Direction codes: 1=Right, 2=Down, 3=Left, 4=Up.
 */
function canMoveAtPoint(
  segments: ParsedPathSegment[],
  x: number,
  y: number,
  dirCode: 1 | 2 | 3 | 4,
  stepPx = PACMAN_STEP_PX
): boolean {
  if (x === 276 && y === 204 && dirCode === 2) return false;

  let nx = x;
  let ny = y;
  if (dirCode === 1) nx += stepPx;
  else if (dirCode === 2) ny += stepPx;
  else if (dirCode === 3) nx -= stepPx;
  else if (dirCode === 4) ny -= stepPx;

  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    if (nx >= s.x1 && nx <= s.x2 && ny >= s.y1 && ny <= s.y2) {
      return true;
    }
  }
  return false;
}

/**
 * Evaluates legal move flags (`canU`, `canD`, `canL`, `canR`) using the game's
 * own `canMovePacman()` logic at the current position PLUS a lookahead of up to
 * `lookaheadPx` pixels ahead along `PACMAN_DIRECTION` (stopping at walls).
 *
 * This matches how human play uses `PACMAN_DIRECTION_TRY` turn buffering so
 * perpendicular openings are visible across multiple ticks before crossing.
 */
export function getPacmanCanMoveWithLookahead(
  customWin?: any,
  lookaheadPx = PACMAN_LOOKAHEAD_PX
): PacmanCanMoveFlags {
  const win = customWin || (typeof window !== "undefined" ? (window as any) : null);
  if (!win) {
    return { canU: false, canD: false, canL: false, canR: false };
  }

  const px = typeof win.PACMAN_POSITION_X === "number" ? win.PACMAN_POSITION_X : 276;
  const py = typeof win.PACMAN_POSITION_Y === "number" ? win.PACMAN_POSITION_Y : 416;
  const stepPx =
    typeof win.PACMAN_POSITION_STEP === "number" && win.PACMAN_POSITION_STEP > 0
      ? win.PACMAN_POSITION_STEP
      : PACMAN_STEP_PX;
  const segments = getParsedSegments(win);

  const checkImmediate = (dirCode: 1 | 2 | 3 | 4): boolean => {
    if (typeof win.canMovePacman === "function") {
      try {
        return Boolean(win.canMovePacman(dirCode));
      } catch {
        // fall through to PATHS check
      }
    }
    if (segments.length > 0) {
      return canMoveAtPoint(segments, px, py, dirCode, stepPx);
    }
    return false;
  };

  let canR = checkImmediate(1);
  let canD = checkImmediate(2);
  let canL = checkImmediate(3);
  let canU = checkImmediate(4);

  // Lookahead along current travel direction for upcoming perpendicular openings
  const travelDir = Number(win.PACMAN_DIRECTION ?? 0) as 1 | 2 | 3 | 4;
  if (
    lookaheadPx > 0 &&
    segments.length > 0 &&
    (travelDir === 1 || travelDir === 2 || travelDir === 3 || travelDir === 4)
  ) {
    const dx = travelDir === 1 ? stepPx : travelDir === 3 ? -stepPx : 0;
    const dy = travelDir === 2 ? stepPx : travelDir === 4 ? -stepPx : 0;
    const isHorizontal = travelDir === 1 || travelDir === 3;

    let cx = px;
    let cy = py;
    for (let dist = stepPx; dist <= lookaheadPx; dist += stepPx) {
      // Stop lookahead if the corridor ends before reaching this point
      if (!canMoveAtPoint(segments, cx, cy, travelDir, stepPx)) break;
      cx += dx;
      cy += dy;

      if (isHorizontal) {
        if (!canU && canMoveAtPoint(segments, cx, cy, 4, stepPx)) canU = true;
        if (!canD && canMoveAtPoint(segments, cx, cy, 2, stepPx)) canD = true;
      } else {
        if (!canL && canMoveAtPoint(segments, cx, cy, 3, stepPx)) canL = true;
        if (!canR && canMoveAtPoint(segments, cx, cy, 1, stepPx)) canR = true;
      }
    }
  }

  return { canU, canD, canL, canR };
}
