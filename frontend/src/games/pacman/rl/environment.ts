import type { RefObject } from "react";
import type { GameRLEnvironment, RLBackgroundRunner } from "../../../types/rl";
import { createVirtualClockSandbox } from "../../../game/backgroundSandbox";
import { PACMAN_SOURCE_CODE } from "../game/pacmanCore";
import { PACMAN_FEATURE_NORMALIZATION, PACMAN_FEATURES } from "../recorder";
import { createPacmanController, PacmanController } from "../controller";
import { DEFAULT_PACMAN_RL_CONFIG } from "./constants";
import {
  DEFAULT_PACMAN_GAME_CONFIG,
  applyPacmanGameConfig,
  normalizePacmanGameConfig,
} from "../config/PacmanGameConfigContent";
import {
  extractPacmanRLState,
  pacmanStateToFeatureVector,
  serializePacmanState,
  type PacmanRLState,
} from "./state";
import {
  calcPacmanDeathPenalty,
  calcPacmanTerminalReward,
  scorePacmanStep,
} from "./rewardHelper";
import type { PacmanRLAction } from "./types";

const ORDERED_PACMAN_FEATURES = PACMAN_FEATURES.map((f) => f.id);

function getValidPacmanActions(
  currState: PacmanRLState,
  allowedActions: PacmanRLAction[]
): PacmanRLAction[] {
  const valid = allowedActions.filter((a) => {
    if (a === "up") return currState.legal_up;
    if (a === "down") return currState.legal_down;
    if (a === "left") return currState.legal_left;
    if (a === "right") return currState.legal_right;
    return true;
  });
  return valid.length > 0 ? valid : allowedActions;
}

function isActionLegal(state: PacmanRLState, action: PacmanRLAction): boolean {
  if (action === "up") return state.legal_up;
  if (action === "down") return state.legal_down;
  if (action === "left") return state.legal_left;
  return state.legal_right;
}

function initPacmanEpisodeCtx(ctx: Record<string, any>) {
  ctx.lastScore = 0;
  ctx.rewardedNormalKeys = new Set<string>();
  ctx.rewardedPowerKeys = new Set<string>();
  ctx.lastDecisionAction = undefined;
  ctx.lastDecisionPosKey = null;
  ctx.lastDecisionPx = null;
  ctx.lastDecisionPy = null;
  ctx.lastObservedPx = null;
  ctx.lastObservedPy = null;
  ctx.stallTicks = 0;
  ctx.lastCritDist = 999;
  ctx.levelCompleted = false;
  ctx.maxStepsReached = false;
  ctx.steps = 0;
}

function shouldPacmanStep(
  prevState: PacmanRLState | null,
  prevAction: PacmanRLAction | null,
  currState: PacmanRLState,
  ctx: Record<string, any>
): boolean {
  const posKey = `${currState.px},${currState.py}`;

  if (prevState === null || prevAction === null || currState.is_dead || currState.is_level_complete) {
    ctx.lastDecisionPosKey = posKey;
    ctx.lastDecisionPx = currState.px;
    ctx.lastDecisionPy = currState.py;
    ctx.lastObservedPx = currState.px;
    ctx.lastObservedPy = currState.py;
    ctx.stallTicks = 0;
    ctx.lastCritDist = currState.nearest_lethal_ghost_bfs;
    return true;
  }

  const movedPx = Math.hypot(
    currState.px - (ctx.lastObservedPx ?? currState.px),
    currState.py - (ctx.lastObservedPy ?? currState.py)
  );
  ctx.lastObservedPx = currState.px;
  ctx.lastObservedPy = currState.py;
  ctx.stallTicks = movedPx < 0.25 ? Number(ctx.stallTicks || 0) + 1 : 0;

  const posChanged = posKey !== ctx.lastDecisionPosKey;
  const distSinceLastDecision = Math.hypot(
    currState.px - (ctx.lastDecisionPx ?? currState.px),
    currState.py - (ctx.lastDecisionPy ?? currState.py)
  );
  const critDist = currState.nearest_lethal_ghost_bfs;
  const prevCritDist = Number(ctx.lastCritDist ?? 999);

  // Trigger on canMovePacman() + lookahead decision points (corners, T-junctions, 4-ways, dead-ends),
  // blocked forward direction, stall, or urgent lethal ghost proximity.
  const decisionPointTrigger = posChanged && currState.at_decision_point;
  const blockedForwardTrigger = posChanged && !isActionLegal(currState, prevAction);
  const urgentGhostTrigger =
    critDist <= 2 && posChanged && (critDist < prevCritDist || distSinceLastDecision >= 16);
  const stallTrigger = ctx.stallTicks >= 3;

  if (decisionPointTrigger || blockedForwardTrigger || urgentGhostTrigger || stallTrigger) {
    ctx.lastDecisionPosKey = posKey;
    ctx.lastDecisionPx = currState.px;
    ctx.lastDecisionPy = currState.py;
    ctx.stallTicks = 0;
    ctx.lastCritDist = critDist;
    return true;
  }

  if (critDist > 2) {
    ctx.lastCritDist = critDist;
  }
  return false;
}

function createPacmanBackgroundRunner(
  initialGameConfig?: Record<string, any>
): RLBackgroundRunner<PacmanRLState, PacmanRLAction> {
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
  let activeGameConfig = normalizePacmanGameConfig(initialGameConfig as any);
  win.PACMAN_AUTO_START = false;
  win.pacmanSoundManager = undefined;
  win.PACMAN_GAME_CONFIG = activeGameConfig;
  sandbox.evalScript(PACMAN_SOURCE_CODE);
  win.initGame?.(true);
  win.go?.();

  return {
    step: (dtMs) => sandbox.advance(dtMs),
    reset: () => {
      win.PACMAN_GAME_CONFIG = activeGameConfig;
      win.initGame?.(true);
      win.go?.();
    },
    destroy: () => sandbox.destroy(),
    getContext: () => win,
    applyGameConfig: (nextCfg) => {
      activeGameConfig = normalizePacmanGameConfig(nextCfg as any);
      applyPacmanGameConfig(activeGameConfig, win);
    },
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
  controllerRef?: RefObject<PacmanController | null>,
  _modelId?: string
): GameRLEnvironment<PacmanRLState, PacmanRLAction> {
  const getController = () => controllerRef?.current ?? createPacmanController();

  return {
    defaultConfig: DEFAULT_PACMAN_RL_CONFIG as any,
    defaultGameConfig: DEFAULT_PACMAN_GAME_CONFIG,
    applyGameConfig: (cfg, _instance) => applyPacmanGameConfig(cfg),
    stateHeader: "State (wall | food | ghost | dist | scared)",
    tickMs: 15,
    nStep: 1,
    restartDelayMs: 300,
    maxEpisodeSteps: 12000,
    epsilon: 1.0,
    minEpsilon: 0.05,
    epsilonDecay: 0.985,
    dropDeadFrame: false,
    shouldStep: shouldPacmanStep,
    stateSize: ORDERED_PACMAN_FEATURES.length,
    featureOrder: ORDERED_PACMAN_FEATURES,
    normalization: PACMAN_FEATURE_NORMALIZATION,
    useEnvFeaturesForRecorder: true,
    createBackgroundRunner: (initialGameConfig) =>
      createPacmanBackgroundRunner(initialGameConfig),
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
    onEpisodeStart: initPacmanEpisodeCtx,
  };
}
