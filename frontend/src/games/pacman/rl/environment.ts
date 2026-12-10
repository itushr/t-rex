import type { RefObject } from "react";
import type { GameRLEnvironment, RLBackgroundRunner } from "../../../types/rl";
import { createVirtualClockSandbox } from "../../../game/backgroundSandbox";
import { PACMAN_SOURCE_CODE } from "../game/pacmanCore";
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

function getValidPacmanActions(currState: PacmanRLState, allowedActions: PacmanRLAction[]): PacmanRLAction[] {
  const valid = allowedActions.filter((a) => {
    if (a === "up") return currState.legal_up;
    if (a === "down") return currState.legal_down;
    if (a === "left") return currState.legal_left;
    if (a === "right") return currState.legal_right;
    return true;
  });
  return valid.length > 0 ? valid : allowedActions;
}

function scorePacmanStep(
  currScore: number,
  prevState: PacmanRLState,
  action: PacmanRLAction,
  nextState: PacmanRLState,
  ctx: Record<string, any>,
  cfg: any
): number {
  const lastScore = Number(ctx.lastScore ?? 0);
  const scoreDelta = currScore >= lastScore ? currScore - lastScore : 0;
  ctx.lastScore = currScore;
  ctx.lastLevelCompleted = Boolean(nextState.is_level_complete);
  return calcPacmanStepReward(prevState, action, nextState, scoreDelta, cfg, ctx);
}

function createPacmanBackgroundRunner(): RLBackgroundRunner<PacmanRLState, PacmanRLAction> {
  const sandbox = createVirtualClockSandbox(`
    <div id="home" style="display:none"></div>
    <div id="help" style="display:none"></div>
    <div id="panel">
      <canvas id="canvas-panel-title-pacman" width="38" height="32"></canvas>
      <div id="score"><span>00</span></div>
      <div id="highscore"><span>00</span></div>
      <div id="board">
        <canvas id="canvas-board" width="550" height="550"></canvas>
        <canvas id="canvas-paths" width="550" height="550"></canvas>
        <canvas id="canvas-bubbles" width="550" height="550"></canvas>
        <canvas id="canvas-fruits" width="550" height="550"></canvas>
        <canvas id="canvas-pacman" width="550" height="550"></canvas>
        <canvas id="canvas-ghost-blinky" width="550" height="550"></canvas>
        <canvas id="canvas-ghost-pinky" width="550" height="550"></canvas>
        <canvas id="canvas-ghost-inky" width="550" height="550"></canvas>
        <canvas id="canvas-ghost-clyde" width="550" height="550"></canvas>
      </div>
      <canvas id="canvas-lifes" width="120" height="30"></canvas>
      <canvas id="canvas-level-fruits" width="265" height="30"></canvas>
      <div id="message"></div>
    </div>
  `);

  const win = sandbox.window;
  win.PACMAN_AUTO_START = false;
  win.pacmanSoundManager = undefined;
  sandbox.evalScript(PACMAN_SOURCE_CODE);
  win.initGame?.(true);
  win.go?.();

  return {
    step: (dtMs) => sandbox.advance(dtMs),
    reset: () => {
      win.initGame?.(true);
      win.go?.();
    },
    destroy: () => sandbox.destroy(),
    getContext: () => win,
    dispatchAction: (action) => {
      if (win.PAUSE || win.GAMEOVER || win.PACMAN_DEAD || win.LOCK) return;
      const act = String(action).toLowerCase().trim();
      const dir = act === "right" ? 1 : act === "down" ? 2 : act === "left" ? 3 : act === "up" ? 4 : null;
      if (dir !== null) win.movePacman?.(dir);
    },
    isDead: () => Boolean(win.PACMAN_DEAD),
    isGameOver: () => Boolean(win.GAMEOVER),
    isLevelComplete: () => extractPacmanRLState(win).is_level_complete,
    isPlaying: () => Boolean(!win.PAUSE && !win.GAMEOVER && !win.PACMAN_DEAD && !win.LOCK),
    getScore: () => Number(win.SCORE || 0),
    extractState: () => extractPacmanRLState(win),
    getValidActions: getValidPacmanActions,
    calcStepReward: (prevState, action, nextState, ctx, cfg) =>
      scorePacmanStep(Number(win.SCORE || 0), prevState, action, nextState, ctx, cfg),
  };
}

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
    createBackgroundRunner: createPacmanBackgroundRunner,
    extractState: () => extractPacmanRLState(),
    serializeState: serializePacmanState,
    toFeatureVector: pacmanStateToFeatureVector,
    getValidActions: getValidPacmanActions,
    dispatchAction: (action) => getController().dispatchAction(action),
    calcStepReward: (prevState, action, nextState, ctx, cfg) =>
      scorePacmanStep(getController().getScore(), prevState, action, nextState, ctx, cfg),
    calcTerminalPenalty: (cfg) => calcPacmanDeathPenalty(cfg as any),
    calcTerminalReward: (episodeCtx, cfg) => calcPacmanTerminalReward(episodeCtx, cfg as any),
    isDead: () => getController().isDead(),
    isGameOver: () => getController().isGameOver(),
    isLevelComplete: () => extractPacmanRLState().is_level_complete,
    getScore: () => getController().getScore(),
    scoreLabel: "Points",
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
