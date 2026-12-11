import type { RefObject } from "react";
import type { GameRLEnvironment, RLBackgroundRunner, RLMacroStepResult } from "../../../types/rl";
import { createVirtualClockSandbox } from "../../../game/backgroundSandbox";
import { PACMAN_SOURCE_CODE } from "../game/pacmanCore";
import { PACMAN_FEATURE_NORMALIZATION, PACMAN_FEATURES } from "../recorder";
import { parseBubbleEntry } from "../recorder/grid";
import { createPacmanController, PacmanController } from "../controller";
import { DEFAULT_PACMAN_RL_CONFIG } from "./constants";
import {
  DEFAULT_PACMAN_GAME_CONFIG,
  applyPacmanGameConfig,
  normalizePacmanGameConfig,
} from "../config/PacmanGameConfigContent";
import {
  PACMAN_ALIGN_TOL,
  PACMAN_NODE_TOL,
  type PacmanDecisionNode,
  findDecisionNodeAt,
  getAlignedPacmanMoves,
  getPacmanDecisionNodes,
} from "./decisionNodes";
import {
  extractPacmanRLState,
  pacmanStateToFeatureVector,
  serializePacmanState,
  type PacmanRLState,
} from "./state";
import {
  calcPacmanDeathPenalty,
  calcPacmanTerminalReward,
  scorePacmanMacroStep,
  scorePacmanStep,
} from "./rewardHelper";
import type { PacmanRLAction } from "./types";

const ORDERED_PACMAN_FEATURES = PACMAN_FEATURES.map((f) => f.id);
const MAX_MACRO_SUBSTEPS = 120;
const PACMAN_TICK_MS = 15;
const GHOST_NAMES = ["blinky", "pinky", "inky", "clyde"] as const;

function actionToDirCode(action: PacmanRLAction | string): 1 | 2 | 3 | 4 | null {
  const act = String(action).toLowerCase().trim();
  if (act === "right") return 1;
  if (act === "down") return 2;
  if (act === "left") return 3;
  if (act === "up") return 4;
  return null;
}

function isDirAllowedInMoves(
  moves: { canU: boolean; canD: boolean; canL: boolean; canR: boolean },
  action: PacmanRLAction | string
): boolean {
  const act = String(action).toLowerCase().trim();
  if (act === "up") return moves.canU;
  if (act === "down") return moves.canD;
  if (act === "left") return moves.canL;
  if (act === "right") return moves.canR;
  return false;
}

function collectSubtickDelta(
  win: any,
  episodeCtx: Record<string, any>,
  prevGhostStates: number[]
): { pelletsEaten: number; powerEaten: number; ghostsEaten: number } {
  const rewardedNormal: Set<string> = episodeCtx.rewardedNormalKeys || new Set<string>();
  const rewardedPower: Set<string> = episodeCtx.rewardedPowerKeys || new Set<string>();
  episodeCtx.rewardedNormalKeys = rewardedNormal;
  episodeCtx.rewardedPowerKeys = rewardedPower;

  let pelletsEaten = 0;
  let powerEaten = 0;
  const bubbles: unknown[] = Array.isArray(win?.BUBBLES_ARRAY) ? win.BUBBLES_ARRAY : [];
  for (let i = 0; i < bubbles.length; i++) {
    const parsed = parseBubbleEntry(bubbles[i]);
    if (!parsed || !parsed.eaten) continue;
    // Skip disabled power buttons (marked ';d')
    if (String(bubbles[i]).endsWith(";d")) continue;
    if (parsed.isSuper) {
      if (!rewardedPower.has(parsed.key)) {
        rewardedPower.add(parsed.key);
        powerEaten++;
      }
    } else if (!rewardedNormal.has(parsed.key)) {
      rewardedNormal.add(parsed.key);
      pelletsEaten++;
    }
  }

  let ghostsEaten = 0;
  for (let i = 0; i < GHOST_NAMES.length; i++) {
    const name = GHOST_NAMES[i];
    if (win?.PACMAN_GAME_CONFIG?.ghosts?.[name] === false) {
      prevGhostStates[i] = -1;
      continue;
    }
    const upper = name.toUpperCase();
    const cap = name[0].toUpperCase() + name.slice(1);
    const curState =
      Number(win?.[`GHOST_${upper}_STATE`] || 0) === -1 || Boolean(win?.[`ghost${cap}Eaten`])
        ? -1
        : Number(win?.[`GHOST_${upper}_STATE`] || 0);
    if (prevGhostStates[i] !== -1 && curState === -1) {
      ghostsEaten++;
    }
    prevGhostStates[i] = curState;
  }

  return { pelletsEaten, powerEaten, ghostsEaten };
}

/**
 * Advances Pac-Man tick-by-tick along `action` with crossing-snap until landing on
 * a decision node, encountering a blocked wall, terminating, or hitting MAX_MACRO_SUBSTEPS.
 * Accumulates sub-tick pellets/power/ghosts while applying living_step & reverse_penalty once.
 */
export function executePacmanMacroStep(
  win: any,
  advanceTick: (dtMs: number) => void,
  action: PacmanRLAction,
  episodeCtx: Record<string, any> = {},
  cfg: any = DEFAULT_PACMAN_RL_CONFIG,
  shouldBreakMidCorridor?: (win: any, episodeCtx: Record<string, any>) => boolean
): RLMacroStepResult<PacmanRLState> {
  win.PACMAN_RL_STEP_MODE = true;
  const nodes = getPacmanDecisionNodes(win);
  const prevState = extractPacmanRLState(win);
  const prevLives = prevState.lives_raw;
  const prevLevel = prevState.level_raw;
  const trackGhostStates = [...prevState.ghost_states];

  // Baseline any pre-existing state once cleanly
  const startMoves = getAlignedPacmanMoves(win, prevState.px, prevState.py, PACMAN_NODE_TOL);
  const startNode = startMoves.node;
  const dirCode = actionToDirCode(action);
  const allowedStart = dirCode !== null && isDirAllowedInMoves(startMoves, action);

  let pelletsEaten = 0;
  let powerEaten = 0;
  let ghostsEaten = 0;
  let died = false;
  let wonLevel = false;
  let substeps = 0;
  let stopReason = "max_substeps";
  let snappedNode: PacmanDecisionNode | null = startMoves.node;

  const isGameWonNow = (): boolean => {
    const bubblesLen = Array.isArray(win?.BUBBLES_ARRAY) ? win.BUBBLES_ARRAY.length : 0;
    return (
      (bubblesLen > 0 && Number(win?.BUBBLES_COUNTER ?? 0) === 0) ||
      Number(win?.LEVEL ?? 1) > prevLevel
    );
  };
  const isDeadNow = (): boolean =>
    Boolean(win?.PACMAN_DEAD || win?.GAMEOVER) || Number(win?.LIFES ?? 3) < prevLives;

  if (!allowedStart || dirCode === null) {
    win.stopPacman?.();
    win.tryMovePacmanCancel?.();
    advanceTick(PACMAN_TICK_MS);
    substeps = 1;
    const delta = collectSubtickDelta(win, episodeCtx, trackGhostStates);
    pelletsEaten += delta.pelletsEaten;
    powerEaten += delta.powerEaten;
    ghostsEaten += delta.ghostsEaten;
    died = isDeadNow();
    wonLevel = !died && isGameWonNow();
    stopReason = "blocked";
  } else {
    win.rlPrepareMove ? win.rlPrepareMove(dirCode) : win.movePacman?.(dirCode);

    let lastPx = prevState.px;
    let lastPy = prevState.py;
    let stillTicks = 0;

    for (let tick = 1; tick <= MAX_MACRO_SUBSTEPS; tick++) {
      win.PACMAN_LAST_SNAPPED_NODE = null;
      advanceTick(PACMAN_TICK_MS);
      substeps = tick;

      const delta = collectSubtickDelta(win, episodeCtx, trackGhostStates);
      pelletsEaten += delta.pelletsEaten;
      powerEaten += delta.powerEaten;
      ghostsEaten += delta.ghostsEaten;

      died = isDeadNow();
      wonLevel = !died && isGameWonNow();
      if (died || wonLevel) {
        stopReason = died ? "died" : "won";
        break;
      }

      const curX = Number(win?.PACMAN_POSITION_X ?? lastPx);
      const curY = Number(win?.PACMAN_POSITION_Y ?? lastPy);
      const movedSinceStart = Math.hypot(curX - prevState.px, curY - prevState.py) > 0.5;
      const explicitSnap: PacmanDecisionNode | null = win?.PACMAN_LAST_SNAPPED_NODE || null;
      const nodeAtPos = movedSinceStart ? findDecisionNodeAt(nodes, curX, curY, PACMAN_NODE_TOL) : null;
      const landedNewNode =
        explicitSnap ??
        (nodeAtPos && (!startNode || nodeAtPos.x !== startNode.x || nodeAtPos.y !== startNode.y)
          ? nodeAtPos
          : null);

      if (landedNewNode && movedSinceStart) {
        snappedNode = landedNewNode;
        stopReason = "decision_node";
        break;
      }

      const curMoves = getAlignedPacmanMoves(win, curX, curY, PACMAN_NODE_TOL);
      if (!isDirAllowedInMoves(curMoves, action)) {
        snappedNode = curMoves.node;
        stopReason = "wall";
        break;
      }

      if (Math.abs(curX - lastPx) < 0.01 && Math.abs(curY - lastPy) < 0.01) {
        stillTicks++;
        if (stillTicks >= 2) {
          stopReason = "stalled";
          break;
        }
      } else {
        stillTicks = 0;
      }
      lastPx = curX;
      lastPy = curY;

      // Clean mid-corridor hook for future ghost danger handling
      if (shouldBreakMidCorridor?.(win, episodeCtx)) {
        stopReason = "ghost_hook";
        break;
      }
    }

    win.stopPacman?.();
  }

  if (wonLevel) {
    episodeCtx.levelCompleted = true;
  }
  if (died || wonLevel) {
    episodeCtx.terminalRecorded = true;
  }

  // Strictly recompute observation state after clamping / stopping at decision node
  const nextState = extractPacmanRLState(win);
  const reward = scorePacmanMacroStep(
    prevState,
    action,
    nextState,
    {
      wonLevel,
      died,
      pelletsEaten,
      powerEaten,
      ghostsEaten,
      wasBlocked: !allowedStart,
    },
    episodeCtx,
    cfg
  );

  return {
    nextState,
    reward,
    done: Boolean(died || wonLevel),
    substeps,
    stopReason,
    snappedNode: snappedNode ? { x: snappedNode.x, y: snappedNode.y } : null,
    pelletsEaten,
    powerEaten,
    ghostsEaten,
    won: wonLevel,
    died,
  };
}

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

function initPacmanEpisodeCtx(ctx: Record<string, any>) {
  ctx.lastScore = 0;
  ctx.rewardedNormalKeys = new Set<string>();
  ctx.rewardedPowerKeys = new Set<string>();
  ctx.lastDecisionAction = undefined;
  ctx.lastDecisionNodeKey = null;
  ctx.lastObservedPx = null;
  ctx.lastObservedPy = null;
  ctx.stallTicks = 0;
  ctx.lastCritDist = 999;
  ctx.levelCompleted = false;
  ctx.terminalRecorded = false;
  ctx.maxStepsReached = false;
  ctx.steps = 0;
}

function shouldPacmanStep(
  prevState: PacmanRLState | null,
  prevAction: PacmanRLAction | null,
  currState: PacmanRLState,
  ctx: Record<string, any>
): boolean {
  const nodeKey = `${Math.round(currState.px)},${Math.round(currState.py)}`;
  const win = currState._win;

  if (prevState === null || prevAction === null || currState.is_dead || currState.is_level_complete) {
    ctx.lastDecisionNodeKey = nodeKey;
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

  const nodeArrived = Boolean(win?.PACMAN_NODE_ARRIVED);
  const posChanged = nodeKey !== ctx.lastDecisionNodeKey;
  const critDist = currState.nearest_lethal_ghost_bfs;
  const prevCritDist = Number(ctx.lastCritDist ?? 999);

  // Critical ghost proximity overrides corridor waiting
  const urgentGhostTrigger = critDist <= 2 && (posChanged || critDist < prevCritDist);
  const decisionNodeTrigger = (nodeArrived || posChanged) && currState.at_decision_node;
  const stallTrigger = ctx.stallTicks >= 3;

  if (urgentGhostTrigger || decisionNodeTrigger || stallTrigger) {
    if (win) win.PACMAN_NODE_ARRIVED = false;
    ctx.lastDecisionNodeKey = nodeKey;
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
    stepAction: (action, episodeCtx, cfg, shouldBreakMidCorridor) =>
      executePacmanMacroStep(
        win,
        (dtMs) => sandbox.advance(dtMs),
        action,
        episodeCtx,
        cfg,
        shouldBreakMidCorridor
      ),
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
      const dir = actionToDirCode(action);
      if (dir !== null) {
        if (typeof win.rlPrepareMove === "function") win.rlPrepareMove(dir);
        else win.movePacman?.(dir);
      }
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
    dispatchAction: (action) => {
      const win = typeof window !== "undefined" ? (window as any) : null;
      const dir = actionToDirCode(action);
      if (win && dir !== null && typeof win.rlPrepareMove === "function") {
        win.PACMAN_RL_NODE_LOCK = true;
        win.rlPrepareMove(dir);
        return;
      }
      getController().dispatchAction(action);
    },
    step: (action, episodeCtx = {}, cfg: any = DEFAULT_PACMAN_RL_CONFIG, shouldBreakMidCorridor) => {
      const win = typeof window !== "undefined" ? (window as any) : null;
      if (!win) {
        throw new Error("createPacmanRLEnvironment().step requires an active window/sandbox.");
      }
      const advanceTick = (dtMs: number) => {
        if (typeof win.advancePacmanTick === "function") {
          win.advancePacmanTick(dtMs);
        } else {
          win.movePacman?.();
        }
      };
      return executePacmanMacroStep(win, advanceTick, action, episodeCtx, cfg, shouldBreakMidCorridor);
    },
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
      initPacmanEpisodeCtx(ctx);
      if (typeof window !== "undefined") {
        (window as any).PACMAN_RL_NODE_LOCK = true;
        (window as any).PACMAN_NODE_ARRIVED = false;
      }
    },
    onSessionEnd: () => {
      if (typeof window !== "undefined") {
        (window as any).PACMAN_RL_NODE_LOCK = false;
        (window as any).PACMAN_RL_STEP_MODE = false;
        (window as any).PACMAN_NODE_ARRIVED = false;
      }
    },
  };
}
