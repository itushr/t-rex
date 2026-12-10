import type { RefObject } from "react";
import type { GameRLEnvironment, RLBackgroundRunner } from "../../../types/rl";
import { FlappyEngine } from "../game/flappyEngine";
import { DEFAULT_FLAPPY_RL_CONFIG } from "./constants";
import { extractFlappyRLState, serializeFlappyState, FlappyRLState } from "./state";
import { calcFlappyStepReward, calcFlappyCrashPenalty } from "./rewardHelper";
import type { FlappyAction } from "./types";

const FLAPPY_FRAME_MS = 1000 / 60;

function scoreFlappyStep(
  engine: FlappyEngine | null,
  prevState: FlappyRLState,
  action: FlappyAction,
  ctx: Record<string, any>,
  cfg: any
): number {
  const currScore = Math.floor(engine?.state?.score ?? 0);
  const lastScore = Number(ctx.lastScore ?? 0);
  const passed = currScore > lastScore;
  ctx.lastScore = currScore;
  return calcFlappyStepReward(prevState, action, passed, cfg);
}

function createFlappyBackgroundRunner(): RLBackgroundRunner<FlappyRLState, FlappyAction> {
  const engine = new FlappyEngine(800, 600);
  let simTime = performance.now();
  let accumMs = 0;

  const reset = () => {
    engine.restart();
    simTime = performance.now();
    accumMs = 0;
    engine.jump();
  };

  reset();

  return {
    step: (dtMs) => {
      accumMs += dtMs;
      while (accumMs >= FLAPPY_FRAME_MS && !engine.state.over) {
        accumMs -= FLAPPY_FRAME_MS;
        simTime += FLAPPY_FRAME_MS;
        engine.update(simTime);
      }
    },
    reset,
    destroy: () => {},
    getContext: () => engine,
    dispatchAction: (action) => {
      if (action === "jump") engine.jump();
    },
    isDead: () => Boolean(engine.state.over),
    isGameOver: () => Boolean(engine.state.over),
    isPlaying: () => Boolean(engine.state.bird && engine.state.started && !engine.state.paused && !engine.state.over),
    getScore: () => Math.floor(engine.state.score ?? 0),
    extractState: () => extractFlappyRLState(engine),
    calcStepReward: (prevState, action, _nextState, ctx, cfg) =>
      scoreFlappyStep(engine, prevState, action, ctx, cfg),
  };
}

export function createFlappyRLEnvironment(
  engineRef: RefObject<FlappyEngine | null>
): GameRLEnvironment<FlappyRLState, FlappyAction> {
  return {
    defaultConfig: DEFAULT_FLAPPY_RL_CONFIG as any,
    stateHeader: "State (pipe_dist | gap_offset | vy)",
    tickMs: 45,
    nStep: 8,
    restartDelayMs: 300,
    createBackgroundRunner: createFlappyBackgroundRunner,
    extractState: () => extractFlappyRLState(engineRef.current as FlappyEngine),
    serializeState: serializeFlappyState,
    getValidActions: (_state, allowedActions) => allowedActions,
    dispatchAction: (action) => {
      if (action === "jump") engineRef.current?.jump();
    },
    calcStepReward: (prevState, action, _nextState, ctx, cfg) =>
      scoreFlappyStep(engineRef.current, prevState, action, ctx, cfg),
    calcTerminalPenalty: (cfg) => calcFlappyCrashPenalty(cfg as any),
    getScore: () => Math.floor(engineRef.current?.state?.score ?? 0),
    scoreLabel: "Pipes",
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
