import { GameAdapter } from "../types";
import {
  PACMAN_SUPPORTED_MODELS,
  PACMAN_NUMERIC_FEATURES,
  PACMAN_CATEGORICAL_FEATURES,
  PACMAN_VALID_ACTIONS,
  PACMAN_FEATURE_CONFIGS,
  PacmanAction,
} from "./constants";
import { getPacmanState } from "./game/pacmanCore";

export interface PacmanSample {
  pacman_x: number;
  pacman_y: number;
  pacman_dir: number;
  blinky_dist: number;
  pinky_dist: number;
  inky_dist: number;
  clyde_dist: number;
  closest_ghost_dist: number;
  action: PacmanAction;
}

export function extractPacmanFeatures(state: ReturnType<typeof getPacmanState>) {
  if (!state) {
    return {
      pacman_x: 276,
      pacman_y: 416,
      pacman_dir: 3,
      blinky_dist: 999,
      pinky_dist: 999,
      inky_dist: 999,
      clyde_dist: 999,
      closest_ghost_dist: 999,
    };
  }

  const px = state.pacmanX;
  const py = state.pacmanY;
  const ghosts = state.ghosts;
  const dBlinky = Math.hypot(ghosts.blinky.x - px, ghosts.blinky.y - py);
  const dPinky = Math.hypot(ghosts.pinky.x - px, ghosts.pinky.y - py);
  const dInky = Math.hypot(ghosts.inky.x - px, ghosts.inky.y - py);
  const dClyde = Math.hypot(ghosts.clyde.x - px, ghosts.clyde.y - py);
  const closest = Math.min(dBlinky, dPinky, dInky, dClyde);

  return {
    pacman_x: px,
    pacman_y: py,
    pacman_dir: state.pacmanDirection,
    blinky_dist: Number(dBlinky.toFixed(1)),
    pinky_dist: Number(dPinky.toFixed(1)),
    inky_dist: Number(dInky.toFixed(1)),
    clyde_dist: Number(dClyde.toFixed(1)),
    closest_ghost_dist: Number(closest.toFixed(1)),
  };
}

export const pacmanAdapter: GameAdapter<PacmanSample> = {
  id: "pacman",
  name: "Pac-Man",
  supportedModels: PACMAN_SUPPORTED_MODELS,
  numericFeatures: PACMAN_NUMERIC_FEATURES,
  categoricalFeatures: PACMAN_CATEGORICAL_FEATURES,
  validActions: PACMAN_VALID_ACTIONS,
  featureConfigs: PACMAN_FEATURE_CONFIGS,
  getRunnerInstance: () => (typeof window !== "undefined" ? window : null),
  isGameRunning: (win) => {
    if (!win) return false;
    return Boolean(!win.PAUSE && !win.GAMEOVER && !win.PACMAN_DEAD && !win.LOCK);
  },
  isGamePaused: (win) => Boolean(win?.PAUSE),
  isGameCrashed: (win) => Boolean(win?.GAMEOVER),
  restartGame: (win) => {
    if (typeof win?.initGame === "function") win.initGame(true);
  },
  pauseGame: (win) => {
    if (typeof win?.pauseGame === "function") win.pauseGame();
  },
  resumeGame: (win) => {
    if (typeof win?.resumeGame === "function") win.resumeGame();
  },
  mapKeyEventToAction: (e) => {
    if (e.code === "ArrowUp" || e.code === "KeyW") return "up";
    if (e.code === "ArrowDown" || e.code === "KeyS") return "down";
    if (e.code === "ArrowLeft" || e.code === "KeyA") return "left";
    if (e.code === "ArrowRight" || e.code === "KeyD") return "right";
    return null;
  },
  snapshot: (_runner, action) => {
    const state = getPacmanState();
    if (!state || state.isGameOver) return null;
    return {
      ...extractPacmanFeatures(state),
      action: (action as PacmanAction) || "none",
    };
  },
};
