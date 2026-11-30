import { GameAdapter } from "../types";
import {
  PACMAN_SUPPORTED_MODELS,
  PACMAN_NUMERIC_FEATURES,
  PACMAN_CATEGORICAL_FEATURES,
  PACMAN_VALID_ACTIONS,
  PACMAN_FEATURE_CONFIGS,
  PacmanAction,
} from "./constants";
import { PacmanEngine } from "./game/pacmanEngine";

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

export function extractPacmanFeatures(engine: PacmanEngine) {
  const px = engine.pacmanX;
  const py = engine.pacmanY;
  const ghosts = engine.getGhostPositions();
  const dBlinky = Math.hypot(ghosts.blinky.x - px, ghosts.blinky.y - py);
  const dPinky = Math.hypot(ghosts.pinky.x - px, ghosts.pinky.y - py);
  const dInky = Math.hypot(ghosts.inky.x - px, ghosts.inky.y - py);
  const dClyde = Math.hypot(ghosts.clyde.x - px, ghosts.clyde.y - py);
  const closest = Math.min(dBlinky, dPinky, dInky, dClyde);

  return {
    pacman_x: px,
    pacman_y: py,
    pacman_dir: engine.pacmanDirection,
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
  getRunnerInstance: () => (typeof window !== "undefined" ? (window as any).pacmanEngine : null),
  isGameRunning: (e) => Boolean(e?.isStarted && !e?.isPaused && !e?.isGameOver),
  isGamePaused: (e) => Boolean(e?.isPaused),
  isGameCrashed: (e) => Boolean(e?.isGameOver),
  restartGame: (e) => e?.restart(),
  pauseGame: (e) => e?.pause(),
  resumeGame: (e) => e?.resume(),
  mapKeyEventToAction: (e) => {
    if (e.code === "ArrowUp" || e.code === "KeyW") return "up";
    if (e.code === "ArrowDown" || e.code === "KeyS") return "down";
    if (e.code === "ArrowLeft" || e.code === "KeyA") return "left";
    if (e.code === "ArrowRight" || e.code === "KeyD") return "right";
    return null;
  },
  snapshot: (engine, action) => {
    if (!engine?.isStarted) return null;
    return {
      ...extractPacmanFeatures(engine),
      action: (action as PacmanAction) || "none",
    };
  },
};
