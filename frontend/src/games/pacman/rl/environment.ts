import type { RefObject } from "react";
import type { GameRLEnvironment } from "../../../types/rl";
import { PACMAN_FEATURE_NORMALIZATION, PACMAN_FEATURES } from "../recorder";
import { createPacmanController, PacmanController } from "../controller";
import { DEFAULT_PACMAN_RL_CONFIG } from "./constants";
import {
  extractPacmanRLState,
  pacmanStateToFeatureVector,
  serializePacmanState,
  type PacmanRLState,
} from "./state";
import {
  calcPacmanDeathPenalty,
  calcPacmanStepReward,
  calcPacmanTerminalReward,
} from "./rewardHelper";
import type { PacmanRLAction } from "./types";

const ORDERED_PACMAN_FEATURES = PACMAN_FEATURES.map((f) => f.id);

export function createPacmanRLEnvironment(
  controllerRef: RefObject<PacmanController | null>
): GameRLEnvironment<PacmanRLState, PacmanRLAction> {
  let fallbackCtrl: PacmanController | null = null;
  const getController = (): PacmanController => {
    if (controllerRef.current && typeof controllerRef.current.dispatchAction === "function") {
      return controllerRef.current;
    }
    return (fallbackCtrl ??= createPacmanController());
  };

  return {
    defaultConfig: DEFAULT_PACMAN_RL_CONFIG as any,
    stateHeader: "State (Moves | Ghost Prox | Food)",
    tickMs: 70,
    nStep: 4,
    restartDelayMs: 300,
    maxEpisodeSteps: 2500,
    stateSize: ORDERED_PACMAN_FEATURES.length,
    featureOrder: ORDERED_PACMAN_FEATURES,
    normalization: PACMAN_FEATURE_NORMALIZATION,
    useEnvFeaturesForRecorder: true,
    extractState: () => extractPacmanRLState(),
    serializeState: serializePacmanState,
    toFeatureVector: pacmanStateToFeatureVector,
    getValidActions: (currState, allowedActions) => {
      const valid = allowedActions.filter((a) => {
        if (a === "up") return currState.legal_up;
        if (a === "down") return currState.legal_down;
        if (a === "left") return currState.legal_left;
        if (a === "right") return currState.legal_right;
        return true;
      });
      return valid.length > 0 ? valid : allowedActions;
    },
    dispatchAction: (action) => getController().dispatchAction(action),
    calcStepReward: (prevState, action, nextState, ctx, cfg) => {
      const currScore = getController().getScore();
      const lastScore = Number(ctx.lastScore ?? 0);
      const scoreDelta = currScore >= lastScore ? currScore - lastScore : 0;
      ctx.lastScore = currScore;
      ctx.lastLevelCompleted = Boolean(nextState.is_level_complete);
      return calcPacmanStepReward(prevState, action, nextState, scoreDelta, cfg as any, ctx);
    },
    calcTerminalPenalty: (cfg) => calcPacmanDeathPenalty(cfg as any),
    calcTerminalReward: (episodeCtx, cfg) => calcPacmanTerminalReward(episodeCtx, cfg as any),
    isDead: () => getController().isDead(),
    isGameOver: () => getController().isGameOver(),
    isLevelComplete: () => extractPacmanRLState().is_level_complete,
    getScore: () => getController().getScore(),
    isPlaying: (gameStatus) => gameStatus === "playing" && getController().isPlaying(),
    onEpisodeStart: (ctx) => {
      ctx.lastScore = 0;
      ctx.rewardedNormalKeys = new Set<string>();
      ctx.rewardedPowerKeys = new Set<string>();
      ctx.lastWallBumpKey = null;
      ctx.prevDistinctTileKey = null;
      ctx.lastDistinctTileKey = null;
      ctx.levelCompleted = false;
      ctx.maxStepsReached = false;
      ctx.steps = 0;
    },
  };
}
