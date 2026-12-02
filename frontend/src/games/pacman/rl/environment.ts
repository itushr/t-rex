import type { RefObject } from "react";
import type { GameRLEnvironment } from "../../../types/rl";
import { createPacmanController, PacmanController } from "../controller";
import { DEFAULT_PACMAN_RL_CONFIG } from "./constants";
import { extractPacmanRLState, serializePacmanState, PacmanRLState } from "./state";
import { calcPacmanStepReward, calcPacmanDeathPenalty } from "./rewardHelper";
import type { PacmanRLAction } from "./types";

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
    extractState: () => extractPacmanRLState(),
    serializeState: serializePacmanState,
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
      return calcPacmanStepReward(prevState, action, nextState, scoreDelta, cfg as any);
    },
    calcTerminalPenalty: (cfg) => calcPacmanDeathPenalty(cfg as any),
    isDead: () => getController().isDead(),
    isGameOver: () => getController().isGameOver(),
    isPlaying: (gameStatus) => gameStatus === "playing" && getController().isPlaying(),
    onEpisodeStart: (ctx) => {
      ctx.lastScore = 0;
    },
  };
}
