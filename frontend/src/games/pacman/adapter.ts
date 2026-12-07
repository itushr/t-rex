import { GameAdapter } from "../types";
import {
  PACMAN_SUPPORTED_MODELS,
  PACMAN_NUMERIC_FEATURES,
  PACMAN_CATEGORICAL_FEATURES,
  PACMAN_VALID_ACTIONS,
  PACMAN_FEATURE_CONFIGS,
  PacmanAction,
} from "./constants";
import { extractCurrentPacmanFeatures, PacmanFeatureSample } from "./recorder";
import { getPacmanState } from "./game/pacmanCore";

export interface PacmanSample extends PacmanFeatureSample {
  action: PacmanAction;
}

export { extractCurrentPacmanFeatures };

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
    if (typeof win?.go === "function") win.go();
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
  snapshot: (runner, action) => {
    const isCustomWin =
      runner && typeof runner === "object" && ("PACMAN_POSITION_X" in runner || "BUBBLES_ARRAY" in runner);
    if (isCustomWin) {
      if ((runner as any).GAMEOVER) return null;
      return {
        ...extractCurrentPacmanFeatures(runner),
        action: (action as PacmanAction) || "none",
      };
    }
    const state = getPacmanState();
    if (!state || state.isGameOver) return null;
    const features = extractCurrentPacmanFeatures();
    return {
      ...features,
      action: (action as PacmanAction) || "none",
    };
  },
};
