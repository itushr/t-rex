import runnerSource from "../game/runner.js?raw";
import { createVirtualClockSandbox } from "../../../game/backgroundSandbox";
import type { GameRLEnvironment, RLBackgroundRunner } from "../../../types/rl";
import { DEFAULT_RL_CONFIG } from "./constants";
import { extractDinoRLState, serializeDinoState, DinoRLState } from "./state";
import { dispatchDinoAction, getValidActions } from "./dinoActuator";
import { calcStepReward, calcCrashPenalty } from "./rewardHelper";
import type { DinoAction } from "./types";

function filterAllowedDinoActions(runner: any, allowedActions: DinoAction[]): DinoAction[] {
  const valid = getValidActions(runner);
  const allowed = valid.filter((a) => allowedActions.includes(a));
  return allowed.length > 0 ? allowed : valid;
}

function countClearedObstacles(runner: any): number {
  const dinoX = Number(runner?.tRex?.xPos) || 50;
  let clearedCount = 0;
  for (const obs of runner?.horizon?.obstacles || []) {
    const width = Number(obs.width) || 20;
    const trailing = Number(obs.xPos) + width;
    if (trailing < dinoX && !(obs as any)._cleared) {
      (obs as any)._cleared = true;
      clearedCount += 1;
    }
  }
  return clearedCount;
}

function scoreDinoStep(
  runner: any,
  prevState: DinoRLState,
  action: DinoAction,
  nextState: DinoRLState,
  cfg: any
): number {
  const clearedCount = countClearedObstacles(runner);
  return calcStepReward(prevState, action, nextState, clearedCount, cfg);
}

function getDinoScore(runner: any): number {
  const raw = Math.ceil(Number(runner?.distanceRan) || 0);
  if (typeof runner?.distanceMeter?.getActualDistance === "function") {
    return runner.distanceMeter.getActualDistance(raw);
  }
  return raw;
}

function createDinoBackgroundRunner(): RLBackgroundRunner<DinoRLState, DinoAction> {
  const sandbox = createVirtualClockSandbox(
    `<div class="offline"><div id="main-frame-error" class="interstitial-wrapper" style="width:600px;height:150px;"><div id="main-content"><div class="icon icon-offline"></div></div><div id="details-button"></div><img id="offline-resources-1x" /><img id="offline-resources-2x" /><div id="audio-resources"></div></div></div>`
  );

  for (const id of ["offline-resources-1x", "offline-resources-2x"]) {
    const img = sandbox.document.getElementById(id);
    if (img) {
      Object.defineProperties(img, {
        complete: { value: true, configurable: true },
        naturalWidth: { value: 1200, configurable: true },
        naturalHeight: { value: 68, configurable: true },
      });
    }
  }

  sandbox.evalScript(runnerSource);
  const win = sandbox.window;
  if (win.Runner) {
    win.Runner.soundEnabled = false;
    win.Runner.isWeb = false;
  }
  if (typeof win.Runner === "function" && !win.Runner.instance_) {
    new win.Runner(".interstitial-wrapper");
  }
  const runner = win.Runner?.instance_;
  if (runner) {
    runner.soundEnabled = false;
    runner.playSound = () => {};
    runner.loadSounds = () => {};
    runner.stopListening?.();
    runner.onVisibilityChange = () => {};
    runner.activated = true;
    runner.playing = true;
    runner.paused = false;
    runner.time = sandbox.now();
    runner.updatePending = false;
    runner.update?.();
    runner.tRex?.startJump?.(runner.currentSpeed);
  }

  return {
    step: (dtMs) => sandbox.advance(dtMs),
    reset: () => {
      if (!runner) return;
      runner.stop?.();
      runner.crashed = false;
      runner.paused = false;
      runner.restart?.();
      runner.paused = false;
      runner.playing = true;
      runner.time = sandbox.now();
    },
    destroy: () => sandbox.destroy(),
    getContext: () => runner,
    dispatchAction: (action) => dispatchDinoAction(runner, action),
    isDead: () => Boolean(runner?.crashed),
    isGameOver: () => Boolean(runner?.crashed),
    isPlaying: () => Boolean(runner?.tRex && runner.playing && !runner.paused && !runner.crashed),
    getScore: () => getDinoScore(runner),
    extractState: () => extractDinoRLState(runner),
    getValidActions: (_state, allowedActions) => filterAllowedDinoActions(runner, allowedActions),
    calcStepReward: (prevState, action, nextState, _ctx, cfg) =>
      scoreDinoStep(runner, prevState, action, nextState, cfg),
  };
}

export function createDinoRLEnvironment(): GameRLEnvironment<DinoRLState, DinoAction> {
  const getRunner = () => (typeof window !== "undefined" ? (window as any).Runner?.instance_ : null);

  return {
    defaultConfig: DEFAULT_RL_CONFIG as any,
    stateHeader: "State (tti | zone | width | gap)",
    tickMs: 33,
    nStep: 1,
    restartDelayMs: 300,
    epsilon: 1.0,
    minEpsilon: 0.01,
    epsilonDecay: 0.9885,
    dropDeadFrame: false,
    shouldStep: (_prevState, prevAction, currState) => {
      if (prevAction === null && currState.jumping) return false;
      if (prevAction === "jump" && currState.jumping) return false;
      return true;
    },
    createBackgroundRunner: createDinoBackgroundRunner,
    extractState: () => extractDinoRLState(getRunner()),
    serializeState: serializeDinoState,
    getValidActions: (_state, allowedActions) => filterAllowedDinoActions(getRunner(), allowedActions),
    dispatchAction: (action) => dispatchDinoAction(getRunner(), action),
    calcStepReward: (prevState, action, nextState, _ctx, cfg) =>
      scoreDinoStep(getRunner(), prevState, action, nextState, cfg),
    calcTerminalPenalty: (cfg) => calcCrashPenalty(cfg as any),
    getScore: () => getDinoScore(getRunner()),
    scoreLabel: "Distance",
    isDead: () => Boolean(getRunner()?.crashed),
    isGameOver: () => Boolean(getRunner()?.crashed),
    isPlaying: () => {
      const r = getRunner();
      return Boolean(r?.tRex && r.playing && !r.paused);
    },
  };
}
