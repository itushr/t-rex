import type { GameRLEnvironment } from "../../../types/rl";
import { DEFAULT_RL_CONFIG } from "./constants";
import { extractDinoRLState, serializeDinoState, DinoRLState } from "./state";
import { dispatchDinoAction, getValidActions } from "./dinoActuator";
import { calcStepReward, calcCrashPenalty } from "./rewardHelper";
import type { DinoAction } from "./types";

export function createDinoRLEnvironment(): GameRLEnvironment<DinoRLState, DinoAction> {
  const getRunner = () => (typeof window !== "undefined" ? (window as any).Runner?.instance_ : null);

  return {
    defaultConfig: DEFAULT_RL_CONFIG as any,
    stateHeader: "State (motion | tti | obstacle)",
    tickMs: 50,
    nStep: 10,
    restartDelayMs: 300,
    extractState: () => extractDinoRLState(getRunner()),
    serializeState: serializeDinoState,
    getValidActions: (_state, allowedActions) => {
      const runner = getRunner();
      const valid = getValidActions(runner);
      const allowed = valid.filter((a) => allowedActions.includes(a));
      return allowed.length > 0 ? allowed : valid;
    },
    dispatchAction: (action) => dispatchDinoAction(getRunner(), action),
    calcStepReward: (prevState, action, _nextState, _ctx, cfg) => {
      const runner = getRunner();
      const dinoX = Number(runner?.tRex?.xPos) || 50;
      let cleared = false;
      for (const obs of runner?.horizon?.obstacles || []) {
        const trailing = Number(obs.xPos) + (Number(obs.width) || 20);
        if (trailing < dinoX && !(obs as any)._cleared) {
          (obs as any)._cleared = true;
          cleared = true;
        }
      }
      return calcStepReward(prevState.dino_motion, action, cleared, cfg as any);
    },
    calcTerminalPenalty: (cfg) => calcCrashPenalty(cfg as any),
    isDead: () => Boolean(getRunner()?.crashed),
    isGameOver: () => Boolean(getRunner()?.crashed),
    isPlaying: () => {
      const r = getRunner();
      return Boolean(r?.tRex && r.playing && !r.paused);
    },
  };
}
