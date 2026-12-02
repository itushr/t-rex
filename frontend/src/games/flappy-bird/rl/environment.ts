import type { RefObject } from "react";
import type { GameRLEnvironment } from "../../../types/rl";
import { FlappyEngine } from "../game/flappyEngine";
import { DEFAULT_FLAPPY_RL_CONFIG } from "./constants";
import { extractFlappyRLState, serializeFlappyState, FlappyRLState } from "./state";
import { calcFlappyStepReward, calcFlappyCrashPenalty } from "./rewardHelper";
import type { FlappyAction } from "./types";

export function createFlappyRLEnvironment(
  engineRef: RefObject<FlappyEngine | null>
): GameRLEnvironment<FlappyRLState, FlappyAction> {
  return {
    defaultConfig: DEFAULT_FLAPPY_RL_CONFIG as any,
    stateHeader: "State (pipe_dist | gap_offset | vy)",
    tickMs: 45,
    nStep: 8,
    restartDelayMs: 300,
    extractState: () => extractFlappyRLState(engineRef.current as FlappyEngine),
    serializeState: serializeFlappyState,
    getValidActions: (_state, allowedActions) => allowedActions,
    dispatchAction: (action) => {
      if (action === "jump") engineRef.current?.jump();
    },
    calcStepReward: (prevState, action, _nextState, ctx, cfg) => {
      const engine = engineRef.current;
      const currScore = Math.floor(engine?.state?.score ?? 0);
      const lastScore = Number(ctx.lastScore ?? 0);
      const passed = currScore > lastScore;
      ctx.lastScore = currScore;
      return calcFlappyStepReward(prevState, action, passed, cfg as any);
    },
    calcTerminalPenalty: (cfg) => calcFlappyCrashPenalty(cfg as any),
    isDead: () => Boolean(engineRef.current?.state?.over),
    isGameOver: () => Boolean(engineRef.current?.state?.over),
    isPlaying: (gameStatus) => {
      const e = engineRef.current;
      return Boolean(e?.state?.bird && gameStatus === "playing" && e.state.started && !e.state.paused);
    },
    onEpisodeStart: (ctx) => {
      ctx.lastScore = 0;
    },
  };
}
